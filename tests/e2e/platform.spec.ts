import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOTP, Secret } from 'otpauth';
import { christmasWindow, defaultCampaign, newOffer } from '@zyro/campaigns';
// The same local runner starts each service with an isolated D1 and R2 state.
import { bootstrap, ensureLocal, execute, local, migrate, ready, services, startChild, stopChild } from '../../scripts/local.mjs';

const testServices = services.map((service: {port:number}) => ({...service,port:service.port+10_000}));
const apiUrl = 'http://127.0.0.1:' + testServices[0].port;
const storeUrl = 'http://127.0.0.1:' + testServices[1].port;
const adminUrl = 'http://127.0.0.1:' + testServices[2].port;
const labUrl = 'http://127.0.0.1:' + testServices[3].port;
const temporary = randomBytes(27).toString('base64url');
const changed = randomBytes(29).toString('base64url');
const operatorPassword = randomBytes(29).toString('base64url');
const appSecret = randomBytes(32).toString('hex');
const verifyToken = randomBytes(32).toString('hex');
const expectedSenderId = '12345';
const defaultHeaders = { 'X-Zyro-Request':'1' };
const logo = readFileSync(new URL('../../assets/brand/logo.webp',import.meta.url));
const phone = '906170574';
const children: ReturnType<typeof startChild>[] = [];
let persist:string;
let owner:APIRequestContext;
let publicApi:APIRequestContext;
let productId:string;
let firstVariant:string;
let secondVariant:string;
let repairId:string;

test.describe.configure({mode:'serial'});
test.beforeAll(async () => {
  ensureLocal();
  persist = mkdtempSync(join(local,'e2e-'));
  const workerEnv = join(persist,'worker-test.env');
  writeFileSync(workerEnv,[
    'APP_ENV=test','WA_MODE=mock','WA_APP_SECRET='+appSecret,'WA_VERIFY_TOKEN='+verifyToken,'WA_PHONE_NUMBER_ID='+expectedSenderId,
    'AUTH_TOTP_KEY='+randomBytes(32).toString('hex'),'ALLOWED_ORIGINS='+storeUrl+','+adminUrl+','+labUrl,
  ].join('\n'),{mode:0o600});
  migrate(persist);
  bootstrap({persist,file:null,password:temporary,email:'admin@example.test'});
  bootstrap({persist,file:null,password:temporary,username:'operador',role:'operator'});
  for (const service of testServices) children.push(startChild(service,{persist,workerEnv,apiTarget:apiUrl,quiet:true}));
  await Promise.all(testServices.map(ready));
  owner = await request.newContext({baseURL:apiUrl+'/api/v1/',extraHTTPHeaders:defaultHeaders});
  publicApi = await request.newContext({baseURL:apiUrl+'/api/v1/',extraHTTPHeaders:defaultHeaders});
});
test.afterAll(async () => {
  await owner?.dispose();
  await publicApi?.dispose();
  for (const child of children) stopChild(child);
});

