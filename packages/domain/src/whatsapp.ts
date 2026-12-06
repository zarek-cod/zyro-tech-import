import { normalizePhone, topics } from './validation';

export const initialWhatsApp = '+51906170574';
export type Topic = keyof typeof topics;
export const pen = (cents: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(cents / 100);
export const limaDate = (epoch: number) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' }).format(epoch);

export function clickToChat(phone: string, message: string) {
  const destination = normalizePhone(phone);
  if (!destination) return null;
  return `https://wa.me/${destination.slice(1)}?text=${encodeURIComponent(message)}`;
}

export const conditionLabels = { new: 'Nuevo', used: 'Seminuevo', refurbished: 'Reacondicionado' } as const;
export type ProductMessage = {
  name: string; capacity: string; color: string; condition: keyof typeof conditionLabels;
  priceCents: number; sku: string; url: string;
};
const greeting = 'Hola, ZYRO TECH IMPORT.';
const productLines = (product: ProductMessage) => [
  `Producto: ${product.name}`, product.capacity && `Capacidad: ${product.capacity}`, product.color && `Color: ${product.color}`,
  `Condición: ${conditionLabels[product.condition]}`, `Precio: ${pen(product.priceCents)}`, `Código: ${product.sku}`, `Enlace: ${product.url}`,
].filter(Boolean).join('\n');
export function commercialMessage(topic: Topic, product?: ProductMessage) {
  const prompts: Record<Topic, string> = {
    availability: '¿Podrían confirmarme la disponibilidad?', phone: 'Quisiera más información sobre un celular.',
    accessories: 'Quisiera consultar por accesorios y compatibilidad.', order: 'Quisiera realizar un pedido.',
    repair: 'Quisiera solicitar servicio técnico para mi equipo.', warranty: 'Quisiera consultar las condiciones de garantía.',
    quote: 'Quisiera solicitar una cotización.', promotions: 'Quisiera conocer las promociones vigentes.',
    repairInfo: 'Quisiera consultar sobre una reparación.', tradeIn: 'Quisiera ofrecer mi celular como parte de pago.',
    seller: 'Quisiera conversar con un vendedor.',
  };
  return [greeting, product && productLines(product), prompts[topic]].filter(Boolean).join('\n\n');
}

export function cartMessage(items: { product: ProductMessage; quantity: number }[], totalCents: number, code?: string,
  savings:{title:string;code?:string;amount:number}[]=[]) {
  return [greeting, code ? `Pedido registrado: ${code}` : 'Quisiera consultar por mi carrito:',
    ...items.map(({ product, quantity }) => `${quantity} × ${productLines(product)}\nSubtotal: ${pen(product.priceCents * quantity)}`),
    ...savings.map(item=>`${item.title}${item.code&&item.code!==item.title?' ('+item.code+')':''}: −${pen(item.amount)}`),
    `Total: ${pen(totalCents)}`, '¿Podrían indicarme cómo continuar?'].join('\n\n');
}
