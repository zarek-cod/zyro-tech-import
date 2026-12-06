import { Hono } from 'hono';
import { z } from 'zod';
import { productSchema } from '@zyro/domain';
import { type Env, Problem, audit, json, rate, validate } from '../../../core/http';
import { changed, owner, session } from '../../auth/routes';
import { images, multipart, serve } from '../../media/services/files';
import { browse, browseSchema, catalog } from '../repositories';
import { advertisePrices } from '../../promotions/services/benefits';

const productId = (value: string) => validate(z.uuid(), value);
const lookup = z.object({ name: z.string().trim().min(2).max(80), brand: z.uuid().optional() });
const stock = z.object({ stock: z.number().int().min(0).max(100_000), previous: z.number().int().min(0).max(100_000) });
const productInput = z.object({ product: productSchema, revision: z.number().int().min(0) });
export const publicCatalog = new Hono<Env>()
  .get('/', async c => c.json(await advertisePrices(c.env,await catalog(c.env.DB,true))))
  .get('/browse', async c => {
    const page=await browse(c.env.DB,true,validate(browseSchema,c.req.query()));
    return c.json({...page,items:await advertisePrices(c.env,page.items)});
  })
  .get('/models', async c => {
    const brand = validate(z.string().trim().min(1).max(80),c.req.query('brand'));
    const rows = await c.env.DB.prepare(`SELECT DISTINCT m.name FROM models m
      JOIN brands b ON b.id=m.brand_id JOIN products p ON p.model=m.id
      WHERE p.published=1 AND b.name=? COLLATE NOCASE ORDER BY m.name LIMIT 35`).bind(brand).all<{name:string}>();
    return c.json(rows.results.map(item=>item.name));
  })
  .get('/facets', async c => {
    const db = c.env.DB;
    const [categories,brands,colors,capacities] = await db.batch([
      db.prepare('SELECT id,name FROM categories ORDER BY name'),
      db.prepare('SELECT DISTINCT b.name AS value FROM products p JOIN brands b ON p.brand=b.id WHERE p.published=1 ORDER BY value'),
      db.prepare("SELECT DISTINCT v.color AS value FROM variants v JOIN products p ON p.id=v.product_id WHERE p.published=1 AND v.active=1 AND v.color<>'' ORDER BY value"),
      db.prepare("SELECT DISTINCT v.capacity AS value FROM variants v JOIN products p ON p.id=v.product_id WHERE p.published=1 AND v.active=1 AND v.capacity<>'' ORDER BY value"),
    ]);
    const values = (rows: unknown[]) => (rows as {value:string}[]).map(row => row.value);
    return c.json({categories:categories.results,brands:values(brands.results),colors:values(colors.results),capacities:values(capacities.results)});
  })
  .get('/product/:id', async c => {
    const [result] = await catalog(c.env.DB, true, productId(c.req.param('id')));
    if (!result) throw new Problem(404, 'PRODUCT', 'Producto no disponible.');
    return c.json((await advertisePrices(c.env,[result]))[0]);
  })
  .get('/photo/:id', async c => {
    const id = productId(c.req.param('id'));
    const type = await c.env.DB.prepare('SELECT m.type FROM media m JOIN products p ON p.id=m.product_id WHERE m.id=? AND p.published=1').bind(id).first<string>('type');
    if (!type) throw new Problem(404, 'MEDIA', 'Foto no disponible.');
    return serve(c, id, type, true);
  });

