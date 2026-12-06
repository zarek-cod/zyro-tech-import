import { test, expect, type Page } from '@playwright/test';

const store='http://127.0.0.1:4321';
const admin='http://127.0.0.1:5173';
const lab='http://127.0.0.1:4322';
async function view(page:Page,url:string,selector:string) {
  await page.goto(url);
  await expect(page.locator(selector).first()).toBeVisible();
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.allSettled(Array.from(document.images).filter(image=>image.getBoundingClientRect().top<innerHeight&&image.getClientRects().length)
      .map(image=>image.decode()));
  });
}
test('portada y catálogo DEMO conservan la jerarquía comercial',async ({page,request})=>{
  const content=await (await request.get(store+'/api/v1/storefront')).json();
  expect(content.demo,'Inicia npm run dev:demo').toBe(true);
  await view(page,store,'#catalog-title, .product-card');
  await expect(page).toHaveScreenshot('inicio-escritorio.png');
  await view(page,store+'/catalogo/','.catalog-grid .product-card');
  await expect(page).toHaveScreenshot('catalogo-escritorio.png');
});
test('pantalla de acceso ocupa todo el ancho y el laboratorio conserva la navegación',async ({page})=>{
  await page.setViewportSize({width:1920,height:1080});
  await view(page,admin,'#login-title');
  await expect(page.getByText('Servidor disponible',{exact:true})).toBeVisible();
  await expect(page).toHaveScreenshot('login-escritorio.png');
  await page.setViewportSize({width:390,height:844});
  await view(page,lab,'.lab-example');
  await expect(page).toHaveScreenshot('lab-movil.png');
});
test('Navidad tiene su propia composición comercial sin desborde en móvil',async ({page,request})=>{
  const response=await request.get(store+'/api/v1/promotions');
  const snapshot=await response.json();
  expect(snapshot.campaign).toBeTruthy();
  await page.route('**/api/v1/promotions',route=>route.fulfill({json:{...snapshot,serverNow:snapshot.campaign.start+86_400_000,fixed:true}}));
  await page.setViewportSize({width:390,height:844});
  await view(page,store+'/promociones/','.christmas-scene');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page).toHaveScreenshot('navidad-movil.png');
});
