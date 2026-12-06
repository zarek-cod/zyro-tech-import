import { Hono } from 'hono';
import { z } from 'zod';
import { campaignSchema, codeSchema, offerSchema, phase, type Campaign, type CampaignInput, type Offer, type OfferInput } from '@zyro/campaigns';
import { eligible, evaluate, noUsage, scheduled } from '@zyro/campaigns/engine';
import { cartItemsSchema } from '@zyro/domain';
import { type ApiContext, type Env, Problem, audit, json, validate } from '../../../core/http';
import { browse, browseSchema, catalogSelection } from '../../catalog/repositories';
import { checkout } from '../../requests/services/checkout';
import { expireHolds, holdMinutes, setHoldMinutes } from '../../requests/services/reservations';
import { campaigns, commerceTime, demoCommerce, offers, simulatedClock, usageOf } from '../repositories/commercial';

const hide=new Set(['draft','archived']);
export const publicMarketing=new Hono<Env>().get('/',async c=>{
  c.header('Cache-Control','no-store');
  const env=c.env,db=env.DB,now=await commerceTime(env);
  const [seasons,rules]=await Promise.all([campaigns(db),offers(db)]);
  const campaign=seasons.find(item=>item.theme==='christmas'&&phase(item.status,item.start,item.end,now)==='active')??
    seasons.find(item=>item.theme==='christmas'&&!hide.has(item.status))??null;
  const windows=new Map(seasons.filter(item=>phase(item.status,item.start,item.end,now)==='active').map(item=>[item.id,item]));
  const visible=rules.filter(rule=>rule.visibility==='public'&&scheduled(rule,now)&&(!rule.campaignId||windows.has(rule.campaignId)));
  const usage=await usageOf(db,visible.map(rule=>rule.id),now);
  const live=visible.filter(rule=>{
    const item=usage.get(rule.id)??noUsage;
    return item.count<(rule.limit??Infinity)&&item.units<(rule.unitLimit??Infinity)&&item.value<(rule.budget??Infinity)&&item.period<(rule.periodLimit??Infinity);
  });
  const components=live.flatMap(rule=>rule.components.map(item=>item.variantId));
  const ids=live.flatMap(rule=>rule.include.products);
  const selection=await catalogSelection(db,ids,components);
  const recent=await browse(db,true,browseSchema.parse({size:36}));
  const products=[...new Map([...selection,...recent.items].map(product=>[product.id,product])).values()];
  const safe=live.map(rule=>{
    const remaining=rule.unitLimit===null?null:rule.unitLimit-(usage.get(rule.id)?.units??0);
    const end=Math.min(rule.end??Infinity,windows.get(rule.campaignId??'')?.end??Infinity);
    const targets=products.flatMap(product=>product.variants.flatMap(variant=>{
      if(!variant.stock)return [];
      const line={variantId:variant.id,productId:product.id,category:product.category,brand:product.brand,condition:variant.condition,
        quantity:1,priceCents:variant.priceCents,regularPrice:variant.regularPrice};
      if(!eligible(rule,line)||rule.components.length&&!rule.components.some(item=>item.variantId===variant.id))return [];
      const result=rule.kind==='coupon'?null:evaluate(rule,[line],now,usage.get(rule.id)??noUsage,false);
      return [{productId:product.id,variantId:variant.id,saving:result&&'benefit' in result?result.benefit.amount:0}];
    }));
    const complete=rule.components.flatMap(component=>products.flatMap(product=>product.variants.filter(variant=>variant.id===component.variantId&&variant.stock>=component.quantity)
      .map(variant=>({variantId:variant.id,productId:product.id,category:product.category,brand:product.brand,condition:variant.condition,
        quantity:component.quantity,priceCents:variant.priceCents,regularPrice:variant.regularPrice}))));
    const bundle=rule.kind==='bundle'&&complete.length===rule.components.length?evaluate(rule,complete,now,usage.get(rule.id)??noUsage,false):null;
    const bundlePrice=bundle&&'benefit' in bundle?complete.reduce((sum,line)=>sum+line.quantity*line.priceCents,0)-bundle.benefit.amount:null;
    return {id:rule.id,title:rule.title,kind:rule.kind,code:rule.code,method:rule.method,value:rule.value,minQty:rule.minQty,
      minSpend:rule.minSpend,ends:Number.isFinite(end)?end:null,remaining,limitUnits:rule.unitLimit,campaignId:rule.campaignId,
      components:rule.components,targets,bundlePrice};
  });
  const targets=new Set(safe.filter(rule=>rule.kind!=='coupon').flatMap(rule=>rule.targets.map(target=>target.productId)));
  return c.json({serverNow:now,fixed:simulatedClock(env)&&!!(await db.prepare('SELECT 1 FROM demo_commercial_clock').first()),campaign,
    offers:safe,products:products.filter(product=>targets.has(product.id))});
});

