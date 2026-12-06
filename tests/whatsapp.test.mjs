import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier,context,next) {
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts') && !specifier.endsWith('.ts')) {
      const url = new URL(specifier+'.ts',context.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href,context);
    }
    return next(specifier,context);
  },
});
const { clickToChat, commercialMessage, cartMessage, initialWhatsApp, normalizePhone, requestSchema, topics } = await import('@zyro/domain');
const { cloudProvider } = await import('../apps/api/src/modules/messaging/providers/whatsapp-cloud.ts');
const product = {
  name:'Equipo de prueba',capacity:'256 GB',color:'Titanio ártico',condition:'used',priceCents:123456,sku:'TEST-01',
  url:'https://store.example/?producto=01#catalogo',
};

test('Click to Chat conserva el número autorizado, caracteres y saltos de línea',() => {
  assert.equal(normalizePhone('906 170 574'),initialWhatsApp);
  assert.equal(normalizePhone('+51 906-170-574'),initialWhatsApp);
  assert.equal(normalizePhone('+1 202 555 0100'),'+12025550100');
  assert.equal(clickToChat('abc','Hola'),null);
  const message = commercialMessage('availability',product) + '\n¿Disponible? 📱';
  const url = new URL(clickToChat(initialWhatsApp,message));
  assert.equal(url.origin,'https://wa.me');
  assert.equal(url.pathname,'/51906170574');
  assert.equal(url.searchParams.get('text'),message);
  assert.match(message,/256 GB[\s\S]+Titanio ártico[\s\S]+Seminuevo[\s\S]+1,234\.56[\s\S]+TEST-01/);
  assert.equal(new Set(Object.keys(topics).map(topic => commercialMessage(topic))).size,Object.keys(topics).length);
});
test('El carrito incluye varios SKU, cantidad, enlace y código',() => {
  const message = cartMessage([{product,quantity:2},{product:{...product,sku:'TEST-02',name:'Accesorio de prueba'},quantity:1}],370368,'PE-PRUEBA');
  assert.match(message,/PE-PRUEBA[\s\S]+2 × Producto[\s\S]+TEST-01[\s\S]+TEST-02[\s\S]+3,703\.68/);
});
test('Reparaciones requieren marca, modelo, tipo y consentimiento',() => {
  const input = {kind:'repair',name:'Persona de prueba',phone:initialWhatsApp,description:'Una descripción de prueba.'};
  assert.equal(requestSchema.safeParse(input).success,false);
  assert.equal(requestSchema.safeParse({...input,privacy:true,deviceBrand:'Prueba',deviceModel:'Prueba',issue:'Pantalla'}).success,true);
});
test('Cloud distingue aceptación, límite, red y error definitivo sin realizar envíos',async () => {
  const sender = {WA_GRAPH_VERSION:'v90.0',WA_PHONE_NUMBER_ID:'123456',WA_TOKEN:'fixture-only'};
  const outbound = {key:'event-1',recipient:initialWhatsApp,template:'aviso',language:'es',parameters:['Prueba']};
  const accepted = await cloudProvider(sender,async (url,init) => {
    assert.equal(url,'https://graph.facebook.com/v90.0/123456/messages');
    assert.equal(JSON.parse(init.body).to,'51906170574');
    assert.equal(JSON.parse(init.body).biz_opaque_callback_data,'event-1');
    return Response.json({messages:[{id:'wamid.fixture'}]});
  }).send(outbound);
  assert.deepEqual(accepted,{status:'accepted',providerId:'wamid.fixture'});
  assert.equal((await cloudProvider(sender,async () => new Response(null,{status:429})).send(outbound)).status,'retry');
  assert.equal((await cloudProvider(sender,async () => new Response(null,{status:400})).send(outbound)).status,'failed');
  assert.equal((await cloudProvider(sender,async () => new Response(null,{status:503})).send(outbound)).status,'uncertain');
  assert.equal((await cloudProvider(sender,async () => {throw new Error('offline');}).send(outbound)).status,'uncertain');
});