test('autenticación real, protección de rutas, validación por teclado y cambio inicial',async ({page}) => {
  expect((await publicApi.get('admin/settings')).status()).toBe(401);
  expect((await publicApi.post('auth/login',{data:{identity:'no-existe',password:temporary}})).status()).toBe(401);
  expect((await publicApi.post('auth/login',{data:{identity:'administrador',password:'errónea'}})).status()).toBe(401);
  expect((await publicApi.post('auth/login',{headers:{Origin:'http://foreign.example'},data:{identity:'administrador',password:temporary}})).status()).toBe(403);
  const forced = await owner.post('auth/login',{data:{identity:'administrador',password:temporary}});
  expect(forced.status()).toBe(200);
  expect(forced.headers()['set-cookie']).toMatch(/HttpOnly.*SameSite=Strict/i);
  expect((await owner.get('admin/settings')).status()).toBe(403);
  await page.goto(adminUrl+'/configuracion/whatsapp');
  await expect(page.getByRole('heading',{name:'Inicia sesión'})).toBeVisible();
  await expect(page.getByText('Servidor disponible')).toBeVisible();
  await page.getByRole('button',{name:'Ingresar'}).click();
  await expect(page.getByLabel('Usuario o correo')).toBeFocused();
  await page.getByLabel('Usuario o correo').fill('admin@example.test');
  await page.getByLabel('Contraseña',{exact:true}).fill(temporary);
  await page.getByRole('button',{name:'Mostrar'}).click();
  await expect(page.getByLabel('Contraseña',{exact:true})).toHaveAttribute('type','text');
  await page.getByRole('button',{name:'Ocultar'}).click();
  await page.getByRole('button',{name:'Ingresar'}).click();
  await expect(page.getByRole('heading',{name:'Cambia tu contraseña temporal'})).toBeVisible();
  await page.getByLabel('Contraseña actual',{exact:true}).fill(temporary);
  await page.getByLabel('Nueva contraseña',{exact:true}).fill(changed);
  await page.getByLabel('Confirma la nueva contraseña',{exact:true}).fill(changed);
  await page.getByRole('button',{name:'Actualizar contraseña'}).click();
  await expect(page.getByRole('heading',{name:'Números de WhatsApp'})).toBeVisible();
  expect((await owner.get('auth/session')).status()).toBe(401);
  const remembered = await owner.post('auth/login',{data:{identity:'administrador',password:changed,remember:true}});
  expect(remembered.status()).toBe(200);
  expect(remembered.headers()['set-cookie']).toContain('Max-Age=604800');
});

test('roles, expiración y revocación de sesiones',async () => {
  const operator = await request.newContext({baseURL:apiUrl+'/api/v1/',extraHTTPHeaders:defaultHeaders});
  expect((await operator.post('auth/login',{data:{identity:'operador',password:temporary}})).status()).toBe(200);
  expect((await operator.post('auth/password',{data:{current:temporary,password:operatorPassword,confirmation:operatorPassword}})).status()).toBe(200);
  expect((await operator.get('admin/requests')).status()).toBe(200);
  expect((await operator.get('admin/settings')).status()).toBe(403);
  expect((await operator.get('admin/catalog')).status()).toBe(403);
  expect((await operator.post('auth/logout')).status()).toBe(200);
  expect((await operator.get('auth/session')).status()).toBe(401);
  expect((await operator.post('auth/login',{data:{identity:'operador',password:operatorPassword}})).status()).toBe(200);
  execute(persist,"UPDATE sessions SET expires=0 WHERE user_id IN (SELECT id FROM users WHERE username='operador')");
  expect((await operator.get('auth/session')).status()).toBe(401);
  const observer = await request.newContext({baseURL:apiUrl+'/api/v1/',extraHTTPHeaders:defaultHeaders});
  expect((await observer.post('auth/login',{data:{identity:'administrador',password:changed}})).status()).toBe(200);
  const sessions = await (await owner.get('auth/sessions')).json();
  expect(sessions.length).toBeGreaterThan(1);
  expect((await owner.delete('auth/sessions/all')).status()).toBe(200);
  expect((await observer.get('auth/session')).status()).toBe(401);
  expect((await owner.post('auth/login',{data:{identity:'administrador',password:changed}})).status()).toBe(200);
  await operator.dispose();await observer.dispose();
});

