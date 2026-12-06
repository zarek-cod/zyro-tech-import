import type { Benefit, CommercialLine, Offer, Progress, Usage } from './model';

type Selection=Offer['include'];
type Match=Record<keyof Selection,boolean>;
const fields=['products','variants','categories','brands','conditions'] as const;
const total=(lines:CommercialLine[])=>lines.reduce((sum,row)=>sum+row.quantity*row.priceCents,0);
const min=(values:number[])=>Math.min(...values);
export const noUsage:Usage={count:0,phone:0,units:0,value:0,period:0,released:0,reserved:0,consumed:0,expired:0};

function matches(scope:Selection,row:CommercialLine):Match {
  return {products:scope.products.includes(row.productId),variants:scope.variants.includes(row.variantId),categories:scope.categories.includes(row.category),
    brands:scope.brands.includes(row.brand),conditions:scope.conditions.includes(row.condition)};
}
export function eligible(rule:Pick<Offer,'include'|'exclude'>,row:CommercialLine) {
  const include=matches(rule.include,row),exclude=matches(rule.exclude,row);
  return fields.every(key=>!rule.include[key].length||include[key])&&!fields.some(key=>exclude[key]);
}
export function scheduled(rule:Pick<Offer,'status'|'start'|'end'|'days'|'dailyFrom'|'dailyUntil'>,now:number) {
  if(rule.status!=='published'||rule.start!==null&&now<rule.start||rule.end!==null&&now>=rule.end)return false;
  const lima=new Date(now-18_000_000);
  const minute=lima.getUTCHours()*60+lima.getUTCMinutes();
  return (!rule.days.length||rule.days.includes(lima.getUTCDay()))&&(rule.dailyFrom===null||minute>=rule.dailyFrom&&minute<(rule.dailyUntil??1440));
}
type Failure={ reason:string;message:string;progress?:Progress };
export type Decision={benefit:Benefit; allocations:Record<string,number>}|Failure;
const failure=(reason:string,message:string,progress?:Progress):Failure=>({reason,message,progress});
const units=(lines:CommercialLine[])=>lines.reduce((sum,item)=>sum+item.quantity,0);
function quantity(rule:Offer,all:CommercialLine[],matching:CommercialLine[]) {
  switch(rule.metric){
    case 'units':return units(all);
    case 'products':return new Set(matching.map(line=>line.productId)).size;
    case 'variants':return matching.length;
    case 'eligible':return units(matching);
  }
}
export function rankAutomatic(rules:Offer[],decision:(rule:Offer)=>Decision) {
  const savings=(value:Decision)=>'benefit' in value?value.benefit.amount:0;
  return rules.filter(rule=>rule.kind!=='coupon').map(rule=>({rule,result:decision(rule)}))
    .sort((a,b)=>b.rule.priority-a.rule.priority||savings(b.result)-savings(a.result)||a.rule.id.localeCompare(b.rule.id));
}
export function evaluate(rule:Offer,lines:CommercialLine[],now:number,usage:Usage,phoneKnown:boolean,already:Record<string,number>={}):Decision {
  if(rule.status!=='published')return failure('DISABLED','El beneficio está desactivado.');
  if(rule.start!==null&&now<rule.start)return failure('SCHEDULED','El beneficio todavía no está disponible.');
  if(rule.end!==null&&now>=rule.end)return failure('EXPIRED','El beneficio ha vencido.');
  if(!scheduled(rule,now))return failure('HOURS','El beneficio no está disponible en este horario de Lima.');
  if(usage.count>=(rule.limit??Infinity)||usage.period>=(rule.periodLimit??Infinity)||usage.units>=(rule.unitLimit??Infinity)||usage.value>=(rule.budget??Infinity))
    return failure('EXHAUSTED','Se han agotado los canjes o las unidades promocionales.');
  if(phoneKnown&&usage.phone>=(rule.perPhone??Infinity))return failure('PHONE_LIMIT','El teléfono declarado alcanzó su límite de canjes.');
  const matching=lines.filter(line=>eligible(rule,line)&&(rule.stack||line.priceCents===line.regularPrice)&&((already[line.variantId]??0)<line.priceCents*line.quantity));
  if(!matching.length)return failure('INELIGIBLE','El beneficio no aplica a los productos seleccionados o a sus descuentos vigentes.');
  const spend=total(matching), amount=quantity(rule,lines,matching);
  if(spend<rule.minSpend)return failure('MIN_SPEND','Falta alcanzar el importe mínimo en productos elegibles.',{
    current:spend,goal:rule.minSpend,unit:'money',message:'Importe elegible para '+rule.title});
  if(spend>(rule.maxSpend??Infinity)||amount>(rule.maxQty??Infinity))return failure('MAXIMUM','La selección supera el máximo permitido.');
  const required=Math.max(rule.minQty,rule.method==='tier'?(rule.tiers[0]?.from??1):1);
  if(amount<required)return failure('MIN_QUANTITY','Agrega '+(required-amount)+' más según la condición del beneficio.',{
    current:amount,goal:required,unit:'quantity',message:'Cantidad elegible para '+rule.title});

  const selected:{id:string;price:number}[]=[];
  const cap=min([rule.maxUnits??Infinity,(rule.unitLimit??Infinity)-usage.units]);
  let sets=1;
  if(rule.kind==='bundle') {
    sets=min(rule.components.map(item=>Math.floor((matching.find(row=>row.variantId===item.variantId)?.quantity??0)/item.quantity)));
    const size=rule.components.reduce((sum,item)=>sum+item.quantity,0);
    sets=Math.min(sets,Math.floor(cap/size));
    if(!sets)return failure('BUNDLE_ITEMS','Agrega todas las variantes requeridas por el combo.');
    for(const item of rule.components){
      const row=matching.find(row=>row.variantId===item.variantId)!;
      for(let index=0;index<item.quantity*sets;index++)selected.push({id:row.variantId,price:row.priceCents});
    }
  } else {
    const ordered=[...matching].sort((a,b)=>b.priceCents-a.priceCents||a.variantId.localeCompare(b.variantId));
    for(const row of ordered)for(let index=0;index<row.quantity&&selected.length<cap;index++)selected.push({id:row.variantId,price:row.priceCents});
  }
  const basis=selected.reduce((sum,item)=>sum+item.price,0);
  let discount=0;
  switch(rule.method){
    case 'percentage':discount=Math.floor(basis*rule.value/10_000);break;
    case 'fixed':discount=rule.value*sets;break;
    case 'price':discount=rule.kind==='bundle'?basis-rule.value*sets:selected.reduce((sum,item)=>sum+Math.max(0,item.price-rule.value),0);break;
    case 'tier': {
      const bps=(position:number)=>rule.tiers.reduce((value,tier)=>tier.from<=position?tier.bps:value,0);
      discount=rule.tierMode==='all'?Math.floor(basis*bps(amount)/10_000):
        Math.floor(selected.reduce((sum,item,index)=>sum+item.price*bps(index+1),0)/10_000);
      break;
    }
    case 'buyget': {
      const free=Math.floor(selected.length/(rule.buy+rule.give))*rule.give;
      discount=free?[...selected].sort((a,b)=>a.price-b.price).slice(0,free).reduce((sum,item)=>sum+item.price,0):0;
      break;
    }
  }
  const byVariant=new Map<string,number>();
  for(const item of selected)byVariant.set(item.id,(byVariant.get(item.id)??0)+item.price);
  const rooms=[...byVariant].map(([id,price])=>[id,Math.max(0,price-(already[id]??0))] as const);
  const room=rooms.reduce((sum,[,value])=>sum+value,0);
  discount=Math.min(discount,room,rule.maxDiscount??Infinity,(rule.budget??Infinity)-usage.value);
  if(!rule.freeConfirmed&&rule.method!=='buyget'&&room===basis&&discount>=basis)discount=Math.max(0,basis-1);
  if(discount<=0)return failure('NO_SAVING','Esta combinación no genera un ahorro.');
  const allocations:Record<string,number>={};
  let allocated=0,cumulative=0;
  for(const [id,value] of rooms){
    cumulative+=value;
    const target=Number(BigInt(discount)*BigInt(cumulative)/BigInt(room));
    allocations[id]=target-allocated;
    allocated=target;
  }
  const benefit={id:rule.id,title:rule.title,kind:rule.kind,code:rule.code,amount:discount,units:selected.length,revision:rule.revision};
  return {benefit,allocations};
}
