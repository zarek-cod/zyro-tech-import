import { Hono } from 'hono';
import { z } from 'zod';
import { defaultStudio, studioSchema, surfaceContrast, type Studio } from '@zyro/domain';
import { type Env, Problem, audit, json, local, validate } from '../../../core/http';
import { campaigns, commerceTime } from '../../promotions/repositories/commercial';
import { phase } from '@zyro/campaigns';

async function setting(db: D1Database,key:string):Promise<Studio> {
  const value = await db.prepare('SELECT value FROM settings WHERE key=?').bind(key).first<string>('value');
  return value ? studioSchema.parse(JSON.parse(value)) : defaultStudio;
}
function checkContrast(input:Studio) {
  const contrast = [
    surfaceContrast(input.light,input.surfaceLight),surfaceContrast(input.dark,input.surfaceDark),
    surfaceContrast('#101b2d',input.surfaceLight),surfaceContrast('#f1f6ff',input.surfaceDark),
    surfaceContrast(input.light,'#ffffff'),surfaceContrast(input.dark,'#152238'),
  ];
  if (contrast.some(value => value < 4.5)) throw new Problem(400,'STUDIO_CONTRAST','Los colores de texto y acción deben conservar un contraste mínimo de 4,5:1.');
}
const persist = (db:D1Database,key:string,value:Studio) =>
  db.prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,JSON.stringify(value));
export const storefrontSettings = new Hono<Env>()
  .get('/',async c => {
    c.header('Cache-Control','no-store');
    const demo = local(c.env) && c.env.ZYRO_DEMO==='1';
    const demoTracking = demo ? await c.env.DB.prepare("SELECT value FROM settings WHERE key='demo_tracking'").first<string>('value') : null;
    const now=await commerceTime(c.env);
    const active=(await campaigns(c.env.DB)).find(item=>item.theme==='christmas'&&phase(item.status,item.start,item.end,now)==='active');
    return c.json({studio:await setting(c.env.DB,'studio_published'),demo,demoTracking,serverNow:now,
      christmas:active?{title:active.name,subtitle:active.description,end:active.end}:null});
  });
export const studioAdmin = new Hono<Env>()
  .get('/',async c => {
    const db = c.env.DB;
    const hasDraft = await db.prepare("SELECT 1 FROM settings WHERE key='studio_draft'").first();
    return c.json({
      draft:await setting(db,hasDraft ? 'studio_draft' : 'studio_published'),published:await setting(db,'studio_published'),
      versions:(await db.prepare('SELECT id,created FROM studio_versions ORDER BY created DESC LIMIT 20').all()).results,
    });
  })
  .put('/draft',async c => {
    const input = validate(studioSchema,await json(c));
    checkContrast(input);
    await c.env.DB.batch([persist(c.env.DB,'studio_draft',input),audit(c.env.DB,c.get('identity').id,'studio.draft_saved')]);
    return c.json(input);
  })
  .post('/publish',async c => {
    const input = validate(studioSchema,await json(c));
    checkContrast(input);
    const db = c.env.DB;
    const id = crypto.randomUUID();
    await db.batch([
      persist(db,'studio_draft',input),persist(db,'studio_published',input),
      db.prepare('INSERT INTO studio_versions VALUES (?,?,?,?)').bind(id,JSON.stringify(input),Date.now(),c.get('identity').id),
      audit(db,c.get('identity').id,'studio.published',id),
    ]);
    return c.json({id});
  })
  .post('/restore/:id',async c => {
    const id = validate(z.uuid(),c.req.param('id'));
    const data = await c.env.DB.prepare('SELECT payload FROM studio_versions WHERE id=?').bind(id).first<string>('payload');
    if (!data) throw new Problem(404,'STUDIO_VERSION','La versión no está disponible.');
    const value = studioSchema.parse(JSON.parse(data));
    await c.env.DB.batch([persist(c.env.DB,'studio_draft',value),audit(c.env.DB,c.get('identity').id,'studio.restored',id)]);
    return c.json(value);
  });
