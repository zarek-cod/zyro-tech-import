import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';
import { phone } from '@zyro/domain';
import { type Bindings, type Env, Problem, audit, json, local, validate } from './core/http';
import { auth, changed, owner, session } from './modules/auth/routes';
import { adminCatalog, publicCatalog } from './modules/catalog/routes';
import { adminRequests, publicRequests } from './modules/requests/routes';
import { destination, drain, enqueue, maintenance, mode } from './modules/messaging/services';
import { webhook } from './modules/messaging/webhooks';
import { storefrontSettings, studioAdmin } from './modules/settings/routes/studio';
import { marketingAdmin, publicMarketing } from './modules/promotions/routes/studio';
import { commerceTime } from './modules/promotions/repositories/commercial';
import { expireHolds } from './modules/requests/services/reservations';

const app = new Hono<Env>();
const api = new Hono<Env>();
api.use('*', secureHeaders({ referrerPolicy: 'no-referrer' }));
api.use('*', async (c, next) => {
  if (/^(GET|HEAD|OPTIONS)$/.test(c.req.method) || c.req.path === '/api/v1/webhooks/whatsapp') return next();
  const origin = c.req.header('origin');
  const allowed = new Set((c.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean).map(value => value.trim()));
  if (local(c.env)) for (const host of ['localhost','127.0.0.1']) for (const port of [4321,5173,4322]) allowed.add(`http://${host}:${port}`);
  if (c.req.header('x-zyro-request') !== '1' || (origin && !allowed.has(origin))) {
    throw new Problem(403, 'ORIGIN', 'El origen de la solicitud no está permitido.');
  }
  c.header('Cache-Control','no-store');
  await next();
});
api.get('/health', async c => {
  try { await c.env.DB.prepare('SELECT 1 FROM settings LIMIT 1').all(); }
  catch { throw new Problem(503,'DATABASE','La base de datos no está disponible.'); }
  return c.json({ status: 'ok', service: 'zyro-api' });
});
api.get('/settings', async c => {
  c.header('Cache-Control','no-store');
  return c.json({ whatsapp: await destination(c.env), turnstileSiteKey: c.env.TURNSTILE_SITE_KEY ?? '', environment: local(c.env) ? 'local' : 'production' });
});
api.route('/auth', auth);
api.route('/catalog', publicCatalog);
api.route('/requests', publicRequests);
api.route('/storefront',storefrontSettings);
api.route('/promotions',publicMarketing);
api.route('/admin/catalog', adminCatalog);
api.route('/admin/requests', adminRequests);
api.route('/webhooks/whatsapp', webhook);
api.use('/admin/*', session, changed, owner);
api.route('/admin/marketing',marketingAdmin);
api.route('/admin/studio',studioAdmin);
api.get('/admin/overview',async c => {
  const day = 86_400_000;
  const now = Date.now();
  const commercialNow=await commerceTime(c.env);
  const db = c.env.DB;
  const [totals,recent,series] = await db.batch([
    db.prepare(`SELECT (SELECT count(*) FROM products WHERE published=1) AS published,
       (SELECT count(*) FROM variants WHERE active=1 AND stock BETWEEN 1 AND 2) AS lowStock,
       (SELECT count(*) FROM requests WHERE kind<>'order' AND status NOT IN ('delivered','cancelled')) AS activeRequests,
       (SELECT count(*) FROM orders o JOIN requests r ON o.id=r.id WHERE r.status<>'cancelled' AND r.created>=?) AS orders,
       (SELECT count(*) FROM products p WHERE p.published=1 AND NOT EXISTS (SELECT 1 FROM variants v WHERE v.product_id=p.id AND v.active=1 AND v.stock>0)) AS soldOut,
       (SELECT count(*) FROM requests WHERE kind='order' AND status NOT IN ('delivered','cancelled')) AS pendingOrders,
       (SELECT coalesce(sum(o.total),0) FROM orders o JOIN requests r ON o.id=r.id WHERE r.status='delivered') AS fulfilledTotal,
       (SELECT count(*) FROM requests WHERE kind='repair' AND status NOT IN ('delivered','cancelled')) AS repairs,
       (SELECT count(*) FROM order_benefits b JOIN commercial_offers o ON b.offer_id=o.id WHERE o.kind='coupon' AND b.released_at IS NULL) AS couponUses,
       (SELECT count(*) FROM seasonal_campaigns WHERE status='published' AND starts<=? AND ends>?) AS activeCampaigns,
       (SELECT count(*) FROM seasonal_campaigns WHERE status='published' AND starts<=? AND ends>? AND ends<=?) AS endingCampaigns`).bind(now-30*day,commercialNow,commercialNow,commercialNow,commercialNow,commercialNow+7*day),
    db.prepare(`SELECT id,kind,status,created FROM requests ORDER BY created DESC LIMIT 8`),
    db.prepare(`SELECT date(created/1000,'unixepoch','-5 hours') AS date,count(*) AS count FROM requests
       WHERE created>=? GROUP BY date ORDER BY date`).bind(now-7*day),
  ]);
  return c.json({totals:totals.results[0],recent:recent.results,series:series.results,demo:local(c.env) && c.env.ZYRO_DEMO==='1'});
});
api.get('/admin/settings', async c => c.json({ whatsapp: await destination(c.env), adminWhatsApp: await destination(c.env,'whatsapp_admin'), mode: mode(c.env) }));
api.put('/admin/settings', async c => {
  const input = validate(z.object({ whatsapp: phone, adminWhatsApp: phone }), await json(c));
  const db = c.env.DB;
  const update = (key: string, value: string) => db.prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,value);
  await db.batch([update('whatsapp',input.whatsapp),update('whatsapp_admin',input.adminWhatsApp),audit(db,c.get('identity').id,'settings.whatsapp_changed')]);
  return c.json({ ...input, mode: mode(c.env) });
});
api.get('/admin/messaging', async c => c.json((await c.env.DB.prepare(`SELECT key,event,audience,reference,status,created,attempts,error
  FROM outbox ORDER BY created DESC LIMIT 80`).all()).results));
