import { unitNotesSchema, type ProductMessage, type Page } from '@zyro/domain';
import { z } from 'zod';

export interface VariantRow {
  id: string; product_id: string; sku: string; capacity: string; color: string; condition: ProductMessage['condition'];
  price: number; sale: number | null; sale_until: string | null; stock: number; battery: number | null;
  notes: string;
}
interface ProductRow {
  id: string; name: string; category: string; brand: string; model: string; description: string; warranty: string;
  specifications: string; compatibility: string; published: number; revision: number; brandName: string; modelName: string;
  categoryName: string | null;
  seo_title:string;seo_description:string;
}
export const currentPrice = (row: VariantRow, now = new Date().toISOString()) =>
  row.sale !== null && row.sale_until && row.sale_until > now ? row.sale : row.price;
const select = `SELECT p.*, b.name AS brandName, m.name AS modelName, c.name AS categoryName FROM products p
  LEFT JOIN brands b ON b.id=p.brand LEFT JOIN models m ON m.id=p.model LEFT JOIN categories c ON c.id=p.category`;
export async function catalog(db: D1Database, published: boolean, id?: string) {
  const visibility = published ? 'AND p.published=1' : '';
  const filter = id ? 'AND p.id=?' : '';
  const query = db.prepare(`${select} WHERE 1=1 ${visibility} ${filter} ORDER BY p.updated DESC LIMIT 75`);
  const products = (await (id ? query.bind(id) : query).all<ProductRow>()).results;
  return attach(db,products);
}
export async function catalogSelection(db:D1Database,ids:string[],variants:string[]) {
  if(!ids.length&&!variants.length)return [];
  const result=await db.prepare(`${select} WHERE p.published=1 AND (p.id IN (SELECT value FROM json_each(?)) OR p.id IN
    (SELECT product_id FROM variants WHERE id IN (SELECT value FROM json_each(?)))) ORDER BY p.updated DESC LIMIT 75`)
    .bind(JSON.stringify(ids),JSON.stringify(variants)).all<ProductRow>();
  return attach(db,result.results);
}

export const browseSchema = z.object({
  page:z.coerce.number().int().min(1).max(100_000).default(1),
  size:z.coerce.number().int().min(1).max(48).default(12),
  q:z.string().trim().max(100).default(''), category:z.string().max(50).default(''),
  brand:z.string().max(80).default(''), color:z.string().max(50).default(''), capacity:z.string().max(50).default(''),
  condition:z.enum(['','new','used','refurbished']).default(''), availability:z.enum(['','stock','sold']).default(''),
  offer:z.enum(['','1']).default(''), warranty:z.enum(['','1']).default(''),
  sort:z.enum(['recent','price-asc','price-desc','name']).default('recent'),
  min:z.coerce.number().int().min(0).max(100_000_000).optional(),
  max:z.coerce.number().int().min(0).max(100_000_000).optional(),
}).refine(value => value.min === undefined || value.max === undefined || value.min <= value.max,'El precio máximo debe igualar o superar al mínimo.');
type Browse = z.output<typeof browseSchema>;
const price = "(CASE WHEN v.sale IS NOT NULL AND v.sale_until>strftime('%Y-%m-%dT%H:%M:%fZ','now') THEN v.sale ELSE v.price END)";

export async function browse(db: D1Database, published: boolean, filters: Browse) {
  const where: string[] = [];
  const args: (string|number)[] = [];
  const restrict = (predicate: string, ...values: (string|number)[]) => {where.push(predicate);args.push(...values);};
  if (published) restrict('p.published=1');
  if (filters.category === 'accesorios-todos') restrict("p.category NOT IN ('celulares','tablets')");
  else if (filters.category) restrict('p.category=?',filters.category);
  if (filters.brand) restrict('b.name=? COLLATE NOCASE',filters.brand);
  if (filters.warranty) restrict("trim(p.warranty)<>''");
  for (const term of filters.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0,6)) {
    restrict("instr(lower(p.name||' '||coalesce(b.name,'')||' '||coalesce(m.name,'')||' '||p.specifications),?)>0",term);
  }
  const variant = ['v.product_id=p.id','v.active=1'];
  const variantArguments: (string|number)[] = [];
  for (const key of ['color','capacity','condition'] as const) {
    if (filters[key]) {variant.push('v.' + key + '=? COLLATE NOCASE');variantArguments.push(filters[key]);}
  }
  if (filters.availability) variant.push(filters.availability === 'stock' ? 'v.stock>0' : 'v.stock=0');
  if (filters.offer) variant.push(price + '<v.price');
  if (filters.min !== undefined) {variant.push(price + '>=?');variantArguments.push(filters.min);}
  if (filters.max !== undefined) {variant.push(price + '<=?');variantArguments.push(filters.max);}
  if (variant.length > 2) restrict('EXISTS(SELECT 1 FROM variants v WHERE ' + variant.join(' AND ') + ')',...variantArguments);
  const sorts = {
    recent:'p.updated DESC,p.id', name:'p.name COLLATE NOCASE,p.id',
    'price-asc':`(SELECT min(${price}) FROM variants v WHERE v.product_id=p.id AND v.active=1) ASC,p.id`,
    'price-desc':`(SELECT min(${price}) FROM variants v WHERE v.product_id=p.id AND v.active=1) DESC,p.id`,
  };
  const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const results = await db.batch([
    db.prepare('SELECT count(*) AS total FROM products p LEFT JOIN brands b ON b.id=p.brand LEFT JOIN models m ON m.id=p.model'+clause).bind(...args),
    db.prepare(select + clause + ' ORDER BY ' + sorts[filters.sort] + ' LIMIT ? OFFSET ?').bind(...args,filters.size,(filters.page-1)*filters.size),
  ]);
  const {total} = results[0].results[0] as {total:number};
  const page = { items:await attach(db,results[1].results as unknown as ProductRow[]),total,page:filters.page,size:filters.size,pages:Math.ceil(total/filters.size) };
  return page satisfies Page<(typeof page.items)[number]>;
}

async function attach(db: D1Database, products: ProductRow[]) {
  if (!products.length) return [];
  const ids = products.map(product => product.id);
  const placeholders = ids.map(() => '?').join(',');
  const [variants, photos] = await Promise.all([
    db.prepare(`SELECT * FROM variants WHERE active=1 AND product_id IN (${placeholders}) ORDER BY rowid`).bind(...ids).all<VariantRow>(),
    db.prepare(`SELECT id,product_id FROM media WHERE product_id IN (${placeholders}) ORDER BY position,rowid`).bind(...ids).all<{id:string; product_id:string}>(),
  ]);
  return products.map(({seo_title:seoTitle,seo_description:seoDescription,...product}) => ({
    ...product,
    seoTitle,seoDescription,
    photos: photos.results.filter(photo => photo.product_id === product.id).map(photo => photo.id),
    variants: variants.results.filter(variant => variant.product_id === product.id).map(variant => ({
      id: variant.id, sku: variant.sku, capacity: variant.capacity, color: variant.color, condition: variant.condition,
      priceCents: currentPrice(variant), regularPrice: variant.price, salePriceCents: variant.sale, saleUntil: variant.sale_until, stock: variant.stock, battery: variant.battery,
      notes:unitNotesSchema.parse(JSON.parse(variant.notes)),
    })),
  }));
}