test('catálogo requiere datos coherentes, registra borrador y publica fotos reales',async () => {
  const brand = (await (await owner.post('admin/catalog/lookups',{data:{name:'Marca de prueba'}})).json()).id;
  const model = (await (await owner.post('admin/catalog/lookups',{data:{name:'Modelo de prueba',brand}})).json()).id;
  const photo = await owner.post('admin/catalog/photos',{multipart:{photos:{name:'logo.webp',mimeType:'image/webp',buffer:logo}}});
  expect(photo.status()).toBe(201);
  const photoId = (await photo.json()).id;
  productId = randomUUID();
  const draft = await owner.put('admin/catalog/'+productId,{data:{revision:0,product:{name:'Equipo de prueba'}}});
  expect(draft.status()).toBe(200);
  expect((await publicApi.get('catalog/product/'+productId)).status()).toBe(404);
  expect((await publicApi.get('catalog/photo/'+photoId)).status()).toBe(404);
  expect((await owner.put('admin/catalog/'+productId,{data:{revision:1,product:{publish:true,name:'Equipo de prueba'}}})).status()).toBe(400);
  const product = {category:'celulares',brand,model,description:'Ejemplo para pruebas automatizadas.',warranty:'Condición de prueba.',
    specifications:'Ficha de prueba',publish:true,photoIds:[photoId],name:'Equipo de prueba',
    variants:[
      {sku:'TEST-01',capacity:'256 GB',color:'Titanio ártico',condition:'used',priceCents:100_000,stock:3,battery:92},
      {sku:'TEST-02',capacity:'128 GB',color:'Azul',condition:'new',priceCents:90_000,stock:1},
    ]};
  expect((await owner.put('admin/catalog/'+productId,{data:{revision:1,product:{...product,variants:[{...product.variants[0],battery:101}]}}})).status()).toBe(400);
  expect((await owner.put('admin/catalog/'+productId,{data:{revision:1,product:{...product,variants:[{...product.variants[0],priceCents:-1}]}}})).status()).toBe(400);
  expect((await owner.put('admin/catalog/'+productId,{data:{revision:1,product:{...product,variants:[{...product.variants[0],priceCents:0}]}}})).status()).toBe(400);
  expect((await owner.put('admin/catalog/'+productId,{data:{revision:1,product:{...product,variants:[product.variants[0],product.variants[0]]}}})).status()).toBe(400);
  const published = await owner.put('admin/catalog/'+productId,{data:{revision:1,product}});
  expect(published.status()).toBe(200);
  const saved = await published.json();
  firstVariant = saved.variants[0].id;secondVariant = saved.variants[1].id;
  const attached = await publicApi.get('catalog/photo/'+photoId);
  expect(attached.status()).toBe(200);
  expect(attached.headers()['content-type']).toBe('image/webp');
  const secondPhoto = await owner.post('admin/catalog/photos',{multipart:{photos:{name:'detalle.webp',mimeType:'image/webp',buffer:logo}}});
  expect(secondPhoto.status()).toBe(201);
  const secondPhotoId=(await secondPhoto.json()).id;
  const reorder = await owner.put('admin/catalog/'+productId,{data:{revision:2,product:{
    ...product,photoIds:[secondPhotoId,photoId],seoTitle:'Ficha SEO de prueba',variants:saved.variants,
  }}});
  expect(reorder.status()).toBe(200);
  const reordered=await (await publicApi.get('catalog/product/'+productId)).json();
  expect(reordered.photos).toEqual([secondPhotoId,photoId]);
  expect(reordered.seoTitle).toBe('Ficha SEO de prueba');
  expect((await owner.put('admin/catalog/'+randomUUID(),{data:{revision:0,product:{name:'SKU duplicado',variants:[product.variants[0]]}}})).status()).toBe(409);
  expect((await owner.put('admin/catalog/stock/'+firstVariant,{data:{stock:3,previous:3}})).status()).toBe(200);
  expect((await owner.put('admin/catalog/stock/'+firstVariant,{data:{stock:0,previous:0}})).status()).toBe(409);
});