api.post('/admin/messaging/dispatch', async c => {
  if (!local(c.env)) throw new Problem(403,'DISPATCH','El despacho operativo se ejecuta por programación.');
  await drain(c.env);
  return c.json({ mode: mode(c.env) });
});
api.get('/admin/promotions', async c => c.json((await c.env.DB.prepare('SELECT * FROM promotions ORDER BY starts DESC LIMIT 100').all()).results));
api.put('/admin/promotions/:code', async c => {
  const code = validate(z.string().regex(/^[A-Z0-9-]{2,24}$/), c.req.param('code'));
  const data = validate(z.object({ percent: z.number().int().min(1).max(90), starts: z.number().int().positive(), ends: z.number().int().positive(), active: z.boolean() })
    .refine(data => data.ends > data.starts, { path: ['ends'], message: 'El vencimiento debe ser posterior al inicio.' }), await json(c));
  const db = c.env.DB;
  await db.batch([db.prepare(`INSERT INTO promotions VALUES (?,?,?,?,?)
    ON CONFLICT(code) DO UPDATE SET percent=excluded.percent,starts=excluded.starts,ends=excluded.ends,active=excluded.active`)
    .bind(code,data.percent,data.starts,data.ends,Number(data.active)),audit(db,c.get('identity').id,'promotion.updated',code)]);
  return c.json({ code, ...data });
});
api.get('/admin/audit', async c => c.json((await c.env.DB.prepare(`SELECT a.event,a.target,a.created,u.username FROM audit a LEFT JOIN users u ON u.id=a.actor
  ORDER BY a.id DESC LIMIT 100`).all()).results));
app.route('/api/v1',api);
app.notFound(c => c.json({ error: 'NOT_FOUND', message: 'La ruta no existe.' },404));
app.onError((error,c) => {
  if (error instanceof Problem) return c.json({ error: error.code, message: error.message, fields: error.fields },error.status);
  console.error('ZYRO_API_INTERNAL', c.req.method);
  if (c.env?.DB && !c.req.path.includes('/webhooks/')) {
    const hour = Math.floor(Date.now() / 3_600_000);
    c.executionCtx.waitUntil(enqueue(c.env,`system:${hour}`,'system_error','admin',null,`INC-${hour}`).run().catch(() => {}));
  }
  return c.json({ error: 'INTERNAL_ERROR', message: 'No se completó la operación. Vuelve a intentar.' },500);
});
export default {
  fetch: app.fetch,
  scheduled(_event: ScheduledController, env: Bindings, ctx: ExecutionContext) { ctx.waitUntil(Promise.all([maintenance(env),expireHolds(env.DB)])); },
};
