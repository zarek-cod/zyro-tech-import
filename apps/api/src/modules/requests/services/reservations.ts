const key='order_hold_minutes';
export async function holdMinutes(db:D1Database) {
  const value=await db.prepare('SELECT value FROM settings WHERE key=?').bind(key).first<string>('value');
  return value===null?1440:Number(value);
}
export const setHoldMinutes=(db:D1Database,value:number)=>db.prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,String(value));
export async function expireHolds(db:D1Database,now=Date.now()) {
  const result=await db.prepare(`UPDATE requests SET status='cancelled',updated=? WHERE status='received' AND kind='order' AND id IN (
    SELECT h.order_id FROM order_hold_deadlines h JOIN requests r ON r.id=h.order_id
    WHERE h.expires<=? AND h.expired_at IS NULL AND r.status='received' ORDER BY h.expires LIMIT 100) RETURNING id`).bind(now,now).all<{id:string}>();
  return result.results.length;
}
