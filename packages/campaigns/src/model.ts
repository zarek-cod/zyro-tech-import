import { z } from 'zod';

export const christmasWindow = { start: Date.parse('2026-12-05T00:00:00-05:00'), end: Date.parse('2026-12-26T00:00:00-05:00') };
export const phases = { draft:'Borrador', scheduled:'Programada', active:'Activa', paused:'Pausada', expired:'Finalizada', archived:'Archivada' };
export type Phase = keyof typeof phases;
export const states = ['draft','published','paused','archived'] as const;
const date = z.number().int().min(Date.UTC(2020,0,1)).max(Date.UTC(2200,0,1));
const id=z.string().min(1).max(80);
const count = z.number().int().min(1).max(1_000_000);
const money=z.number().int().nonnegative().max(2_000_000_000);
const percent=z.number().int().min(1).max(10_000);
export const codeSchema=z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,24}$/,'Escribe entre 2 y 24 letras, números o guiones.');
export const snowSchema=z.object({ enabled:z.boolean(), amount:z.number().int().min(0).max(100), speed:z.number().int().min(20).max(200),
  size:z.number().int().min(30).max(160), opacity:z.number().int().min(10).max(100), drift:z.number().int().min(-100).max(100),
  sparkles:z.boolean(), lights:z.boolean(), desktop:z.boolean(), mobile:z.boolean() });
export const defaultSnow={enabled:true,amount:54,speed:85,size:90,opacity:72,drift:18,sparkles:true,lights:true,desktop:true,mobile:true};
export const campaignSchema=z.object({ name:z.string().trim().min(2).max(85), description:z.string().trim().max(300), terms:z.string().trim().max(1000),
  theme:z.enum(['generic','christmas']), status:z.enum(states), start:date, end:date, visual:snowSchema, revision:z.number().int().nonnegative() })
  .refine(value=>value.end>value.start,{path:['end'],message:'El fin debe ser posterior al inicio.'});
export const selectionSchema=z.object({products:z.array(id).max(150),variants:z.array(id).max(150), categories:z.array(id).max(30),brands:z.array(id).max(50),
  conditions:z.array(z.enum(['new','used','refurbished'])).max(3)});
