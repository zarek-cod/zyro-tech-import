import { type VariantRow, currentPrice } from '../../catalog/repositories';
import { Problem } from '../../../core/http';

type Item = { variantId: string; quantity: number; priceCents: number };
export async function checkout(db: D1Database, items: Item[], coupon: string, confirmPrice: boolean) {
  if (!items.length) throw new Problem(400, 'EMPTY_CART', 'Agrega al menos una variante al carrito.');
  const now = Date.now();
  const rows = (await db.prepare(`SELECT v.*,p.name FROM variants v JOIN products p ON p.id=v.product_id
    WHERE v.active=1 AND p.published=1 AND v.id IN (${items.map(() => '?').join(',')})`).bind(...items.map(item => item.variantId)).all<VariantRow & {name:string}>()).results;
  const lines = items.map(item => {
    const variant = rows.find(row => row.id === item.variantId);
    if (!variant || variant.stock < item.quantity) throw new Problem(409, 'STOCK_CHANGED', 'La cantidad solicitada ya no está disponible. Actualiza el carrito.');
    const priceCents = currentPrice(variant, new Date(now).toISOString());
    if (confirmPrice && item.priceCents !== priceCents) throw new Problem(409, 'PRICE_CHANGED', 'El precio cambió. Revisa el total actualizado antes de registrar el pedido.');
    return { variantId: item.variantId, quantity: item.quantity, priceCents, sku: variant.sku, name: variant.name, capacity: variant.capacity,
      color: variant.color, condition: variant.condition, productId: variant.product_id };
  });
  const summary = lines.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
  const percent = coupon ? await db.prepare('SELECT percent FROM promotions WHERE code=? AND active=1 AND starts<=? AND ends>?').bind(coupon, now, now).first<number>('percent') : 0;
  if (percent === null) throw new Problem(400, 'COUPON', 'El cupón no existe o ya venció.', { coupon: 'Revisa el código del cupón.' });
  const discount = Math.floor(summary * percent / 100);
  return { lines, summary, discount, percent, total: summary - discount };
}
