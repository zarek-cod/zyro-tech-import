import { type VariantRow, currentPrice } from '../../catalog/repositories';
import { Problem, type Bindings } from '../../../core/http';
import { clientKey, commerceTime } from '../../promotions/repositories/commercial';
import { resolveBenefits } from '../../promotions/services/benefits';
import type { Offer } from '@zyro/campaigns';

type Item = { variantId: string; quantity: number; priceCents: number };
export async function checkout(env:Bindings, items: Item[], codes:string[],{confirm=false,phone='',at,simulate}:{confirm?:boolean;phone?:string;at?:number;simulate?:Offer}={}) {
  if (!items.length) throw new Problem(400, 'EMPTY_CART', 'Agrega al menos una variante al carrito.');
  const db=env.DB;
  const now=at??await commerceTime(env);
  const baseTime=new Date().toISOString();
  const rows = (await db.prepare(`SELECT v.*,p.name,p.category,p.brand,p.revision FROM variants v JOIN products p ON p.id=v.product_id
    WHERE v.active=1 AND p.published=1 AND v.id IN (${items.map(() => '?').join(',')})`).bind(...items.map(item => item.variantId)).all<VariantRow & {name:string;category:string;brand:string;revision:number}>()).results;
  const lines = items.map(item => {
    const variant = rows.find(row => row.id === item.variantId);
    if (!variant || variant.stock < item.quantity) throw new Problem(409, 'STOCK_CHANGED', variant?`Quedan ${variant.stock} unidades de ${variant.name} (${variant.sku}). Actualiza el carrito.`:'Una variante ya no está disponible. Actualiza el carrito.');
    const priceCents = currentPrice(variant, baseTime);
    if (confirm && item.priceCents !== priceCents) throw new Problem(409, 'PRICE_CHANGED', 'El precio cambió. Revisa el total actualizado antes de registrar el pedido.');
    return { variantId: item.variantId, quantity: item.quantity, priceCents, sku: variant.sku, name: variant.name, capacity: variant.capacity,
      color: variant.color, condition: variant.condition, productId: variant.product_id,category:variant.category,brand:variant.brand,regularPrice:variant.price,productRevision:variant.revision };
  });
  const summary = lines.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
  const identity=await clientKey(env,phone);
  const evaluation=await resolveBenefits(db,lines,codes,now,phone,identity,simulate);
  const {applied,rejected,progress,legacyCode,percent,allocations}=evaluation;
  if(confirm&&rejected.length)throw new Problem(409,rejected[0].reason,rejected[0].message,{coupon:rejected[0].message});
  const discount = Math.floor(summary * percent / 100)+applied.reduce((sum,item)=>sum+item.benefit.amount,0);
  const benefits=applied.map(item=>item.benefit);
  if(legacyCode)benefits.push({id:'legacy',title:legacyCode,kind:'coupon',code:legacyCode,amount:discount,units:0,revision:0});
  const nextCheck=applied.flatMap(item=>[item.rule.end,item.campaign?.end]).filter((end):end is number=>typeof end==='number'&&end>now);
  const quote={ lines, summary, discount, percent, total: summary - discount, benefits,rejected,progress, allocations,
    expires:Math.min(now+60_000,...nextCheck),serverNow:now,
    priceChanged:items.some((item,index)=>item.priceCents!==lines[index].priceCents) };
  return {quote, legacyCode, applied, identity};
}