function duplicateCode(error:unknown):never {
  if(/CODE_TAKEN|UNIQUE constraint failed: commercial_offers.code/i.test(String(error)))throw new Problem(409,'CODE_TAKEN','El código ya existe.',{code:'Elige otro código.'});
  throw error;
}
function timed(input:OfferInput,now:number,previous?:Offer) {
  const start=input.start??(input.status==='published'?previous?.start??now:null);
  const end=input.duration!==null&&start!==null?start+input.duration*60_000:input.end;
  if(start!==null&&end!==null&&end<=start)throw new Problem(400,'WINDOW','El vencimiento debe ser posterior al inicio.',{end:'Corrige la fecha final.'});
  return {...input,start,end,duration:end===null?input.duration:null};
}
function record(db:D1Database,kind:'campaign'|'offer',row:Campaign|Offer,actor:string,now:number) {
  return db.prepare(`INSERT INTO commercial_history SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(kind,row.id,row.revision,JSON.stringify(row),actor,now);
}
async function saveCampaign(c:ApiContext,input:CampaignInput,id:string) {
  const db=c.env.DB,now=Date.now(),actor=c.get('identity').id;
  const row={...input,id,revision:input.revision+1};
  const write=input.revision===0?db.prepare('INSERT OR IGNORE INTO seasonal_campaigns VALUES(?,?,?,?,?,?,?,?)')
    .bind(id,row.theme,row.status,row.start,row.end,row.revision,JSON.stringify(row),now):
    db.prepare('UPDATE seasonal_campaigns SET theme=?,status=?,starts=?,ends=?,revision=?,content=?,updated=? WHERE id=? AND revision=?')
      .bind(row.theme,row.status,row.start,row.end,row.revision,JSON.stringify(row),now,id,input.revision);
  const [saved]=await db.batch([write,record(db,'campaign',row,actor,now)]);
  if(saved.meta.changes!==1)throw new Problem(409,'REVISION','La campaña cambió. Recarga y revisa la versión vigente.');
  return row;
}
function offerInsert(db:D1Database,row:Offer,now:number) {
  return db.prepare('INSERT INTO commercial_offers VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(row.id,row.code||null,row.kind,row.campaignId,row.status,row.start,row.end,row.revision,JSON.stringify(row),now);
}
async function saveOffer(c:ApiContext,input:OfferInput,id:string) {
  const db=c.env.DB,now=await commerceTime(c.env),actor=c.get('identity').id;
  if(input.campaignId&&!(await db.prepare('SELECT 1 FROM seasonal_campaigns WHERE id=?').bind(input.campaignId).first()))
    throw new Problem(400,'CAMPAIGN','La campaña vinculada no está disponible.');
  const previous=(await offers(db)).find(item=>item.id===id);
  if(previous&&previous.kind!==input.kind)throw new Problem(400,'KIND','El tipo de una regla guardada no se puede cambiar.');
  if(input.components.length){
    const found=await db.prepare('SELECT count(*) AS n FROM variants WHERE active=1 AND id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(input.components.map(item=>item.variantId))).first<number>('n');
    if(found!==input.components.length)throw new Problem(400,'COMPONENTS','Revisa las variantes seleccionadas.');
  }
  const row={...timed(input,now,previous),id,revision:input.revision+1};
  const write=input.revision===0?offerInsert(db,row,Date.now()):db.prepare(`UPDATE commercial_offers SET code=?,campaign_id=?,status=?,starts=?,ends=?,
    revision=?,config=?,updated=? WHERE id=? AND revision=?`).bind(row.code||null,row.campaignId,row.status,row.start,row.end,row.revision,JSON.stringify(row),Date.now(),id,input.revision);
  try {
    const [saved]=await db.batch([write,record(db,'offer',row,actor,Date.now())]);
    if(saved.meta.changes!==1)throw new Problem(409,'REVISION','La regla cambió. Recarga y revisa la versión vigente.');
  } catch(error){duplicateCode(error);}
  return row;
}

const randomCode=(length:number)=>Array.from(crypto.getRandomValues(new Uint8Array(length)),number=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[number&31]).join('');
export const marketingAdmin=new Hono<Env>()
  .get('/',async c=>{
    const db=c.env.DB,now=await commerceTime(c.env);
    const [seasons,rules,legacy]=await Promise.all([campaigns(db),offers(db),db.prepare('SELECT * FROM promotions ORDER BY starts DESC LIMIT 100').all()]);
    return c.json({serverNow:now,demo:demoCommerce(c.env),holdMinutes:await holdMinutes(db),campaigns:seasons,offers:rules,legacy:legacy.results,
      usage:Object.fromEntries(await usageOf(db,rules.map(rule=>rule.id),now))});
  })
  .put('/campaigns/:id',async c=>c.json(await saveCampaign(c,validate(campaignSchema,await json(c)),validate(z.uuid(),c.req.param('id')))))
  .put('/offers/:id',async c=>c.json(await saveOffer(c,validate(offerSchema,await json(c)),validate(z.uuid(),c.req.param('id')))))
  .post('/codes',async c=>{
    const token=z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{0,10}$/);
    const input=validate(z.object({prefix:token,suffix:token,length:z.number().int().min(4).max(20),count:z.number().int().min(1).max(24),template:offerSchema}),await json(c));
    if(input.length+input.prefix.length+input.suffix.length>24||input.template.kind!=='coupon')throw new Problem(400,'CODE_LENGTH','La longitud total debe ser de hasta 24 caracteres y la plantilla debe ser un cupón.');
    const db=c.env.DB,actor=c.get('identity').id,now=Date.now();
    const codes=new Set<string>();
    while(codes.size<input.count)codes.add(validate(codeSchema,input.prefix+randomCode(input.length)+input.suffix));
    const rows=[...codes].map(code=>({...input.template,kind:'coupon' as const,code,status:'draft' as const,id:crypto.randomUUID(),revision:1}));
    try {await db.batch(rows.flatMap(row=>[offerInsert(db,row,now),record(db,'offer',row,actor,now)]));}
    catch(error){duplicateCode(error);}
    return c.json(rows,201);
  })
  .get('/history/:id',async c=>{
    const id=validate(z.uuid(),c.req.param('id'));
    const rows=await c.env.DB.prepare('SELECT kind,revision,snapshot,created FROM commercial_history WHERE entity_id=? ORDER BY revision DESC LIMIT 50').bind(id).all();
    return c.json(rows.results);
  })
  .post('/simulate',async c=>{
    const input=validate(z.object({items:cartItemsSchema,offer:offerSchema,at:z.number().int().min(Date.UTC(2020,0,1)).max(Date.UTC(2200,0,1))}),await json(c));
    const offer={...timed({...input.offer,status:'published'},input.at),id:'simulation'};
    const result=await checkout(c.env,input.items,offer.code?[offer.code]:[],{simulate:offer,at:input.at});
    return c.json(result.quote);
  })
  .put('/reservations',async c=>{
    const {minutes}=validate(z.object({minutes:z.number().int().min(0).max(43_200)}),await json(c));
    await c.env.DB.batch([setHoldMinutes(c.env.DB,minutes),audit(c.env.DB,c.get('identity').id,'marketing.hold_policy')]);
    return c.json({minutes});
  })
  .post('/reservations/release',async c=>c.json({released:await expireHolds(c.env.DB,await commerceTime(c.env))}))
  .put('/demo-clock',async c=>{
    if(!simulatedClock(c.env))throw new Problem(404,'NOT_FOUND','La ruta no existe.');
    const {instant}=validate(z.object({instant:z.number().int().min(Date.UTC(2020,0,1)).max(Date.UTC(2200,0,1)).nullable()}),await json(c));
    const db=c.env.DB;
    await db.batch([instant===null?db.prepare('DELETE FROM demo_commercial_clock WHERE id=1'):
      db.prepare('INSERT INTO demo_commercial_clock VALUES(1,?) ON CONFLICT(id) DO UPDATE SET instant=excluded.instant').bind(instant),
      audit(db,c.get('identity').id,'marketing.demo_clock')]);
    return c.json({serverNow:await commerceTime(c.env)});
  });