test('formularios inválidos, adjunto privado, idempotencia, consentimiento y webhook firmado',async () => {
  const base = {kind:'repair',name:'Persona de prueba',phone,deviceBrand:'Marca',deviceModel:'Modelo',issue:'Pantalla',
    description:'La pantalla falla durante la prueba.',privacy:true,whatsapp:true};
  const send = (data:unknown,key=randomUUID()) => publicApi.post('requests',{data,headers:{'Idempotency-Key':key}});
  expect((await send({})).status()).toBe(400);
  expect((await send({...base,description:'x'.repeat(1201)})).status()).toBe(400);
  expect((await send({...base,phone:'incorrecto'})).status()).toBe(400);
  expect((await send({...base,privacy:false})).status()).toBe(400);
  const file = (buffer:Buffer,mimeType='image/webp') => ({name:'adjunto.webp',mimeType,buffer});
  const upload = (photos:ReturnType<typeof file>,key=randomUUID()) => publicApi.post('requests',{headers:{'Idempotency-Key':key},multipart:{data:JSON.stringify(base),photos}});
  expect((await upload(file(Buffer.alloc(3*1024*1024+1)))).status()).toBe(400);
  expect((await upload(file(logo,'text/plain'))).status()).toBe(400);
  expect((await upload(file(Buffer.from('Esto no es un archivo de imagen')))).status()).toBe(400);
  const key = randomUUID();
  const first = await upload(file(logo),key);
  expect(first.status()).toBe(201);
  const receipt = await first.json();
  repairId = receipt.id;
  expect(receipt.code).toMatch(/^ST-\d{4}-[A-F\d]{8}$/);
  const replay = await upload(file(logo),key);
  expect(replay.status()).toBe(200);
  expect((await replay.json()).id).toBe(repairId);
  expect((await upload(file(logo))).status()).toBe(409);
  const detail = await (await owner.get('admin/requests/'+repairId)).json();
  const attachment = detail.attachments[0].id;
  expect((await publicApi.get('catalog/photo/'+attachment)).status()).toBe(404);
  expect((await publicApi.get('admin/requests/attachment/'+attachment)).status()).toBe(401);
  expect((await owner.get('admin/requests/attachment/'+attachment)).headers()['content-disposition']).toContain('attachment');
  await expect.poll(async () => {
    const messages = await (await owner.get('admin/messaging')).json();
    return messages.filter((job:{reference:string;status:string}) => job.reference===receipt.code && job.status==='simulated').length;
  }).toBe(2);
  expect((await publicApi.post('requests/preferences',{data:{enabled:false,token:receipt.preferenceToken}})).status()).toBe(200);
  expect((await owner.patch('admin/requests/'+repairId,{data:{status:'ready'}})).status()).toBe(409);
  expect((await owner.patch('admin/requests/'+repairId,{data:{status:'diagnosis'}})).status()).toBe(200);
  expect((await (await owner.get('admin/requests/'+repairId)).json()).opted_in).toBe(0);
  const tracking = await publicApi.post('requests/tracking',{data:{token:receipt.preferenceToken}});
  expect(tracking.status()).toBe(200);
  const progress = await tracking.json();
  expect(progress.status).toBe('diagnosis');
  expect(Object.keys(progress).sort()).toEqual(['code','created','kind','status','updated']);
  const webhook = 'webhooks/whatsapp';
  const verification = await publicApi.get(webhook,{params:{'hub.mode':'subscribe','hub.verify_token':verifyToken,'hub.challenge':'prueba-zyro'}});
  expect(await verification.text()).toBe('prueba-zyro');
  expect((await publicApi.post(webhook,{data:{}})).status()).toBe(403);
  execute(persist,"UPDATE outbox SET status='accepted',provider_id='wamid.zyro_demo' WHERE key='new:"+repairId+"'");
  const signed = (status:string) => {
    const data = JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{
      metadata:{phone_number_id:expectedSenderId},statuses:[{id:'wamid.zyro_demo',status,timestamp:String(Math.floor(Date.now()/1000))}],
    }}]}]});
    const signature = createHmac('sha256',appSecret).update(data).digest('hex');
    return publicApi.post(webhook,{data,headers:{'Content-Type':'application/json','X-Hub-Signature-256':'sha256='+signature}});
  };
  expect((await signed('delivered')).status()).toBe(200);
  expect((await signed('sent')).status()).toBe(200);
  expect((await signed('delivered')).status()).toBe(200);
  const messages = await (await owner.get('admin/messaging')).json();
  expect(messages.find((item:{key:string}) => item.key==='new:'+repairId).status).toBe('delivered');
});