export const adminCatalog = new Hono<Env>().use('*', session, changed, owner)
  .get('/', async c => c.json(await catalog(c.env.DB, false)))
  .get('/browse', async c => c.json(await browse(c.env.DB,false,validate(browseSchema,c.req.query()))))
  .get('/product/:id', async c => {
    const [product] = await catalog(c.env.DB,false,productId(c.req.param('id')));
    if(!product)throw new Problem(404,'PRODUCT','El producto no existe.');
    return c.json(product);
  })
  .post('/categories', async c => {
    const input = validate(z.object({id:z.string().regex(/^[a-z0-9-]{2,40}$/),name:z.string().trim().min(2).max(65)}),await json(c));
    try {
      await c.env.DB.batch([c.env.DB.prepare('INSERT INTO categories(id,name) VALUES (?,?)').bind(input.id,input.name),audit(c.env.DB,c.get('identity').id,'catalog.category_created',input.id)]);
    } catch (error) {
      if (String(error).includes('UNIQUE')) throw new Problem(409,'DUPLICATE_CATEGORY','La categoría o su identificador ya existe.');
      throw error;
    }
    return c.json(input,201);
  })
  .get('/lookups', async c => {
    const rows = await c.env.DB.batch([
      c.env.DB.prepare('SELECT * FROM categories ORDER BY name'),
      c.env.DB.prepare('SELECT * FROM brands ORDER BY name'),
      c.env.DB.prepare('SELECT * FROM models ORDER BY name'),
    ]);
    return c.json({ categories: rows[0].results, brands: rows[1].results, models: rows[2].results });
  })
  .post('/lookups', async c => {
    const data = validate(lookup, await json(c));
    const id = crypto.randomUUID();
    const db = c.env.DB;
    const statement = data.brand ? db.prepare('INSERT INTO models VALUES (?,?,?)').bind(id, data.brand, data.name)
      : db.prepare('INSERT INTO brands VALUES (?,?)').bind(id, data.name);
    try { await db.batch([statement, audit(db, c.get('identity').id, 'catalog.lookup_created', id)]); }
    catch (error) {
      if (String(error).includes('constraint')) throw new Problem(409, 'LOOKUP', 'El nombre ya existe o la marca no es válida.');
      throw error;
    }
    return c.json({ id }, 201);
  })
  .post('/photos', async c => {
    const actor = c.get('identity').id;
    await rate(c, `product-photos:${actor}`, 30, 3600);
    const [image] = await images(await multipart(c, 1), 1);
    if (!image) throw new Problem(400, 'IMAGE', 'Selecciona una fotografía.');
    await c.env.MEDIA.put(image.id, image.data, { httpMetadata: { contentType: image.type } });
    try {
      await c.env.DB.prepare('INSERT INTO media(id,owner,type,created) VALUES (?,?,?,?)').bind(image.id, actor, image.type, Date.now()).run();
    } catch (error) { await c.env.MEDIA.delete(image.id); throw error; }
    return c.json({ id: image.id }, 201);
  })
  .put('/:id', async c => {
    const id = productId(c.req.param('id'));
    const { product, revision } = validate(productInput, await json(c));
    const db = c.env.DB;
    const actor = c.get('identity').id;
    const previous = await db.prepare('SELECT revision FROM products WHERE id=?').bind(id).first<number>('revision');
    if ((previous ?? 0) !== revision) throw new Problem(409, 'PRODUCT_CHANGED', 'El producto cambió. Recarga antes de guardar.');
    if (product.category && !await db.prepare('SELECT id FROM categories WHERE id=?').bind(product.category).first()) throw new Problem(400, 'CATEGORY', 'La categoría no existe.', { 'product.category': 'Selecciona una categoría válida.' });
    if (product.brand && !await db.prepare('SELECT id FROM brands WHERE id=?').bind(product.brand).first()) throw new Problem(400, 'BRAND', 'La marca no existe.', { 'product.brand': 'Selecciona una marca válida.' });
    if (product.model && !await db.prepare('SELECT id FROM models WHERE id=? AND brand_id=?').bind(product.model, product.brand).first()) throw new Problem(400, 'MODEL', 'El modelo no corresponde a la marca.', { 'product.model': 'Selecciona un modelo de la marca.' });
    for (const photo of product.photoIds) {
      if (!await db.prepare('SELECT id FROM media WHERE id=? AND request_id IS NULL AND (product_id=? OR (product_id IS NULL AND owner=?))').bind(photo, id, actor).first()) {
        throw new Problem(400, 'PHOTO', 'La fotografía no está disponible.', { 'product.photoIds': 'Vuelve a cargar la fotografía.' });
      }
    }
    const existing = (await db.prepare('SELECT id FROM variants WHERE product_id=?').bind(id).all<{id:string}>()).results;
    const rows = new Set(existing.map(row => row.id));
    const now = Date.now();
    const data = [product.name, product.category || null, product.brand, product.model, product.description,
      product.warranty, product.specifications, product.compatibility, Number(product.publish), now, revision + 1,product.seoTitle,product.seoDescription,id];
    const statements = [
      previous ? db.prepare(`UPDATE products SET name=?,category=?,brand=?,model=?,description=?,warranty=?,specifications=?,compatibility=?,published=?,updated=?,revision=?,seo_title=?,seo_description=? WHERE id=?`).bind(...data)
        : db.prepare(`INSERT INTO products(name,category,brand,model,description,warranty,specifications,compatibility,published,updated,revision,seo_title,seo_description,id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(...data),
      db.prepare('UPDATE variants SET active=0 WHERE product_id=?').bind(id),
      db.prepare(`UPDATE media SET product_id=NULL WHERE product_id=?${product.photoIds.length ? ' AND id NOT IN (' + product.photoIds.map(() => '?').join(',') + ')' : ''}`)
        .bind(id,...product.photoIds),
    ];
    for (const item of product.variants) {
      if (item.id && !rows.has(item.id)) throw new Problem(400, 'VARIANT', 'La variante no pertenece al producto.');
      const values = [item.sku, item.capacity, item.color, item.condition, item.priceCents, item.salePriceCents, item.saleUntil, item.battery,JSON.stringify(item.notes)];
      statements.push(item.id ? db.prepare('UPDATE variants SET sku=?,capacity=?,color=?,condition=?,price=?,sale=?,sale_until=?,battery=?,notes=?,active=1 WHERE id=?').bind(...values, item.id)
        : db.prepare('INSERT INTO variants(sku,capacity,color,condition,price,sale,sale_until,battery,notes,stock,id,product_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
          .bind(...values, item.stock, crypto.randomUUID(), id));
    }
    for (const [position,photo] of product.photoIds.entries()) {
      statements.push(db.prepare('UPDATE media SET product_id=?,position=? WHERE id=? AND request_id IS NULL AND (product_id=? OR (product_id IS NULL AND owner=?))')
        .bind(id,position,photo,id,actor));
      // D1 rolls back the batch if another save took the staged photo during validation.
      statements.push(db.prepare('SELECT CASE WHEN changes()!=1 THEN abs(-9223372036854775808) END'));
    }
    statements.push(audit(db, actor, product.publish ? 'product.published' : 'product.draft_saved', id));
    try { await db.batch(statements); }
    catch (error) {
      if (String(error).includes('variants.sku')) throw new Problem(409, 'DUPLICATE_SKU', 'El SKU ya está registrado.', { 'product.variants': 'Usa un SKU único para cada variante.' });
      if (String(error).includes('integer overflow')) throw new Problem(409, 'PHOTO_CHANGED', 'Una foto ya no está disponible. Vuelve a cargarla.');
      if (String(error).includes('PRODUCT_CHANGED') || String(error).includes('products.id')) throw new Problem(409, 'PRODUCT_CHANGED', 'El producto cambió. Recarga antes de guardar.');
      throw error;
    }
    return c.json((await catalog(db, false, id))[0]);
  })
  .put('/stock/:id', async c => {
    const id = productId(c.req.param('id'));
    const data = validate(stock, await json(c));
    const db = c.env.DB;
    const now = Date.now();
    const statements = [
      db.prepare('UPDATE variants SET stock=? WHERE id=? AND stock=? AND active=1 RETURNING sku,stock').bind(data.stock,id,data.previous),
      db.prepare("INSERT INTO audit(actor,event,target,created) SELECT ?,'inventory.updated',?,? WHERE changes()=1")
        .bind(c.get('identity').id,id,now),
    ];
    if (data.stock < data.previous && data.stock <= 2) statements.push(db.prepare(`INSERT OR IGNORE INTO outbox(key,event,audience,reference,created,next_at)
      SELECT ?,?,'admin',sku,?,? FROM variants WHERE id=? AND changes()=1`)
      .bind(`stock:${id}:${data.stock === 0 ? 0 : 1}:${Math.floor(now/3_600_000)}`,data.stock === 0 ? 'no_stock' : 'low_stock',now,now,id));
    const [updated] = await db.batch<{sku:string;stock:number}>(statements);
    if (!updated.results[0]) throw new Problem(409, 'STOCK_CHANGED', 'El inventario cambió. Recarga y vuelve a intentar.');
    return c.json(updated.results[0]);
  });