export const emptySelection={products:[],variants:[],categories:[],brands:[],conditions:[]};
export const offerKinds=['coupon','discount','flash','bundle'] as const;
export const offerLabels={coupon:'Cupón',discount:'Promoción',flash:'Oferta relámpago',bundle:'Combo'};
export const measures={eligible:'Unidades elegibles',units:'Unidades del carrito',products:'Productos elegibles distintos',variants:'Variantes elegibles distintas'};
export const offerSchema=z.object({ title:z.string().trim().min(2).max(80), kind:z.enum(offerKinds), code:z.union([codeSchema,z.literal('')]), campaignId:z.uuid().nullable(),
  status:z.enum(states), visibility:z.enum(['public','private']), start:date.nullable(), end:date.nullable(), duration:z.number().int().min(1).max(525600).nullable(),
  method:z.enum(['percentage','fixed','price','tier','buyget']), value:money, tiers:z.array(z.object({from:count,bps:percent})).max(12), tierMode:z.enum(['all','marginal']),
  include:selectionSchema, exclude:selectionSchema, metric:z.enum(['eligible','units','products','variants']), minQty:count, maxQty:count.nullable(),
  minSpend:money,maxSpend:money.nullable(),maxDiscount:money.nullable(),maxUnits:count.nullable(),
  limit:count.nullable(),perPhone:count.nullable(),unitLimit:count.nullable(),budget:money.nullable(),periodLimit:count.nullable(),
  days:z.array(z.number().int().min(0).max(6)).max(7), dailyFrom:z.number().int().min(0).max(1439).nullable(),dailyUntil:z.number().int().min(1).max(1440).nullable(),
  stack:z.boolean(),priority:z.number().int().min(0).max(100),freeConfirmed:z.boolean(),
  buy:z.number().int().min(1).max(19), give:z.number().int().min(1).max(19),
  components:z.array(z.object({variantId:z.uuid(),quantity:z.number().int().min(1).max(20)})).max(10), revision:z.number().int().nonnegative(),
}).superRefine((rule,ctx)=>{
  const add=(field:string,message:string)=>ctx.addIssue({code:'custom',path:[field],message});
  if(rule.kind==='coupon'&&!rule.code)add('code','Indica el código del cupón.');
  if(rule.kind!=='coupon'&&rule.code)add('code','Los códigos corresponden a cupones.');
  if(rule.kind==='flash'&&rule.end===null&&rule.duration===null)add('end','La oferta relámpago necesita una hora de finalización.');
  if(rule.end!==null&&rule.duration!==null)add('duration','Elige fecha final o duración.');
  if(rule.start!==null&&rule.end!==null&&rule.end<=rule.start)add('end','El vencimiento debe ser posterior al inicio.');
  if(rule.maxQty!==null&&rule.maxQty<rule.minQty)add('maxQty','La cantidad máxima debe alcanzar el mínimo.');
  if(rule.maxSpend!==null&&rule.maxSpend<rule.minSpend)add('maxSpend','El importe máximo debe alcanzar el mínimo.');
  if((rule.dailyFrom===null)!==(rule.dailyUntil===null)||(rule.dailyFrom!==null&&rule.dailyUntil!==null&&rule.dailyFrom>=rule.dailyUntil))add('dailyUntil','Define un intervalo dentro del mismo día.');
  if(rule.method==='percentage'&&!percent.safeParse(rule.value).success)add('value','El porcentaje debe estar entre 0.01 y 100.');
  if(rule.method==='fixed'&&rule.value===0)add('value','El importe debe ser mayor que cero.');
  if((rule.method==='percentage'&&rule.value===10_000||rule.method==='price'&&rule.value===0||rule.tiers.some(tier=>tier.bps===10_000))&&!rule.freeConfirmed)add('freeConfirmed','Confirma expresamente el beneficio gratuito.');
  if(rule.method==='tier'&&(!rule.tiers.length||rule.tiers.some((t,i)=>i>0&&(t.from<=rule.tiers[i-1].from||t.bps<=rule.tiers[i-1].bps))))add('tiers','Ordena los niveles por cantidades y porcentajes estrictamente ascendentes.');
  if(rule.kind==='bundle'&&(rule.components.length<2||new Set(rule.components.map(item=>item.variantId)).size!==rule.components.length||!['fixed','percentage','price'].includes(rule.method)))add('components','Selecciona al menos dos variantes distintas y define un importe, precio o porcentaje.');
});
export type CampaignInput=z.infer<typeof campaignSchema>;
export type OfferInput=z.infer<typeof offerSchema>;
export type Campaign=CampaignInput&{id:string};
export type Offer=OfferInput&{id:string};
export type Usage={count:number; units:number; value:number; phone:number; period:number; released:number;reserved:number;consumed:number;expired:number};
export type Benefit={id:string; title:string; kind:Offer['kind']; code:string; amount:number; units:number; revision:number};
export type Progress={current:number; goal:number; unit:'quantity'|'money'; message:string};
export type CommercialLine={variantId:string;productId:string;category:string;brand:string;condition:'new'|'used'|'refurbished';quantity:number;priceCents:number;regularPrice:number};
export const defaultCampaign:CampaignInput={name:'Navidad tecnológica 2026',description:'Encuentra regalos y equipos para compartir.',terms:'',theme:'christmas',status:'draft',
  ...christmasWindow,visual:defaultSnow,revision:0};
export function newOffer(kind:Offer['kind']):OfferInput {
  return {title:'',kind,code:'',campaignId:null,status:'draft',visibility:kind==='coupon'?'private':'public',start:null,end:null,duration:null,
    method:kind==='bundle'?'price':'percentage',value:kind==='bundle'?0:1000,tiers:[{from:3,bps:1000},{from:5,bps:2000}],tierMode:'all',include:emptySelection,
    exclude:emptySelection,metric:'eligible',minQty:1,maxQty:null,minSpend:0,maxSpend:null,maxDiscount:null,maxUnits:null,limit:null,perPhone:null,
    unitLimit:null,budget:null,periodLimit:null,days:[],dailyFrom:null,dailyUntil:null,stack:false,priority:0,freeConfirmed:false,buy:1,give:1,components:[],revision:0};
}
export function phase(status:Offer['status'],start:number|null,end:number|null,now:number):Phase {
  if(status!=='published')return status;
  if(end!==null&&now>=end)return 'expired';
  if(start!==null&&now<start)return 'scheduled';
  return 'active';
}
