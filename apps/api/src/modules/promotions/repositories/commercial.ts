import type { Campaign, Offer, Usage } from '@zyro/campaigns';
import { local, type Bindings } from '../../../core/http';

export const demoCommerce = (env:Bindings) => local(env)&&env.ZYRO_DEMO==='1';
export const simulatedClock = (env:Bindings) => demoCommerce(env)||env.APP_ENV==='test';
export async function clientKey(env:Bindings,phone:string) {
  if(!phone||!env.AUTH_TOTP_KEY)return '';
  const text=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',text.encode('zyro-order-benefits:'+env.AUTH_TOTP_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=await crypto.subtle.sign('HMAC',key,text.encode(phone));
  return Array.from(new Uint8Array(signature),value=>value.toString(16).padStart(2,'0')).join('');
}
export async function commerceTime(env:Bindings) {
  if(!simulatedClock(env))return Date.now();
  return (await env.DB.prepare('SELECT instant FROM demo_commercial_clock WHERE id=1').first<number>('instant'))??Date.now();
}

export async function campaigns(db:D1Database) {
  const rows=await db.prepare('SELECT id,content FROM seasonal_campaigns ORDER BY updated DESC').all<{id:string;content:string}>();
  return rows.results.map(row=>({id:row.id,...JSON.parse(row.content)}) as Campaign);
}
type OfferRow={id:string;config:string};
const readOffer=(row:OfferRow):Offer=>({id:row.id,...JSON.parse(row.config)});
export async function offers(db:D1Database) {
  return (await db.prepare('SELECT id,config FROM commercial_offers ORDER BY updated DESC').all<OfferRow>()).results.map(readOffer);
}
export async function checkoutOffers(db:D1Database,codes:string[],now:number) {
  const automatic=db.prepare(`SELECT id,config FROM commercial_offers WHERE kind<>'coupon' AND status='published'
    AND (starts IS NULL OR starts<=?) AND (ends IS NULL OR ends>?)`).bind(now,now);
  const results=codes.length?await db.batch<OfferRow>([automatic,
    db.prepare(`SELECT id,config FROM commercial_offers WHERE code IN (${codes.map(()=>'?').join(',')})`).bind(...codes)]):[await automatic.all<OfferRow>()];
  return results.flatMap(result=>result.results.map(readOffer));
}
export async function usageOf(db:D1Database,ids:string[],now:number,phone='',client='') {
  if(!ids.length)return new Map<string,Usage>();
  const day=Math.floor((now-18_000_000)/86_400_000)*86_400_000+18_000_000;
  const rows=await db.prepare(`SELECT b.offer_id AS id, sum(b.released_at IS NULL) AS count,
    sum(CASE WHEN b.released_at IS NULL THEN b.units ELSE 0 END) AS units,
    sum(CASE WHEN b.released_at IS NULL THEN b.amount ELSE 0 END) AS value,
    sum(b.released_at IS NULL AND ((?<>'' AND k.client_key=?) OR (?<>'' AND r.phone=?))) AS phone,
    sum(b.released_at IS NULL AND b.redeemed_at>=? AND b.redeemed_at<?) AS period,
    sum(b.released_at IS NOT NULL) AS released, sum(b.released_at IS NULL AND r.status='received') AS reserved,
    sum(b.released_at IS NULL AND r.status<>'received') AS consumed, sum(h.expired_at IS NOT NULL) AS expired
    FROM order_benefits b JOIN requests r ON r.id=b.order_id LEFT JOIN order_hold_deadlines h ON h.order_id=b.order_id
    LEFT JOIN order_client_keys k ON k.order_id=b.order_id
    WHERE b.offer_id IN (SELECT value FROM json_each(?)) GROUP BY b.offer_id`)
    .bind(client,client,phone,phone,day,day+86_400_000,JSON.stringify(ids)).all<Usage&{id:string}>();
  return new Map(rows.results.map(({id,...row})=>[id,row]));
}
