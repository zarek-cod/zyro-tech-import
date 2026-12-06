import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { bootstrap, local } from './local.mjs';
import { demoCredentials, demoFolder, demoState } from './demo.mjs';

const file=join(demoFolder,'ACCESO-REVISION-VISUAL.txt');
const store='http://127.0.0.1:4321', admin='http://127.0.0.1:5173', lab='http://127.0.0.1:4322';
const evidence='docs/visual-review/v2', user='revision-visual', headers={'X-Zyro-Request':'1'};
if(process.argv.includes('--prepare')) {
  assert.ok(!existsSync(join(local,'services.lock')),'Detén el entorno antes de preparar la revisión.');
  assert.ok(existsSync(demoState),'Ejecuta primero npm run db:seed:demo.');
  bootstrap({persist:demoState,file,username:user});
  process.exit(0);
}
const content=await (await fetch(store+'/api/v1/storefront')).json();
assert.equal(content.demo,true,'Inicia npm run dev:demo antes de capturar.');
const catalog=await (await fetch(store+'/api/v1/catalog/browse?size=3')).json();
assert.ok(catalog.total>=30);
const usedPage=await (await fetch(store+'/api/v1/catalog/browse?size=1&condition=used')).json();
const urlFor=item=>'/producto/?id='+item.id;
const product=urlFor(catalog.items[0]), used=urlFor(usedPage.items[0]);
const browser=await chromium.launch();
const visual={locale:'es-PE',reducedMotion:'reduce',viewport:{width:1440,height:900},deviceScaleFactor:1};
const desktop=await browser.newContext(visual);
const page=await desktop.newPage();
for(const directory of ['tienda','admin','lab','responsive'])mkdirSync(join(evidence,directory),{recursive:true});
async function go(page,url,ready) {
  const response=await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(response?.status(),200);
  await page.locator(ready).first().waitFor({state:'visible',timeout:12_000});
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
}
async function capture(page,directory,name,{full=true,element}={}) {
  const options={path:join(evidence,directory,name+'.jpg'),type:'jpeg',quality:88,animations:'disabled'};
  if(element){await page.locator(element).screenshot(options);return;}
  if(full)await page.evaluate(async()=>{
    const images=Array.from(document.images).filter(image=>image.getClientRects().length>0);
    images.forEach(image=>{image.loading='eager';});
    await Promise.race([Promise.allSettled(images.map(image=>image.decode())),new Promise(resolve=>setTimeout(resolve,2500))]);
  });
  await page.screenshot({...options,fullPage:full});
}
async function noOverflow(page,selector) {
  const result=await page.evaluate(selector=>({
    width:innerWidth,scroll:document.documentElement.scrollWidth,
    edge:document.querySelector(selector)?.getBoundingClientRect().right??0,
  }),selector);
  assert.ok(result.scroll<=result.width+1,selector+' produjo desborde '+JSON.stringify(result));
  assert.ok(Math.abs(result.width-result.edge)<=2,selector+' no ocupa el ancho '+JSON.stringify(result));
}
try {
  await go(page,store+'/', '.product-card');
  await capture(page,'tienda','inicio-claro');
  await capture(page,'tienda','hero-claro',{element:'.shop-hero'});
  await page.getByRole('button',{name:'Modo oscuro'}).click();
  await capture(page,'tienda','inicio-oscuro');
  await page.getByRole('button',{name:'Modo claro'}).click();
  await go(page,store+'/catalogo/','.catalog-grid .product-card');
  await capture(page,'tienda','catalogo-y-filtros');
  const first=await page.locator('.product-card h3').first().innerText();
  await page.getByRole('button',{name:'Página siguiente',exact:true}).click();
  await page.waitForFunction(first=>document.querySelector('.product-card h3')?.textContent!==first,first);
  await go(page,store+product,'.detail-main-image img');
  await capture(page,'tienda','ficha-de-producto');
  await go(page,store+used,'.detail-main-image img');
  await capture(page,'tienda','ficha-seminuevo');
  await page.locator('.detail-actions').getByRole('button',{name:'Agregar al carrito'}).click();
  await page.getByRole('dialog',{name:'Tu carrito'}).waitFor();
  await capture(page,'tienda','carrito-lateral',{full:false});
  await page.getByRole('link',{name:'Ir al carrito',exact:true}).click();
  await page.getByRole('button',{name:'Verificar stock y total'}).click();
  await page.locator('.checkout-confirm').waitFor();
  await capture(page,'tienda','carrito-resumen');
  await go(page,store+'/servicio-tecnico/','.repair-form');
  await capture(page,'tienda','servicio-tecnico');
  await go(page,store+'/seguimiento/#demo','.tracking-timeline');
  await capture(page,'tienda','seguimiento-demo');
  await go(page,store+'/', '.campaign-banner.holiday');
  await capture(page,'tienda','campana-navidad',{element:'.campaign-banner.holiday'});
  await go(page,lab+'/','.lab-example');
  await capture(page,'lab','galeria-clara');
  await page.getByRole('button',{name:'Formularios',exact:true}).click();
  await page.getByRole('button',{name:'Modo oscuro'}).click();
  await capture(page,'lab','formularios-oscuro');
  await page.getByRole('button',{name:'Animaciones',exact:true}).click();
  await page.getByRole('button',{name:'Detalle',exact:true}).click();
  await page.getByRole('button',{name:'Avanzar',exact:true}).click();
  await capture(page,'lab','animaciones-oscuro');
  await go(page,admin+'/','#login-title');
  await capture(page,'admin','login-claro');
  const onboarding=await browser.newContext(visual);
  const onboardingPage=await onboarding.newPage();
  try {
    const original=readFileSync(demoCredentials,'utf8').match(/Contraseña temporal: ([^\r\n]+)/u)?.[1];
    if(original) {
      const session=await onboardingPage.request.post(admin+'/api/v1/auth/login',{headers,data:{identity:'administrador',password:original}});
      if(session.ok()&&(await session.json()).mustChange) {
        await go(onboardingPage,admin+'/','.security-first');
        await capture(onboardingPage,'admin','configuracion-inicial');
        await onboardingPage.request.post(admin+'/api/v1/auth/logout',{headers});
      }
    }
  } finally {await onboarding.close();}
  const record=readFileSync(file,'utf8');
  const credential=record.match(/(?:Contraseña temporal|Contraseña de revisión): ([^\r\n]+)/u)?.[1];
  assert.ok(credential,'No existe credencial local de revisión.');
  const login=await page.request.post(admin+'/api/v1/auth/login',{headers,data:{identity:user,password:credential}});
  assert.equal(login.status(),200);
  if((await login.json()).mustChange) {
    await go(page,admin+'/','.security-first');
    await capture(page,'admin','configuracion-inicial');
    const next=randomBytes(29).toString('base64url');
    const response=await page.request.post(admin+'/api/v1/auth/password',{headers,data:{current:credential,password:next,confirmation:next}});
    assert.equal(response.status(),200);
    writeFileSync(file,['ZYRO TECH IMPORT — revisión visual DEMO','Usuario: '+user,'Contraseña de revisión: '+next,''].join('\r\n'),'utf8');
  }
  await go(page,admin+'/','.dashboard-kpis');
  await capture(page,'admin','dashboard');
  await go(page,admin+'/productos','.admin-table tbody tr');
  await page.getByRole('button',{name:'Editar',exact:false}).first().click();
  await page.locator('#product-editor').waitFor();
  await page.evaluate(()=>window.scrollTo(0,0));
  await capture(page,'admin','gestion-de-productos');
  await capture(page,'admin','editor-de-productos',{element:'#product-editor'});
  await go(page,admin+'/theme-studio','.studio-canvas');
  await capture(page,'admin','theme-studio');
  await page.getByRole('button',{name:'Modo oscuro'}).click();
  await capture(page,'admin','theme-studio-oscuro');
  await page.request.post(admin+'/api/v1/auth/logout',{headers});
  const matrices=[
    {name:'2560x1440',viewport:{width:2560,height:1440}},{name:'1920x1080',viewport:{width:1920,height:1080}},
    {name:'1440x900',viewport:{width:1440,height:900}},{name:'1366x768',viewport:{width:1366,height:768}},
    {name:'1280x720',viewport:{width:1280,height:720}},{name:'tablet',viewport:{width:820,height:1180}},
    {name:'iphone',...devices['iPhone 14'],deviceScaleFactor:1},{name:'android',...devices['Pixel 7'],deviceScaleFactor:1},
    {name:'320px',viewport:{width:320,height:700}},
  ];
  for(const {name,...options} of matrices) {
    const context=await browser.newContext({...visual,...options});
    const current=await context.newPage();
    await go(current,store+'/', '.product-card');
    await noOverflow(current,'.shop-header');
    if(['2560x1440','1920x1080','tablet','iphone','android'].includes(name))await capture(current,'responsive','tienda-'+name,{full:false});
    await go(current,store+product,'.detail-main-image img');
    await noOverflow(current,'.shop-header');
    await go(current,admin+'/', '#login-title');
    await noOverflow(current,'.access-layout');
    if(['2560x1440','1920x1080','iphone','android'].includes(name))await capture(current,'responsive','login-'+name,{full:false});
    await go(current,lab+'/', '.lab-example');
    await noOverflow(current,'.lab-shell');
    console.log(name+' · portada, ficha, acceso y laboratorio sin desborde');
    await context.close();
  }
} finally {
  await desktop.close();
  await browser.close();
}
console.log('Capturas guardadas en '+evidence);