test('totales vigentes, cupón, contención de stock y cancelación',async () => {
  const now = Date.now();
  expect((await owner.put('admin/promotions/PRUEBA',{data:{percent:10,starts:now-10_000,ends:now+100_000,active:true}})).status()).toBe(200);
  const items = [{variantId:firstVariant,quantity:1,priceCents:100_000},{variantId:secondVariant,quantity:1,priceCents:90_000}];
  const quote = await publicApi.post('requests/cart',{data:{items,coupon:'PRUEBA'}});
  expect((await quote.json()).total).toBe(171_000);
  expect((await publicApi.post('requests/cart',{data:{items,coupon:'VENCIDO'}})).status()).toBe(400);
  expect((await publicApi.post('requests/cart',{data:{items:[{...items[0],quantity:21}],coupon:''}})).status()).toBe(400);
  const order = {kind:'order',name:'Persona de prueba',phone,description:'Pedido para verificar existencias.',privacy:true,items,coupon:'PRUEBA',expectedTotal:171_000};
  const send = (data:unknown) => publicApi.post('requests',{data,headers:{'Idempotency-Key':randomUUID()}});
  expect((await send({...order,items:[{...items[0],priceCents:1}]})).status()).toBe(409);
  expect((await send({...order,expectedTotal:1})).status()).toBe(409);
  const responses = await Promise.all([send(order),send({...order,description:'Otro pedido para probar última unidad.'})]);
  expect(responses.map(response => response.status()).sort()).toEqual([201,409]);
  const id = (await responses.find(response => response.status()===201)!.json()).id;
  const getProduct = async () => (await publicApi.get('catalog/product/'+productId)).json();
  expect((await getProduct()).variants.map((item:{stock:number}) => item.stock)).toEqual([2,0]);
  expect((await owner.patch('admin/requests/'+id,{data:{status:'cancelled'}})).status()).toBe(200);
  expect((await getProduct()).variants.map((item:{stock:number}) => item.stock)).toEqual([3,1]);
  expect((await owner.patch('admin/requests/'+id,{data:{status:'approved'}})).status()).toBe(409);
});

