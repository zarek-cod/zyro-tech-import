export type ProductCondition = 'new' | 'used' | 'refurbished';
export interface Product { id: string; slug: string; name: string; priceCents: number; currency: 'PEN'; condition: ProductCondition; stock: number; }
export type RepairStatus = 'received' | 'diagnosis' | 'quoted' | 'approved' | 'repairing' | 'testing' | 'ready' | 'delivered' | 'cancelled';
export * from './validation';
export * from './whatsapp';
export * from './commerce';
