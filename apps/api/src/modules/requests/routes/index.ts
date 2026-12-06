import { Hono } from 'hono';
import { z } from 'zod';
import { cartItemsSchema, couponSchema, requestSchema } from '@zyro/domain';
import { digest } from '../../../core/crypto';
import { type ApiContext, type Env, Problem, audit, ip, json, local, rate, validate } from '../../../core/http';
import { changed, session } from '../../auth/routes';
import { images, multipart, serve } from '../../media/services/files';
import { drain, enqueue } from '../../messaging/services';
import { checkout } from '../services/checkout';
import { codeSchema } from '@zyro/campaigns';
import { holdMinutes } from '../services/reservations';

const couponsSchema=z.array(codeSchema).max(3).default([]);
const checkoutSchema = z.object({ items: cartItemsSchema, coupon: couponSchema,coupons:couponsSchema });
const submissionSchema = requestSchema.and(z.object({
  items: cartItemsSchema.default([]), coupon: couponSchema,coupons:couponsSchema, expectedTotal: z.number().int().nonnegative().optional(),
}));
const codesOf=(input:{coupon:string;coupons:string[]})=>[...new Set(input.coupons.length?input.coupons:input.coupon?[input.coupon]:[])];
const preferenceSchema = z.object({ token: z.string().regex(/^[a-f\d]{64}$/), enabled: z.literal(false) });
const code = (kind: string, id: string, now: number) =>
  `${kind === 'repair' ? 'ST' : kind === 'order' ? 'PE' : 'SC'}-${new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/Lima' }).format(now)}-${id.slice(0, 8).toUpperCase()}`;

async function verifyTurnstile(c: ApiContext, token: string) {
  if (!c.env.TURNSTILE_SECRET && local(c.env)) return;
  if (!c.env.TURNSTILE_SECRET || !c.env.TURNSTILE_SITE_KEY) throw new Problem(503, 'TURNSTILE_CONFIG', 'El formulario no está disponible por configuración del servidor.');
  const reject = () => new Problem(400, 'TURNSTILE', 'Completa de nuevo la verificación de seguridad.', { turnstile: 'Verifica que eres una persona.' });
  if (!token) throw reject();
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({ secret: c.env.TURNSTILE_SECRET, response: token, remoteip: ip(c) }) });
    if (!response.ok) throw new Error();
    const result = await response.json() as { success?: boolean; hostname?: string; action?: string };
    const expectedHost = new URL(c.env.STORE_URL ?? 'http://localhost:4321').hostname;
    if (!result.success || result.hostname !== expectedHost || result.action !== 'request') throw reject();
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(503, 'TURNSTILE_CONNECTION', 'La verificación no respondió. Vuelve a intentar.');
  }
}