test('tienda móvil, mensajes de producto y carrito, y laboratorio con teclado y movimiento reducido',async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(storeUrl+'/?producto='+productId+'#catalogo');
  await page.getByRole('button',{name:'Modo oscuro'}).click();
  await expect(page.getByRole('button',{name:'Modo claro'})).toBeVisible();
  const product = page.locator('.detail-copy');
  await expect(product).toBeVisible();
  const whatsapp = new URL((await product.getByRole('link',{name:'Consultar por WhatsApp'}).getAttribute('href'))!);
  expect(whatsapp.pathname).toBe('/51906170574');
  expect(whatsapp.searchParams.get('text')).toContain('Titanio ártico');
  await product.getByRole('button',{name:'Agregar al carrito'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Seguir explorando'}).click();
  await product.getByRole('button',{name:'Azul',exact:true}).click();
  await product.getByRole('button',{name:'Agregar al carrito'}).click();
  await page.getByRole('dialog').getByRole('link',{name:'Ir al carrito'}).click();
  await page.getByRole('button',{name:'Verificar stock y total'}).click();
  const href = await page.getByRole('link',{name:'Enviar carrito por WhatsApp'}).getAttribute('href');
  expect(new URL(href!).searchParams.get('text')).toMatch(/TEST-01[\s\S]+TEST-02/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.goto(storeUrl+'/servicio-tecnico/#solicitud');
  const inquiry = page.locator('#solicitud');
  await inquiry.getByLabel('Tipo de solicitud').selectOption('quote');
  await inquiry.getByRole('button',{name:'Continuar'}).click();
  await inquiry.getByLabel('Cuéntanos qué necesitas').fill('Una cotización de prueba desde el formulario móvil.');
  await inquiry.getByRole('button',{name:'Continuar'}).click();
  await inquiry.getByRole('button',{name:'Continuar'}).click();
  await expect(inquiry.getByLabel('Nombre',{exact:true})).toBeFocused();
  await inquiry.getByLabel('Nombre',{exact:true}).fill('Persona de prueba');
  await inquiry.getByLabel('WhatsApp de contacto').fill(phone);
  await inquiry.getByRole('button',{name:'Continuar'}).click();
  await inquiry.getByLabel('Autorizo el uso de mis datos',{exact:false}).check();
  await inquiry.getByRole('button',{name:'Enviar solicitud'}).click();
  await expect(inquiry.getByText(/Solicitud registrada · SC-/)).toBeVisible();
  await page.goto(labUrl);
  await page.getByRole('button',{name:'Abrir categorías'}).click();
  await page.getByRole('button',{name:'Formularios',exact:true}).click();
  await page.getByLabel('Fotos opcionales').setInputFiles({name:'prueba.txt',mimeType:'text/plain',buffer:Buffer.from('prueba')});
  await expect(page.getByLabel('Fotos opcionales')).toHaveAccessibleDescription('Usa imágenes JPG, PNG o WebP.');
  await page.getByLabel('Fotos opcionales').setInputFiles({name:'prueba.webp',mimeType:'image/webp',buffer:logo});
  await expect(page.getByText('1 foto elegida',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Validar',exact:true}).click();
  await expect(page.getByLabel('Teléfono',{exact:true})).toBeFocused();
  await page.getByLabel('Teléfono',{exact:true}).fill(phone);
  await page.getByLabel('Simular pérdida de conexión').check();
  await page.getByRole('button',{name:'Validar',exact:true}).click();
  await expect(page.getByText('Sin conexión.',{exact:false})).toBeVisible();
  await page.getByLabel('Simular pérdida de conexión').uncheck();
  await page.getByRole('button',{name:'Reintentar'}).click();
  await expect(page.getByText('Datos válidos.')).toBeVisible();
  await page.getByRole('button',{name:'Abrir categorías'}).click();
  await page.getByRole('button',{name:'Navegación y modales',exact:true}).click();
  await page.getByRole('button',{name:'Confirmar limpieza'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Confirmar limpieza'})).toBeFocused();
  await page.getByRole('button',{name:'Abrir categorías'}).click();
  await page.getByRole('button',{name:'Animaciones',exact:true}).click();
  const scrollDemo=page.getByRole('region',{name:'Demostración de movimiento al desplazar'});
  await scrollDemo.focus();
  await page.keyboard.press('End');
  await expect.poll(()=>scrollDemo.evaluate(element=>element.scrollTop)).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Avanzar'}).click();
  await expect(page.getByRole('status')).toHaveText('En diagnóstico · 50% completado');
  await page.getByRole('button',{name:'Detalle',exact:true}).click();
  await expect(page.getByText('Detalle ampliado',{exact:true})).toBeVisible();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('button',{name:'Colección',exact:true}).click();
  await expect(page.getByText('Catálogo de ejemplo',{exact:true})).toBeVisible();
  await page.goto(adminUrl);
  await expect(page.getByRole('heading',{name:'Inicia sesión'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('paginación, filtros combinados y publicación de Theme Studio con permisos',async ({page})=>{
  const found=await (await publicApi.get('catalog/browse',{params:{q:'Equipo prueba',color:'Azul',condition:'new',size:1}})).json();
  expect(found.total).toBe(1);
  expect(found.items[0].id).toBe(productId);
  const missing=await (await publicApi.get('catalog/browse',{params:{color:'Azul',condition:'used',size:1}})).json();
  expect(missing.total).toBe(0);
  expect((await publicApi.get('admin/studio')).status()).toBe(401);
  const initial=await (await owner.get('admin/studio')).json();
  expect((await owner.put('admin/studio/draft',{data:{...initial.draft,light:'#ffffff'}})).status()).toBe(400);
  const draft={...initial.draft,announcement:'Tema de prueba publicado'};
  const saved=await owner.put('admin/studio/draft',{data:draft});
  expect(saved.status()).toBe(200);
  expect((await (await publicApi.get('storefront')).json()).studio.announcement).not.toBe(draft.announcement);
  const version=await owner.post('admin/studio/publish',{data:draft});
  expect(version.status()).toBe(200);
  expect((await (await publicApi.get('storefront')).json()).studio.announcement).toBe(draft.announcement);
  const restored=await owner.post('admin/studio/restore/'+(await version.json()).id);
  expect(restored.status()).toBe(200);
  await page.goto(storeUrl+'/catalogo/?q=Equipo');
  await expect(page.getByRole('heading',{name:'Catálogo',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Equipo de prueba',exact:true})).toBeVisible();
  await expect(page.getByText('Tema de prueba publicado',{exact:true})).toBeVisible();
});

test('Navidad y cupones V3 respetan ventanas, alcance, visibilidad y canjes concurrentes',async ({page})=>{
  const id=randomUUID(),offer=randomUUID(),bundle=randomUUID();
  const start=christmasWindow.start,end=christmasWindow.end;
  const clock=async(instant:number|null)=>expect((await owner.put('admin/marketing/demo-clock',{data:{instant}})).status()).toBe(200);
  const rule={...newOffer('coupon'),code:'CESTA25',title:'Cupón privado de prueba',status:'published',start,end,limit:1,perPhone:1,stack:false,
    include:{...newOffer('coupon').include,variants:[firstVariant]},minQty:2,value:2500,campaignId:id};
  const items=[{variantId:firstVariant,quantity:2,priceCents:100_000}];
  const cart=async(coupons=['CESTA25'],selection=items)=>{
    const response=await publicApi.post('requests/cart',{data:{items:selection,coupons}});
    expect(response.status()).toBe(200);
    return response.json();
  };
  const campaign=await owner.put('admin/marketing/campaigns/'+id,{data:{...defaultCampaign,name:'Navidad verificada',status:'published'}});
  expect(campaign.status()).toBe(200);
  expect((await owner.put('admin/marketing/offers/'+offer,{data:rule})).status()).toBe(200);
  expect((await publicApi.get('admin/marketing')).status()).toBe(401);
  expect((await publicApi.put('admin/marketing/demo-clock',{data:{instant:start}})).status()).toBe(401);
  try {
    await clock(start-1);
    expect((await cart()).rejected[0].reason).toBe('CAMPAIGN');
    await clock(start);
    const market=await (await publicApi.get('promotions')).json();
    expect(market.serverNow).toBe(start);
    expect(market.offers.some((item:{code:string})=>item.code===rule.code)).toBe(false);
    expect((await cart(undefined,[{...items[0],quantity:1}])).progress).toMatchObject({current:1,goal:2,unit:'quantity'});
    expect((await cart()).total).toBe(150_000);
    await clock(end-1000);
    expect((await cart()).discount).toBe(50_000);
    await page.goto(storeUrl+'/promociones/');
    await expect(page.getByRole('heading',{name:'Navidad verificada'})).toBeVisible();
    await clock(end);
    expect((await cart()).total).toBe(200_000);
    await page.reload();
    await expect(page.getByRole('heading',{name:'Las promociones navideñas han terminado.'})).toBeVisible();
    await expect(page.locator('.christmas-snow')).toHaveCount(0);
    expect((await owner.put('admin/marketing/campaigns/'+id,{data:{...defaultCampaign,revision:1,end:end+60_000,status:'published'}})).status()).toBe(200);
    expect((await owner.put('admin/marketing/offers/'+offer,{data:{...rule,revision:1,end:null,minQty:1}})).status()).toBe(200);
    expect((await owner.put('admin/marketing/offers/'+bundle,{data:{...newOffer('bundle'),title:'Combo verificado',status:'published',value:160_000,priority:90,
      components:[{variantId:firstVariant,quantity:1},{variantId:secondVariant,quantity:1}]}})).status()).toBe(200);
    const combo=await cart([],[{...items[0],quantity:1},{variantId:secondVariant,quantity:1,priceCents:90_000}]);
    expect(combo.total).toBe(160_000);
    expect(combo.benefits[0].kind).toBe('bundle');
    const data={kind:'order',name:'Persona de prueba',description:'Pedido con cupón de último canje.',privacy:true,coupons:[rule.code],
      items:[{...items[0],quantity:1}],expectedTotal:75_000};
    const order=(value:unknown)=>publicApi.post('requests',{data:value,headers:{'Idempotency-Key':randomUUID()}});
    const results=await Promise.all([order({...data,phone:'+12025550123'}),order({...data,phone:'+12025550124',description:'Otro pedido para el último canje.'})]);
    expect(results.map(result=>result.status()).sort()).toEqual([201,409]);
    expect((await cart()).rejected[0].reason).toBe('EXHAUSTED');
    const winner=await results.find(result=>result.status()===201)!.json();
    expect((await owner.patch('admin/requests/'+winner.id,{data:{status:'cancelled'}})).status()).toBe(200);
    expect((await cart()).benefits[0].code).toBe(rule.code);
    expect((await owner.put('admin/marketing/reservations',{data:{minutes:1}})).status()).toBe(200);
    const held=await order({...data,phone:'+12025550125',description:'Pedido retenido hasta el vencimiento.'});
    expect(held.status()).toBe(201);
    const heldId=(await held.json()).id;
    const stored=await (await owner.get('admin/requests/'+heldId)).json();
    expect(stored.benefits[0].code).toBe(rule.code);
    await clock(Date.now()+65_000);
    const expired=await (await owner.post('admin/marketing/reservations/release')).json();
    expect(expired.released).toBe(1);
    expect((await (await owner.get('admin/requests/'+heldId)).json()).status).toBe('cancelled');
    const marketStats=await (await owner.get('admin/marketing')).json();
    expect(marketStats.usage[offer]).toMatchObject({count:0,released:2,expired:1});
    const revisions=await (await owner.get('admin/marketing/history/'+offer)).json();
    expect(revisions.map((row:{revision:number})=>row.revision)).toEqual([2,1]);
  } finally {
    await clock(null);
  }
});

test('compra directa mantiene las variantes ya guardadas en el carrito',async ({page})=>{
  await page.goto(storeUrl+'/producto/?id='+productId);
  const detail=page.locator('.detail-actions');
  await detail.getByRole('button',{name:'Agregar al carrito'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Seguir explorando'}).click();
  await page.getByRole('button',{name:'Azul',exact:true}).click();
  await detail.getByRole('button',{name:'Comprar ahora'}).click();
  await expect(page).toHaveURL(/\/comprar\//);
  await expect(page.locator('.checkout-items')).toContainText('Azul');
  await page.getByRole('button',{name:'Verificar stock y total'}).click();
  await expect(page.getByRole('button',{name:'Registrar pedido'})).toBeEnabled();
  await page.goto(storeUrl+'/carrito/');
  await expect(page.locator('.checkout-items')).toContainText('Titanio');
  await expect(page.locator('.checkout-items')).not.toContainText('Azul');
});

test('segundo factor configurado, bloqueo temporal y códigos de un solo uso',async () => {
  const setup = await owner.post('auth/totp/start',{data:{current:changed}});
  expect(setup.status()).toBe(200);
  const secret = (await setup.json()).secret;
  const engine = new TOTP({secret:Secret.fromBase32(secret)});
  const now = Date.now();
  const otp = engine.generate({timestamp:now});
  expect((await owner.post('auth/totp/confirm',{data:{current:changed,otp}})).status()).toBe(200);
  const login = (otp?:string) => publicApi.post('auth/login',{data:{identity:'administrador',password:changed,otp}});
  expect((await (await login()).json()).error).toBe('OTP_REQUIRED');
  expect((await (await login(otp)).json()).error).toBe('INVALID_CREDENTIALS');
  execute(persist,"DELETE FROM rate_limits WHERE key LIKE 'login-%'");
  expect((await login(engine.generate({timestamp:now+30_000}))).status()).toBe(200);
  let latest = 0;
  for (let count=0;count<9;count++) latest = (await publicApi.post('auth/login',{data:{identity:'bloqueo-prueba',password:'incorrecta'}})).status();
  expect(latest).toBe(429);
});
