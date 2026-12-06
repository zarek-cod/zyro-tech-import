import { phase, type Benefit, type Campaign, type CommercialLine, type Offer, type Progress } from '@zyro/campaigns';
import { evaluate, noUsage, rankAutomatic } from '@zyro/campaigns/engine';
import { Problem, type Bindings } from '../../../core/http';
import { campaigns, checkoutOffers, commerceTime, usageOf } from '../repositories/commercial';

export async function resolveBenefits(db:D1Database,lines:CommercialLine[],codes:string[],now:number,phone:string,key:string,simulate?:Offer) {
  const rules=simulate?[simulate]:await checkoutOffers(db,codes,now);
  const windows=new Map((await campaigns(db)).map(item=>[item.id,item]));
  const usage=simulate?new Map():await usageOf(db,rules.map(rule=>rule.id),now,phone,key);
  function evaluateAt(rule:Offer,allocations?:Record<string,number>) {
    const campaign=rule.campaignId?windows.get(rule.campaignId):undefined;
    if(rule.campaignId&&(!campaign||phase(campaign.status,campaign.start,campaign.end,now)!=='active'))
      return {reason:'CAMPAIGN',message:'La campaña de este beneficio no está activa.'};
    if(phone&&rule.perPhone!==null&&!key)return {reason:'PHONE_CONFIG',message:'No se pudo comprobar el límite por teléfono de este beneficio.'};
    return evaluate(rule,lines,now,usage.get(rule.id)??noUsage,!!phone,allocations);
  }
  const ranked=rankAutomatic(rules,evaluateAt);
  let progress:Progress|undefined=ranked.flatMap(item=>'progress' in item.result&&item.result.progress?[item.result.progress]:[])[0];
  const applied:{rule:Offer;benefit:Benefit;campaign?:Campaign}[]=[];
  let allocations:Record<string,number>={};
  const add=(rule:Offer,result:{benefit:Benefit;allocations:Record<string,number>})=>{
    applied.push({rule,benefit:result.benefit,campaign:rule.campaignId?windows.get(rule.campaignId):undefined});
    for(const [id,amount] of Object.entries(result.allocations))allocations[id]=(allocations[id]??0)+amount;
  };
  const rejected:{code:string;reason:string;message:string}[]=[];
  for(const code of codes) {
    const rule=rules.find(item=>item.code===code);
    if(!rule)continue;
    if(applied.some(item=>!item.rule.stack||!rule.stack)){
      rejected.push({code,reason:'STACK',message:'Estos cupones no se pueden combinar.'});continue;
    }
    const result=evaluateAt(rule,allocations);
    if('benefit' in result) add(rule,result);
    else {rejected.push({code,reason:result.reason,message:result.message});if('progress' in result)progress=result.progress??progress;}
  }
  for(const {rule} of ranked) {
    if(applied.some(item=>!item.rule.stack||!rule.stack))continue;
    const result=evaluateAt(rule,allocations);
    if('benefit' in result)add(rule,result);
  }
  if(simulate&&simulate.kind!=='coupon'&&!applied.length){
    const result=evaluateAt(simulate);
    if(!('benefit' in result))rejected.push({code:'',reason:result.reason,message:result.message});
  }
  const legacy=codes.filter(code=>!rules.some(rule=>rule.code===code));
  let legacyCode:string|null=null,percent=0;
  if(legacy.length) {
    if(legacy.length>1||codes.length>1)throw new Problem(400,'COUPON_STACK','El cupón anterior no se puede combinar con otro código.');
    percent=await db.prepare('SELECT percent FROM promotions WHERE code=? AND active=1 AND starts<=? AND ends>?').bind(legacy[0],Date.now(),Date.now()).first<number>('percent')??0;
    if(!percent)throw new Problem(400,'COUPON','El cupón no existe o ya venció.',{coupon:'Revisa el código del cupón.'});
    applied.length=0;
    allocations={};
    legacyCode=legacy[0];
  }
  return {applied,legacyCode,percent,rejected,progress,allocations};
}

type VisibleVariant={id:string;stock:number;condition:CommercialLine['condition'];regularPrice:number;priceCents:number};
type VisibleProduct={id:string;category:string;brand:string;variants:VisibleVariant[]};
export async function advertisePrices<T extends VisibleProduct>(env:Bindings,products:T[]) {
  if(!products.length)return [];
  const db=env.DB,now=await commerceTime(env);
  const [windows,offers]=await Promise.all([campaigns(db),checkoutOffers(db,[],now)]);
  const live=new Map(windows.filter(item=>phase(item.status,item.start,item.end,now)==='active').map(item=>[item.id,item]));
  const rules=offers.filter(item=>item.kind!=='bundle'&&(!item.campaignId||live.has(item.campaignId)));
  if(!rules.length)return products;
  const usage=await usageOf(db,rules.map(rule=>rule.id),now);
  return products.map(product=>({...product,variants:product.variants.map(variant=>{
    if(!variant.stock)return variant;
    const row={...variant,variantId:variant.id,productId:product.id,category:product.category,brand:product.brand,quantity:1};
    let off=0,exclusive=false,until=Infinity;
    const decide=(rule:Offer,already?:Record<string,number>)=>evaluate(rule,[row],now,usage.get(rule.id)??noUsage,false,already);
    for(const {rule} of rankAutomatic(rules,decide)) {
      if(exclusive||off&&!rule.stack)continue;
      const result=decide(rule,{[variant.id]:off});
      if(!('benefit' in result))continue;
      off+=result.benefit.amount;
      exclusive=!rule.stack;
      until=Math.min(until,rule.end??Infinity,live.get(rule.campaignId??'')?.end??Infinity);
    }
    return off?{...variant,offerPriceCents:variant.priceCents-off,offerExpires:Number.isFinite(until)?until:null,offerServerNow:now}:variant;
  })}));
}