export const publicRequests = new Hono<Env>()
  .post('/cart', async c => {
    await rate(c, `cart:${ip(c)}`, 100, 60);
    const input = validate(checkoutSchema, await json(c));
    return c.json((await checkout(c.env,input.items,codesOf(input))).quote);
  })
  .post('/', async c => {
    await rate(c, `requests:${ip(c)}`, 18, 600);
    const rawKey = validate(z.uuid(), c.req.header('idempotency-key'));
    const key = await digest(rawKey);
    const preferenceToken = await digest(`zyro-preference:${rawKey}`);
    const preference = await digest(preferenceToken);
    let raw: unknown;
    let photos: Awaited<ReturnType<typeof images>> = [];
    if (c.req.header('content-type')?.startsWith('multipart/form-data;')) {
      const form = await multipart(c);
      try { raw = JSON.parse(String(form.get('data'))); }
      catch { throw new Problem(400, 'BAD_JSON', 'El formulario no contiene una solicitud válida.'); }
      photos = await images(form);
    } else raw = await json(c);
    const input = validate(submissionSchema, raw);
    if (photos.length && input.kind !== 'repair' && input.kind !== 'warranty') throw new Problem(400, 'PHOTOS', 'Los adjuntos corresponden a servicio técnico y garantías.');
    if (input.kind !== 'order' && (input.items.length || codesOf(input).length)) throw new Problem(400, 'CART', 'Solo los pedidos pueden incluir un carrito o un cupón.');
    const data = { ...input, coupons:input.coupons.length?input.coupons:undefined, turnstile: undefined };
    const fingerprints = await Promise.all(photos.map(async image => {
      const hash = await crypto.subtle.digest('SHA-256', image.data);
      return Array.from(new Uint8Array(hash)).join(',');
    }));
    const fingerprint = await digest(JSON.stringify([data, fingerprints]));
    const duplicate = await digest(JSON.stringify([input.kind,input.phone,input.description.toLowerCase(),input.deviceBrand.toLowerCase(),
      input.deviceModel.toLowerCase(), input.issue, input.items.map(item => [item.variantId,item.quantity]).sort()]));
    const db = c.env.DB;
    const replay = async () => {
      const row = await db.prepare(`SELECT k.fingerprint,r.id,r.created,r.kind,o.total FROM submission_keys k
        JOIN requests r ON r.id=k.request_id LEFT JOIN orders o ON o.id=r.id WHERE k.key=?`)
        .bind(key).first<{fingerprint: string; id: string; created: number; kind:string; total:number|null}>();
      if (!row) return null;
      if (row.fingerprint !== fingerprint) throw new Problem(409, 'KEY_REUSED', 'El formulario cambió después del envío. Vuelve a iniciar la solicitud.');
      return c.json({ id: row.id, code: code(row.kind, row.id, row.created), preferenceToken, total: row.total, replay: true });
    };
    const cached = await replay();
    if (cached) return cached;
    await verifyTurnstile(c, input.turnstile);
    await rate(c, `request-phone:${await digest(input.phone)}`, 8, 600);
    const priced = input.kind === 'order' ? await checkout(c.env,input.items,codesOf(input),{confirm:true,phone:input.phone}) : null;
    const order=priced?.quote;
    if (order && input.expectedTotal !== order.total) throw new Problem(409, 'TOTAL_CHANGED', 'El total cambió. Verifica el stock y el total antes de registrar el pedido.');
    const id = crypto.randomUUID();
    const now = Date.now();
    const reference = code(input.kind, id, now);
    const statements = [
      db.prepare(`INSERT INTO requests(id,kind,name,phone,email,device_brand,device_model,issue,description,consent,opted_in,preference_hash,created,updated)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,input.kind,input.name,input.phone,input.email,input.deviceBrand,input.deviceModel,input.issue,input.description,now,Number(input.whatsapp),preference,now,now),
      db.prepare('INSERT INTO submission_keys VALUES (?,?,?,?)').bind(key,fingerprint,id,now),
      db.prepare('INSERT INTO duplicate_submissions VALUES (?,?)').bind(duplicate, Math.floor(now / 600_000)),
      enqueue(c.env,`new:${id}`,input.kind,'admin',id,reference),
    ];
    if (input.whatsapp) statements.push(enqueue(c.env,`receipt:${id}`,order ? 'order_received' : 'received','customer',id,reference));
    if (order&&priced) {
      statements.push(db.prepare('INSERT INTO orders VALUES (?,?,?,?,?,?)').bind(id,order.total,order.discount,priced.legacyCode,order.percent,now));
      if(priced.identity&&priced.applied.some(item=>item.rule.perPhone!==null))statements.push(db.prepare('INSERT INTO order_client_keys VALUES (?,?)').bind(id,priced.identity));
      const hold=await holdMinutes(db);
      if(hold>0)statements.push(db.prepare('INSERT INTO order_hold_deadlines(order_id,expires) VALUES(?,?)').bind(id,now+hold*60_000));
      for(const {benefit,campaign} of priced.applied)statements.push(db.prepare(`INSERT INTO order_benefits
        (order_id,offer_id,revision,campaign_revision,amount,units,redeemed_at,snapshot) VALUES (?,?,?,?,?,?,?,?)`)
        .bind(id,benefit.id,benefit.revision,campaign?.revision??null,benefit.amount,benefit.units,order.serverNow,JSON.stringify(benefit)));
      for (const item of order.lines) {
        statements.push(db.prepare('INSERT INTO order_items VALUES (?,?,?,?,?)').bind(id,item.variantId,item.quantity,item.priceCents,JSON.stringify(item)));
        statements.push(db.prepare(`INSERT OR IGNORE INTO outbox(key,event,audience,reference,created,next_at)
          SELECT ?,CASE WHEN stock=0 THEN 'no_stock' ELSE 'low_stock' END,'admin',sku,?,? FROM variants WHERE id=? AND stock<=2 AND (stock=0 OR stock+?>2)`)
          .bind(`stock-order:${id}:${item.variantId}`,now,now,item.variantId,item.quantity));
      }
    }
    const uploaded: string[] = [];
    try {
      for (const image of photos) {
        await c.env.MEDIA.put(image.id, image.data, { httpMetadata: { contentType: image.type } });
        uploaded.push(image.id);
        statements.push(db.prepare('INSERT INTO media(id,request_id,type,created) VALUES (?,?,?,?)').bind(image.id,id,image.type,now));
      }
      await db.batch(statements);
    } catch (error) {
      if (uploaded.length) await c.env.MEDIA.delete(uploaded);
      const retried = await replay();
      if (retried) return retried;
      if (String(error).includes('duplicate_submissions')) throw new Problem(409, 'DUPLICATE_REQUEST', 'Ya recibimos una solicitud igual hace unos minutos.');
      if (['STOCK_OR_PRICE_CHANGED','COUPON_CHANGED','BENEFIT_CHANGED'].some(code=>String(error).includes(code))) throw new Problem(409, 'CART_CHANGED', 'El stock, el precio o la promoción cambió. Actualiza el carrito.');
      throw error;
    }
    c.executionCtx.waitUntil(drain(c.env));
    return c.json({ id, code: reference, preferenceToken, total: order?.total ?? null }, 201);
  })
  .post('/tracking', async c => {
    await rate(c,`tracking:${ip(c)}`,30,600);
    const {token} = validate(z.object({token:z.string().regex(/^[a-f\d]{64}$/i)}),await json(c));
    const row = await c.env.DB.prepare("SELECT id,kind,status,created,updated FROM requests WHERE preference_hash=? AND kind<>'order'")
      .bind(await digest(token.toLowerCase())).first<{id:string;kind:string;status:string;created:number;updated:number}>();
    if (!row) throw new Problem(404,'TRACKING','El código privado no corresponde a una solicitud activa.');
    return c.json({kind:row.kind,status:row.status,created:row.created,updated:row.updated,code:code(row.kind,row.id,row.created)});
  })
  .post('/preferences', async c => {
    await rate(c, `preferences:${ip(c)}`, 30, 600);
    const input = validate(preferenceSchema, await json(c));
    const row = await c.env.DB.prepare('UPDATE requests SET opted_in=0 WHERE preference_hash=? RETURNING id').bind(await digest(input.token)).first();
    if (!row) throw new Problem(404, 'PREFERENCE', 'El enlace de preferencias no es válido.');
    return c.json({ enabled: false });
  });

const transitions: Record<string, Record<string, string[]>> = {
  repair: { received: ['diagnosis','cancelled'], diagnosis:['quoted','cancelled'], quoted:['approved','cancelled'], approved:['repairing','cancelled'],
    repairing:['testing','cancelled'], testing:['ready','repairing'], ready:['delivered'] },
  order: { received:['approved','cancelled'], approved:['ready','cancelled'], ready:['delivered','cancelled'] },
  availability: { received:['available','cancelled'], available:['delivered'] },
  other: { received:['quoted','cancelled'], quoted:['delivered','cancelled'] },
};
const choices = (kind: string, status: string) => (transitions[kind] ?? transitions.other)[status] ?? [];
interface RequestRow { id: string; kind: string; status: string; opted_in: number; created: number }
export const adminRequests = new Hono<Env>().use('*', session, changed)
  .get('/browse',async c => {
    const {page,status,kind} = validate(z.object({page:z.coerce.number().int().min(1).max(100_000).default(1),status:z.string().max(32).default(''),kind:z.string().max(24).default('')}),c.req.query());
    const db = c.env.DB;
    const condition = "WHERE (?='' OR r.status=?) AND (?='' OR r.kind=?)";
    const size = 20;
    const [count,rows] = await db.batch([
      db.prepare('SELECT count(*) AS total FROM requests r '+condition).bind(status,status,kind,kind),
      db.prepare(`SELECT r.id,r.kind,r.name,r.status,r.created,r.updated,o.total FROM requests r LEFT JOIN orders o ON o.id=r.id
        ${condition} ORDER BY r.created DESC,r.id LIMIT ? OFFSET ?`).bind(status,status,kind,kind,size,(page-1)*size),
    ]);
    const total = (count.results[0] as {total:number}).total;
    return c.json({items:(rows.results as unknown as {id:string;kind:string;created:number}[]).map(row=>({...row,code:code(row.kind,row.id,row.created)})),
      total,page,size,pages:Math.ceil(total/size)});
  })
  .get('/', async c => {
    const rows = (await c.env.DB.prepare(`SELECT r.id,r.kind,r.status,r.name,r.created,r.updated,o.total FROM requests r
      LEFT JOIN orders o ON o.id=r.id ORDER BY r.created DESC LIMIT 100`).all<RequestRow>()).results;
    return c.json(rows.map(row => ({ ...row, code: code(row.kind,row.id,row.created) })));
  })
  .get('/attachment/:id', async c => {
    const id = validate(z.uuid(), c.req.param('id'));
    const type = await c.env.DB.prepare('SELECT type FROM media WHERE id=? AND request_id IS NOT NULL').bind(id).first<string>('type');
    if (!type) throw new Problem(404, 'MEDIA', 'Adjunto no disponible.');
    await audit(c.env.DB,c.get('identity').id,'attachment.downloaded',id).run();
    return serve(c,id,type,false);
  })
  .get('/:id', async c => {
    const id = validate(z.uuid(), c.req.param('id'));
    const db = c.env.DB;
    const [request, attachments, items, discounts] = await db.batch([
      db.prepare(`SELECT r.id,r.kind,r.name,r.phone,r.email,r.device_brand,r.device_model,r.issue,r.description,r.status,r.created,
        r.opted_in,o.total,o.discount,o.coupon FROM requests r LEFT JOIN orders o ON o.id=r.id WHERE r.id=?`).bind(id),
      db.prepare('SELECT id,type FROM media WHERE request_id=?').bind(id),
      db.prepare('SELECT snapshot FROM order_items WHERE order_id=?').bind(id),
      db.prepare('SELECT snapshot,released_at FROM order_benefits WHERE order_id=? ORDER BY offer_id').bind(id),
    ]);
    const row = request.results[0] as unknown as RequestRow | undefined;
    if (!row) throw new Problem(404,'REQUEST','La solicitud no existe.');
    return c.json({ ...row, code: code(row.kind,row.id,row.created), next: choices(row.kind,row.status), attachments: attachments.results,
      items: (items.results as {snapshot: string}[]).map(item => JSON.parse(item.snapshot)),
      benefits:(discounts.results as {snapshot:string;released_at:number|null}[]).map(item=>({...JSON.parse(item.snapshot),releasedAt:item.released_at})) });
  })
  .patch('/:id', async c => {
    const id = validate(z.uuid(), c.req.param('id'));
    const input = validate(z.object({ status: z.string().max(30) }), await json(c));
    const db = c.env.DB;
    const row = await db.prepare('SELECT id,kind,status,opted_in,created FROM requests WHERE id=?').bind(id).first<RequestRow>();
    if (!row) throw new Problem(404,'REQUEST','La solicitud no existe.');
    if (!choices(row.kind,row.status).includes(input.status)) throw new Problem(409,'TRANSITION','El cambio de estado no está permitido.');
    const event = row.kind === 'warranty' ? 'warranty_ready' : input.status;
    const now = Date.now();
    const result = await db.batch([
      db.prepare('UPDATE requests SET status=?,updated=? WHERE id=? AND status=?').bind(input.status,now,id,row.status),
      db.prepare(`INSERT OR IGNORE INTO outbox(key,event,audience,request_id,reference,created,next_at)
        SELECT ?,?,'customer',id,?,?,? FROM requests WHERE id=? AND opted_in=1 AND changes()=1`)
        .bind(`state:${id}:${input.status}:${now}`,event,code(row.kind,id,row.created),now,now,id),
      db.prepare(`INSERT INTO audit(actor,event,target,created) SELECT ?,'request.status_changed',id,? FROM requests WHERE id=? AND updated=? AND status=?`)
        .bind(c.get('identity').id,now,id,now,input.status),
    ]);
    if (!result[0].meta.changes) throw new Problem(409,'TRANSITION','La solicitud cambió. Recarga y vuelve a intentar.');
    c.executionCtx.waitUntil(drain(c.env));
    return c.json({ status: input.status });
  });
