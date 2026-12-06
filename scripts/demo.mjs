import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, mkdirSync, existsSync, renameSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultStudio } from '../packages/domain/src/commerce.ts';
import { christmasWindow, defaultCampaign, emptySelection, newOffer } from '../packages/campaigns/src/model.ts';

const root = fileURLToPath(new URL('../',import.meta.url));
const local = join(root,'.local');
export const demoFolder = join(local,'demo');
export const demoState = join(demoFolder,'state');
export const demoEnv = join(demoFolder,'worker.env');
export const demoCredentials = join(demoFolder,'ACCESO-ADMIN-DEMO.txt');
const tracking = randomBytes(32).toString('hex');
const require = createRequire(join(root,'node_modules','wrangler','wrangler-dist','cli.js'));
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
const source = [
  ['Apple','iPhone 16 Pro','Titanio negro','a1',429900],['Apple','iPhone 16','Ultramarino','a2',339900],
  ['Apple','iPhone 15','Verde menta','a3',269900],['Apple','iPhone 14','Azul medianoche','a4',219900],
  ['Apple','iPhone 13','Blanco','a5',169900],['Apple','iPhone SE','Negro','a6',104900],
  ['Samsung','Galaxy S25 Ultra','Negro','a7',469900],['Samsung','Galaxy S24','Azul hielo','a8',259900],
  ['Samsung','Galaxy A55','Lila','a9',139900],['Samsung','Galaxy Z Flip6','Grafito','b1',299900],
  ['Xiaomi','Xiaomi 14','Grafito','b2',259900],['Xiaomi','Redmi Note 13 Pro','Azul','b3',104900],
  ['POCO','POCO X6 Pro','Amarillo','b4',129900],['Motorola','Motorola Edge 50','Borgoña','b5',154900],
  ['Motorola','Moto G84','Verde grisáceo','b6',89900],['Honor','Honor Magic6 Pro','Verde profundo','b7',289900],
  ['Honor','Honor X9b','Azul hielo','b8',99900],['Xiaomi','Redmi Pad','Plata','b9',94900,'tablets'],
  ['Apple','AirPods Pro','Blanco','c1',84900,'audio'],['Samsung','Galaxy Buds','Grafito','c2',64900,'audio'],
  ['ZYRO','Adaptador de pared USB-C','Blanco','c3',6900,'cargadores'],['ZYRO','Cable USB-C trenzado','Grafito','c4',4900,'cables'],
  ['ZYRO','Funda de silicona','Azul claro','c5',5900,'fundas'],['ZYRO','Protector de vidrio','Transparente','c6',3900,'protectores'],
  ['ZYRO','Power Bank USB-C','Azul marino','c7',13900,'energia'],['ZYRO','Smartwatch Active','Negro','c8',27900,'relojes'],
  ['ZYRO','Audífonos envolventes','Crema','c9',19900,'audio'],
];
const used = [0,1,2,3,4,6,7,9,13];
const fixtures = [...source.map(row=>({row,preowned:false})),...used.map(index=>({row:source[index],preowned:true}))];
const categories = {
  tablets:'Tablets',audio:'Audífonos',cargadores:'Cargadores',cables:'Cables',fundas:'Fundas',protectores:'Protectores',
  energia:'Energía portátil',relojes:'Smartwatch',
};
const id = label => {
  const hash = createHash('sha256').update('zyro-demo-v2/'+label).digest('hex');
  return hash.slice(0,8)+'-'+hash.slice(8,12)+'-4'+hash.slice(13,16)+'-8'+hash.slice(17,20)+'-'+hash.slice(20,32);
};
function checkedDemoPath() {
  if (resolve(demoFolder) !== resolve(local,'demo')) throw new Error('Destino DEMO inválido.');
  if (existsSync(demoFolder) && realpathSync(demoFolder) !== resolve(realpathSync(local),'demo')) throw new Error('La carpeta DEMO debe estar dentro de .local.');
}
async function seedMarketing(db) {
  if(await db.prepare("SELECT 1 FROM settings WHERE key='demo_v3_seed'").first())return;
  const now=Date.now();
  const campaign={...defaultCampaign,id:id('christmas-2026'),status:'published',revision:1,
    terms:'Precios y disponibilidad de demostración. Los beneficios se verifican al registrar el pedido. Vigencia en hora de Lima.'};
  const offer=(key,kind,config)=>({...newOffer(kind),id:id('v3-'+key),title:key,status:'published',revision:1,...config});
  const toys={...emptySelection,categories:['audio','cargadores','cables','energia','fundas','protectores','relojes']};
  const rules=[
    offer('Accesorios en Navidad','discount',{campaignId:campaign.id,include:toys,method:'tier',tiers:[{from:3,bps:1000},{from:5,bps:2000}]}),
    offer('Celulares seleccionados','discount',{campaignId:campaign.id,include:{...emptySelection,products:[1,2,7,8,29,30,31].map(i=>id('product-'+i))},value:1200,priority:10}),
    offer('Último tramo de Navidad','flash',{campaignId:campaign.id,start:christmasWindow.start,end:christmasWindow.end,value:1800,priority:25,unitLimit:25,maxUnits:2,
      include:{...emptySelection,products:[id('product-4'),id('product-23'),id('product-24')]}}),
    offer('Energía para llevar','bundle',{campaignId:campaign.id,visibility:'public',method:'price',value:9490,priority:40,stack:true,
      components:[{variantId:id('variant-20'),quantity:1},{variantId:id('variant-21'),quantity:1}]}),
    offer('Regalo de bienvenida','coupon',{code:'REGALO15',visibility:'public',campaignId:campaign.id,value:1500,minSpend:9900,perPhone:1,limit:100,stack:true,maxDiscount:25000}),
    offer('Arma tu pedido','coupon',{code:'CINCO20',visibility:'public',campaignId:campaign.id,include:toys,value:2000,minQty:5,limit:50,stack:true}),
    offer('Beneficio sin fecha final','coupon',{code:'ZYROSIEMPRE',visibility:'public',value:500,stack:true}),
    offer('Vencido DEMO','coupon',{code:'VENCIDO26',start:christmasWindow.start-86_400_000,end:christmasWindow.start}),
    offer('Programación DEMO','coupon',{code:'PROGRAMADO26',start:Date.parse('2026-12-20T08:30:00-05:00'),end:christmasWindow.end}),
    offer('Canjes agotados DEMO','coupon',{code:'AGOTADO26',limit:1}),
  ];
  const commands=[db.prepare('INSERT INTO seasonal_campaigns VALUES (?,?,?,?,?,?,?,?)')
    .bind(campaign.id,campaign.theme,campaign.status,campaign.start,campaign.end,campaign.revision,JSON.stringify(campaign),now)];
  for(const rule of rules)commands.push(db.prepare('INSERT INTO commercial_offers VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(rule.id,rule.code||null,rule.kind,rule.campaignId,rule.status,rule.start,rule.end,rule.revision,JSON.stringify(rule),now));
  const exhausted=rules.at(-1);
  commands.push(db.prepare(`INSERT INTO order_benefits (order_id,offer_id,revision,amount,units,redeemed_at,snapshot) VALUES (?,?,?,?,?,?,?)`)
    .bind(id('request-4'),exhausted.id,1,1,1,now,JSON.stringify({title:exhausted.title,code:exhausted.code,demonstration:true})));
  commands.push(db.prepare('INSERT INTO settings VALUES (?,?)').bind('demo_v3_seed',String(now)));
  await db.batch(commands);
  console.log('Marketing V3 listo en DEMO.');
}
export async function seedDemo({migrate,bootstrap,protect,reset=false}) {
  if (existsSync(join(local,'services.lock'))) throw new Error('Detén los servicios antes de preparar la base DEMO.');
  checkedDemoPath();
  if (reset && existsSync(demoFolder)) {
    const archive = join(local,'demo-anterior-'+Date.now());
    if (resolve(archive,'..') !== resolve(local)) throw new Error('Ruta de archivo DEMO inválida.');
    renameSync(demoFolder,archive);
    console.log('Copia anterior de DEMO archivada en '+archive);
  }
  if (!existsSync(demoFolder)) {mkdirSync(demoFolder,{mode:0o700});protect(demoFolder,true);}
  if (!existsSync(demoEnv)) {
    writeFileSync(demoEnv,'APP_ENV=development\nWA_MODE=mock\nZYRO_DEMO=1\nAUTH_TOTP_KEY='+randomBytes(32).toString('hex')+'\n',{flag:'wx',mode:0o600});
    protect(demoEnv);
  }
  migrate(demoState);
  bootstrap({persist:demoState,file:demoCredentials});
  const config = JSON.parse(readFileSync(join(root,'apps/api/wrangler.jsonc'),'utf8'));
  const simulator = new Miniflare(convertV4MiniflareOptions({
    modules:true,script:'export default {}',
    resourcePersistencePath:join(demoState,'v3'),d1Databases:{DB:config.d1_databases[0].database_id},
    r2Buckets:{MEDIA:config.r2_buckets[0].bucket_name},
  }));
  try {
    const db = await simulator.getD1Database('DB');
    const completed = await db.prepare("SELECT value FROM settings WHERE key='demo_v2_seed'").first('value');
    if (completed) {await seedMarketing(db);console.log('El catálogo DEMO ya existe.');return;}
    const media = await simulator.getR2Bucket('MEDIA');
    const now = Date.now();
    const day = 86_400_000;
    const expires = new Date(now+45*day).toISOString();
    const inserts = Object.entries(categories).map(([key,name])=>db.prepare('INSERT INTO categories VALUES(?,?)').bind(key,name));
    for (const brand of new Set(source.map(row=>row[0]))) inserts.push(db.prepare('INSERT INTO brands VALUES(?,?)').bind(id(brand),brand));
    for (const [brand,name] of source) inserts.push(db.prepare('INSERT INTO models VALUES(?,?,?)').bind(id(name),id(brand),name));
    for (const [index,{row,preowned}] of fixtures.entries()) {
      const [brand,name,color,image,amount,category='celulares'] = row;
      const product=id('product-'+index);
      const images = [id('photo-'+index),id('photo-detail-'+index)];
      const variant=id('variant-'+index);
      const cost=preowned ? Math.round(amount*.78/100)*100 : amount;
      const storage=category==='celulares'||category==='tablets' ? (index%3===0 ? '256 GB' : '128 GB') : '';
      const productName = preowned ? name+' · Seminuevo' : name;
      const description = category==='celulares' ? 'Explora capacidad, color y disponibilidad en esta ficha de demostración. Las imágenes son referencias generadas para el catálogo DEMO.'
        : 'Pieza de demostración para explorar características y compatibilidad. Imagen referencial generada.';
      const warranty = preowned ? 'Cobertura DEMO de 3 meses, sin validez comercial.' : 'Cobertura DEMO de 6 meses, sin validez comercial.';
      const specifications = [storage && 'Capacidad de la variante: '+storage,color && 'Acabado de referencia: '+color,
        preowned ? 'Condición estética DEMO: grado A, con marcas leves. Condición funcional DEMO: operativa.' : 'Condición DEMO: nuevo.'].filter(Boolean).join('\n');
      const compatibility = category==='celulares' ? 'Confirma el modelo exacto antes de elegir accesorios.' : 'Compatibilidad referencial. Verifica con tu dispositivo.';
      inserts.push(db.prepare('INSERT INTO products(id,name,category,brand,model,description,warranty,specifications,compatibility,published,updated,revision) VALUES(?,?,?,?,?,?,?,?,?,1,?,1)').bind(product,productName,category,id(brand),id(name),description,
        warranty,specifications,compatibility,now-index*3_600_000));
      const stock=index%8===6 ? 0 : index%7===4 ? 2 : 3+(index%6);
      const sale=index%3===0 ? Math.round(cost*.90/100)*100 : null;
      const condition=preowned ? 'used' : 'new';
      const notes=preowned ? JSON.stringify({aesthetic:'Grado A DEMO, marcas leves.',functional:'Operativo en este ejemplo.',included:'Equipo y cable de demostración.',history:'Sin historial real asociado.'}) : '{}';
      const variantSql='INSERT INTO variants(id,product_id,sku,capacity,color,condition,price,sale,sale_until,stock,battery,notes,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)';
      inserts.push(db.prepare(variantSql).bind(variant,product,'DEMO-'+String(index+1).padStart(3,'0'),
        storage,color,condition,cost,sale,sale ? expires : null,stock,preowned ? 84+(index%14) : null,notes));
      if (category==='celulares' && index%3===0) {
        const otherCapacity=storage==='256 GB' ? '512 GB' : '256 GB';
        inserts.push(db.prepare(variantSql).bind(id('variant-alt-'+index),product,
          'DEMO-'+String(index+1).padStart(3,'0')+'B',otherCapacity,color,condition,cost+26000,null,null,stock?2:0,preowned?88:null,notes));
      }
      const imageBytes=readFileSync(join(root,'assets/demo/products',image+'.webp'));
      const detailPath=join(root,'assets/demo/details',image+'.webp');
      for (const [position,photo] of images.entries()) {
        if(position===1 && !existsSync(detailPath)) continue;
        await media.put(photo,position===0 ? imageBytes : readFileSync(detailPath),{httpMetadata:{contentType:'image/webp'}});
        inserts.push(db.prepare('INSERT INTO media(id,request_id,product_id,owner,type,created,position) VALUES(?,?,?,?,?,?,?)').bind(photo,null,product,null,'image/webp',now,position));
      }
    }
    const campaign = { ...defaultStudio,campaigns:[...defaultStudio.campaigns,
      {id:'ingresos',title:'Explora los nuevos ingresos',subtitle:'Descubre modelos y variantes en el catálogo DEMO.',image:'new',href:'/novedades/',cta:'Ver novedades',enabled:true,start:null,end:null},
      {id:'ofertas',title:'Precios con descuento',subtitle:'Prueba el recorrido de las ofertas y el carrito.',image:'offers',href:'/promociones/',cta:'Ver promociones',enabled:true,start:null,end:null},
      {id:'navidad',title:'Navidad en azul.',subtitle:'Una campaña de demostración para compartir tecnología.',image:'holiday',href:'/promociones/',cta:'Ver campaña',enabled:true,start:now-day,end:now+45*day},
    ]};
    inserts.push(db.prepare('INSERT INTO settings VALUES (?,?)').bind('studio_published',JSON.stringify(campaign)));
    const digest = value=>createHash('sha256').update(value).digest('hex');
    for (let index=0;index<14;index++) {
      const request=id('request-'+index);
      const kind=index%4===0 && index!==0 ? 'order' : index%3===0 ? 'repair' : 'quote';
      const created=now-(index%7)*day;
      const status=kind==='order' ? 'received' : index===0 ? 'repairing' : index%3===0 ? 'diagnosis' : 'received';
      inserts.push(db.prepare('INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(request,kind,'Contacto DEMO','', '',
        kind==='repair'?'Apple':'',kind==='repair'?'iPhone 15':'',kind==='repair'?'Pantalla':'','Registro ficticio de demostración.',
        created,0,digest(index===0?tracking:randomBytes(32).toString('hex')),status,created,created));
      if (kind==='order') {
        inserts.push(db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?)').bind(request,339900,0,null,0,created));
        inserts.push(db.prepare('INSERT INTO order_items VALUES(?,?,?,?,?)').bind(request,id('variant-1'),1,339900,
          JSON.stringify({name:'iPhone 16',sku:'DEMO-002',variantId:id('variant-1'),quantity:1,priceCents:339900})));
      }
    }
    inserts.push(db.prepare('INSERT INTO promotions VALUES(?,?,?,?,?)').bind('DEMO10',10,now-day,now+45*day,1));
    inserts.push(db.prepare('INSERT INTO settings VALUES(?,?)').bind('demo_tracking',tracking),
      db.prepare('INSERT INTO settings VALUES(?,?)').bind('demo_v2_seed',String(now)));
    await db.batch(inserts);
    await seedMarketing(db);
    console.log(fixtures.length+' productos DEMO y '+source.length+' referencias visuales preparados.');
  } finally {
    await simulator.dispose();
  }
}
