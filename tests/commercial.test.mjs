import assert from 'node:assert/strict';
import test from 'node:test';
import { christmasWindow, newOffer, offerSchema, phase } from '../packages/campaigns/src/model.ts';
import { eligible, evaluate, noUsage, scheduled } from '../packages/campaigns/src/engine.ts';

const now=Date.parse('2026-12-10T08:00:00-05:00');
const rule=values=>({...newOffer('coupon'),id:'coupon',code:'ZYRO20',title:'Descuento de ejemplo',status:'published',value:2000,...values});
const item=values=>({variantId:'a',productId:'uno',category:'accesorios',brand:'zyro',condition:'new',quantity:3,priceCents:1000,regularPrice:1000,...values});
const result=(input,lines=[item()],usage=noUsage)=>evaluate(rule(input),lines,now,usage,true);

test('la ventana de Navidad incluye el último segundo en Lima y excluye el instante final',()=>{
  const {start,end}=christmasWindow;
  assert.equal(new Date(start).toISOString(),'2026-12-05T05:00:00.000Z');
  assert.equal(new Date(end).toISOString(),'2026-12-26T05:00:00.000Z');
  assert.equal(phase('published',start,end,start-1),'scheduled');
  assert.equal(phase('published',start,end,end-1),'active');
  assert.equal(phase('published',start,end,end),'expired');
  assert.equal(phase('published',start,end+60_000,end),'active');
  assert.equal(phase('paused',start,null,now),'paused');
});

test('el horario diario usa minutos de Lima y un cupón puede ser permanente',()=>{
  const timed=rule({start:null,end:null,days:[4],dailyFrom:8*60,dailyUntil:8*60+30});
  assert.equal(scheduled(timed,now-1),false);
  assert.equal(scheduled(timed,now),true);
  assert.equal(scheduled(timed,now+30*60_000),false);
  assert.equal(scheduled(rule(),now+365*86_400_000),true);
});

test('aplica importes, niveles, mínimo, alcance y tope en céntimos',()=>{
  assert.equal(result({method:'fixed',value:950,maxDiscount:400}).benefit.amount,400);
  assert.equal(result({method:'price',value:850}).benefit.amount,450);
  const tiers=[{from:1,bps:1000},{from:3,bps:2500}];
  assert.equal(result({method:'tier',tierMode:'all',tiers}).benefit.amount,750);
  assert.equal(result({method:'tier',tierMode:'marginal',tiers}).benefit.amount,450);
  assert.deepEqual(result({minQty:5}).progress,{current:3,goal:5,unit:'quantity',message:'Cantidad elegible para Descuento de ejemplo'});
  assert.equal(result({minSpend:5000}).progress.goal,5000);
  assert.equal(eligible(rule({exclude:{...rule().exclude,products:['uno']}}),item()),false);
  assert.equal(result({stack:false},[item({regularPrice:1200})]).reason,'INELIGIBLE');
  assert.equal(result({stack:true},[item({regularPrice:1200})]).benefit.amount,600);
  assert.equal(result({limit:1},[item()],{...noUsage,count:1}).reason,'EXHAUSTED');
  assert.equal(result({perPhone:1},[item()],{...noUsage,phone:1}).reason,'PHONE_LIMIT');
  assert.equal(result({budget:900},[item()],{...noUsage,value:700}).benefit.amount,200);
});

test('valida obsequios explícitos, tramos y precio objetivo de combos completos',()=>{
  assert.equal(offerSchema.safeParse(rule({value:10_000})).success,false);
  assert.equal(offerSchema.safeParse(rule({value:10_000,freeConfirmed:true})).success,true);
  assert.equal(result({method:'buyget',buy:2,give:1}).benefit.amount,1000);
  const config={kind:'bundle',method:'price',value:1500,components:[{variantId:'a',quantity:1},{variantId:'b',quantity:1}]};
  assert.equal(result(config,[item({quantity:1}),item({variantId:'b',quantity:1})]).benefit.amount,500);
  assert.equal(result(config).reason,'BUNDLE_ITEMS');
});
