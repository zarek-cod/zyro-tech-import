import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { demoFolder } from './demo.mjs';

const root='docs/visual-review/v3';
const store='http://127.0.0.1:4321', admin='http://127.0.0.1:5173',lab='http://127.0.0.1:4322';
const headers={'X-Zyro-Request':'1'};
const local=await (await fetch(store+'/api/v1/storefront')).json();
assert.equal(local.demo,true,'Inicia npm run dev:demo.');
const original=await (await fetch(store+'/api/v1/promotions')).json();
assert.ok(original.campaign,'Falta la campaña navideña DEMO.');
const browser=await chromium.launch();
const context=await browser.newContext({locale:'es-PE',viewport:{width:1440,height:900},deviceScaleFactor:1});
const adminPage=await context.newPage(), page=await context.newPage();
let authenticated=false;
async function clock(instant) {
  const response=await adminPage.request.put(admin+'/api/v1/admin/marketing/demo-clock',{headers,data:{instant}});
  assert.equal(response.status(),200);
}
async function go(current,url,ready) {
  const response=await current.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  await current.locator(ready).first().waitFor({state:'visible',timeout:15_000});
  await current.evaluate(()=>document.fonts.ready.then(()=>true));
}
async function capture(current,group,name,options={}) {
  const dir=join(root,group);mkdirSync(dir,{recursive:true});
  const path=join(dir,name+'.jpg');
  await current.evaluate(async()=>{
    const images=Array.from(document.images).filter(image=>image.getClientRects().length);
    for(const image of images)image.loading='eager';
    await Promise.race([Promise.allSettled(images.map(image=>image.decode())),new Promise(resolve=>setTimeout(resolve,2000))]);
  });
  const style={path,quality:89,type:'jpeg',animations:options.snow?'allow':'disabled'};
  if(options.element)await current.locator(options.element).first().screenshot(style);
  else await current.screenshot({...style,fullPage:options.full??false});
}
async function fit(current) {
  const dimensions=await current.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.ok(dimensions[1]<=dimensions[0]+1,'Desborde horizontal en '+current.url()+' · '+dimensions.join('/'));
}
try {
  const file=join(demoFolder,'ACCESO-REVISION-VISUAL.txt');
  const pass=readFileSync(file,'utf8').match(/(?:Contraseña temporal|Contraseña de revisión): ([^\r\n]+)/u)?.[1];
  assert.ok(pass,'Ejecuta npm run review:prepare con los servicios detenidos.');
  const session=await adminPage.request.post(admin+'/api/v1/auth/login',{headers,data:{identity:'revision-visual',password:pass}});
  assert.equal(session.status(),200);
  if((await session.json()).mustChange) {
    const replacement=randomBytes(29).toString('base64url');
    const changed=await adminPage.request.post(admin+'/api/v1/auth/password',{headers,data:{current:pass,password:replacement,confirmation:replacement}});
    assert.equal(changed.status(),200);
    writeFileSync(file,'ZYRO TECH IMPORT — revisión visual DEMO\r\nUsuario: revision-visual\r\nContraseña de revisión: '+replacement+'\r\n','utf8');
  }
  authenticated=true;
  await clock(original.campaign.start+16*3600_000);
  await go(page,store+'/', '.product-card');await fit(page);await capture(page,'tienda','inicio');
  await go(page,store+'/catalogo/','.catalog-grid .product-card');await capture(page,'tienda','catalogo');
  await capture(page,'tienda','tarjeta-de-producto',{element:'.catalog-grid .product-card'});
  const featuredId=(await (await fetch(store+'/api/v1/catalog/browse?size=1&q=iPhone%2016')).json()).items[0].id;
  const cableId=(await (await fetch(store+'/api/v1/catalog/browse?size=1&q=Adaptador')).json()).items[0].id;
  await go(page,store+'/producto/?id='+featuredId,'.detail-main-image');await capture(page,'tienda','ficha-de-producto');
  await go(page,store+'/promociones/','.christmas-scene');await fit(page);
  await page.waitForFunction(()=>document.querySelector('.christmas-snow')?.getContext('2d').getImageData(0,0,400,250).data.some(channel=>channel>0));
  await capture(page,'tienda','navidad-y-contador',{snow:true});
  await capture(page,'tienda','ofertas-relampago',{element:'.festival-flash'});
  await capture(page,'tienda','combos',{element:'.festival-bundles'});
  await capture(page,'tienda','cupones-publicos',{element:'.festival-coupons'});
  await page.getByRole('button',{name:'Comprar combo',exact:true}).first().click();
  await page.waitForURL('**/comprar/');
  await page.getByRole('button',{name:'Verificar stock y total'}).click();
  await page.locator('.checkout-confirm').waitFor();await capture(page,'tienda','compra-directa',{full:true});
  await go(page,store+'/producto/?id='+cableId,'.detail-actions');
  await page.locator('.detail-actions').getByRole('button',{name:'Agregar al carrito'}).click();
  await capture(page,'tienda','carrito-lateral');
  await page.getByRole('dialog',{name:'Tu carrito'}).getByRole('link',{name:'Ir al carrito'}).click();
  async function apply(code) {
    await page.getByLabel('Cupón',{exact:true}).fill(code);
    await page.getByRole('button',{name:'Aplicar',exact:true}).click();
  }
  await apply('VENCIDO26');await page.getByText(/VENCIDO26 · El beneficio ha vencido/).waitFor();await capture(page,'tienda','cupon-rechazado');
  await page.getByRole('button',{name:'Eliminar cupón VENCIDO26'}).click();
  await apply('CINCO20');await page.locator('.checkout-progress').waitFor();await capture(page,'tienda','progreso-del-beneficio');
  await capture(page,'tienda','progreso-detalle',{element:'.checkout-summary'});
  for(let i=0;i<4;i++)await page.getByRole('button',{name:'Añadir una unidad'}).click();
  await page.getByText('Cupón aplicado.',{exact:false}).waitFor();await capture(page,'tienda','cupon-aplicado');
  await clock(original.campaign.end);
  await go(page,store+'/promociones/','.festival-ended');assert.equal(await page.locator('.christmas-snow').count(),0);
  await capture(page,'tienda','campana-finalizada');
  await clock(original.campaign.start+16*3600_000);
  await go(adminPage,admin+'/','.dashboard-kpis');await capture(adminPage,'admin','business-studio',{full:true});
  await go(adminPage,admin+'/campanas','.marketing-summary');await capture(adminPage,'admin','campaign-studio');
  await adminPage.getByRole('button',{name:'Editar',exact:false}).first().click();
  await adminPage.getByRole('button',{name:'Siguiente',exact:true}).click();await adminPage.getByRole('button',{name:'Siguiente',exact:true}).click();
  await adminPage.getByLabel('Animar',{exact:true}).check();
  const intensity=adminPage.getByRole('slider',{name:'Cantidad e intensidad'});
  await intensity.press('Home');for(let index=0;index<25;index++)await intensity.press('ArrowRight');
  assert.equal(await intensity.inputValue(),'25');await adminPage.waitForTimeout(300);
  await capture(adminPage,'admin','particulas-bajas',{snow:true,full:true});
  await intensity.press('End');for(let index=0;index<8;index++)await intensity.press('ArrowLeft');
  assert.equal(await intensity.inputValue(),'92');await adminPage.waitForTimeout(300);
  await adminPage.getByRole('button',{name:'Modo oscuro'}).click();
  await capture(adminPage,'admin','particulas-altas',{snow:true,full:true});
  await go(adminPage,admin+'/cupones','.admin-table');await capture(adminPage,'admin','coupon-studio');
  await adminPage.getByRole('row').filter({hasText:'Programación DEMO'}).getByRole('button',{name:'Editar'}).click();
  await adminPage.getByRole('button',{name:'Calendario',exact:true}).click();await capture(adminPage,'admin','programacion-de-cupon');
  await go(adminPage,admin+'/calendario','.marketing-calendar');await capture(adminPage,'admin','calendario-comercial',{full:true});
  await go(adminPage,admin+'/theme-studio','.studio-canvas');await capture(adminPage,'admin','theme-studio');
  await go(adminPage,admin+'/productos?editar='+featuredId,'#product-editor');await capture(adminPage,'admin','editor-de-productos',{element:'#product-editor'});
  await go(page,lab+'/','.lab-example');
  await page.getByRole('button',{name:'Campañas y cupones',exact:true}).click();
  await page.locator('.christmas-scene').waitFor();
  await page.getByRole('button',{name:'Probar durante 15 segundos'}).click();
  await capture(page,'lab','campanas-y-cupones',{snow:true,full:true});
  for(const [name,settings] of [['tablet',{viewport:{width:820,height:1180}}],['iphone',devices['iPhone 14']],['android',devices['Pixel 7']],['320px',{viewport:{width:320,height:700}}]]) {
    const mobile=await browser.newContext({...settings,locale:'es-PE',deviceScaleFactor:1});
    const screen=await mobile.newPage();
    await go(screen,store+'/promociones/','.christmas-scene');await fit(screen);
    if(name==='iphone')await screen.getByRole('button',{name:'Modo oscuro'}).click();
    await capture(screen,'responsive','navidad-'+name,{snow:true});
    await go(screen,store+'/catalogo/','.catalog-grid .product-card');await fit(screen);
    await mobile.close();
  }
  console.log('Evidencias V3 guardadas en '+root);
} finally {
  if(authenticated)await clock(original.fixed?original.serverNow:null);
  await browser.close();
}
