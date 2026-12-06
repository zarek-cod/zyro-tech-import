import { lazy, Suspense, useEffect, useState } from 'react';
import { phase, type Campaign, type Offer } from '@zyro/campaigns';
import { limaInstant, useServerClock } from '@zyro/campaigns/clock';
import { themeRegistry } from '@zyro/campaigns/themes';
import { pen, productPhoto, type CommerceProduct } from '@zyro/domain';
import { ArrowRight, Gift, LoadingTiles, Package, ShoppingBag, Snowflake, Tags, Zap, api, messageOf } from '@zyro/ui';
import { ProductCard, BrowseScreen } from '../catalog/ProductsV2';
import { Breadcrumbs } from '../catalog/CommerceShell';
import { useShop } from '../catalog/shop';

const ChristmasScene=lazy(themeRegistry.christmas);
type EventOffer={id:string;title:string;kind:Offer['kind'];code:string;method:Offer['method'];value:number;minQty:number;minSpend:number;
  ends:number|null;remaining:number|null;limitUnits:number|null;campaignId:string|null;components:Offer['components'];bundlePrice:number|null;
  targets:{productId:string;variantId:string;saving:number}[]};
type Events={serverNow:number;fixed:boolean;campaign:Campaign|null;offers:EventOffer[];products:CommerceProduct[]};
const filters=[['all','Todos'],['new','Celulares nuevos'],['used','Seminuevos'],['accessory','Accesorios']] as const;
function FlashTimer({end,now}:{end:number;now:number}) {
  const left=Math.max(0,Math.ceil((end-now)/1000));
  const days=Math.floor(left/86_400);
  const time=[Math.floor(left/3600)%24,Math.floor(left/60)%60,left%60].map(value=>String(value).padStart(2,'0')).join(':');
  return <span className="flash-timer" role="timer" aria-label="Tiempo restante de la oferta">{days?days+' d · ':''}{time}</span>;
}

function Bundle({rule,products}:{rule:EventOffer;products:CommerceProduct[]}) {
  const shop=useShop();
  const lines=rule.components.flatMap(component=>{
    const product=products.find(item=>item.variants.some(variant=>variant.id===component.variantId));
    const variant=product?.variants.find(item=>item.id===component.variantId);
    return product&&variant?[{product,variant,quantity:component.quantity}]:[];
  });
  const available=lines.length===rule.components.length&&lines.every(line=>line.variant.stock>=line.quantity);
  return <article className="festival-bundle">
    <div className="festival-bundle-art">{lines.map(item=>item.product.photos[0]?<img width="180" height="180" key={item.variant.id} src={productPhoto(item.product.photos[0])} alt="" loading="lazy"/>:<Package key={item.variant.id}/>)}</div>
    <div><p><Gift size={20}/> Combo</p><h3>{rule.title}</h3><ul>{lines.map(item=><li key={item.variant.id}>{item.quantity} × {item.product.name}</li>)}</ul>
      {rule.bundlePrice!==null&&available&&<strong>{pen(rule.bundlePrice)}</strong>}
      <button className="shop-action primary" disabled={!available} onClick={()=>shop.buyNow(lines)}>{available?'Comprar combo':'Combo agotado'} <ShoppingBag size={17}/></button>
    </div>
  </article>;
}
export function PromotionScreen() {
  const shop=useShop();
  const [data,setData]=useState<Events>();
  const [error,setError]=useState('');
  const [filter,setFilter]=useState<typeof filters[number][0]>('all');
  const [copy,setCopy]=useState('');
  const now=useServerClock(data?.serverNow,data?.fixed);
  useEffect(()=>{
    let controller:AbortController|undefined;
    const load=()=>{
      if(document.hidden)return;
      controller?.abort();const request=new AbortController();controller=request;
      api<Events>('/promotions',{signal:request.signal}).then(value=>{setData(value);setError('');})
        .catch(reason=>{if(!request.signal.aborted)setError(messageOf(reason));});
    };
    load();const timer=setInterval(load,20_000);
    document.addEventListener('visibilitychange',load);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',load);controller?.abort();};
  },[]);
  const campaign=data?.campaign;
  const state=campaign?phase(campaign.status,campaign.start,campaign.end,now||data?.serverNow||0):null;
  const active=campaign&&state==='active';
  const offers=data?.offers.filter(rule=>(!rule.campaignId||rule.campaignId===campaign?.id&&active||rule.campaignId!==campaign?.id)&&
    (rule.ends===null||rule.ends>now))??[];
  const christmas=active?offers.filter(rule=>rule.campaignId===campaign.id):[];
  const generic=offers.filter(rule=>rule.campaignId!==campaign?.id);
  const shown=active?christmas:generic;
  const bundles=shown.filter(rule=>rule.kind==='bundle');
  const coupon=shown.filter(rule=>rule.kind==='coupon');
  const flash=shown.filter(rule=>rule.kind==='flash');
  const productOffers=shown.filter(rule=>rule.kind==='discount'||rule.kind==='flash');
  const products=(data?.products??[]).filter(product=>{
    if(!productOffers.some(rule=>rule.targets.some(item=>item.productId===product.id)))return false;
    if(filter==='accessory')return !['celulares','tablets'].includes(product.category??'');
    if(filter==='new')return product.category==='celulares'&&product.variants.some(variant=>variant.condition==='new');
    if(filter==='used')return product.variants.some(variant=>variant.condition==='used');
    return true;
  });
  return <div className="festival-page">
    {!data&&!error&&<div className="shop-frame shop-inner"><LoadingTiles count={3}/></div>}
    {error&&<div className="shop-frame shop-inner"><p className="shop-error" role="alert">{error}</p></div>}
    {active&&<Suspense fallback={<div className="shop-frame shop-inner"><LoadingTiles count={2}/></div>}><ChristmasScene campaign={campaign} now={now||data!.serverNow}>
      <a className="shop-action ice" href="#ofertas-navidad">Explorar ofertas <ArrowRight size={20}/></a>
      </ChristmasScene></Suspense>}
    {campaign&&state==='expired'&&<section className="festival-ended">
      <Snowflake size={34}/><h1>Las promociones navideñas han terminado.</h1>
      <p>Gracias por celebrar esta Navidad con ZYRO TECH IMPORT. Descubre nuestro catálogo y mantente atento a nuestras próximas promociones.</p>
      <div>{[['/catalogo/','Explorar catálogo'],['/celulares/','Ver celulares'],['/accesorios/','Ver accesorios'],['/contacto/','Contactar con nosotros']].map(([href,label],index)=><a key={href} className={'shop-action '+(index===0?'primary':'secondary')} href={href}>{label}<ArrowRight size={17}/></a>)}</div>
    </section>}
    {data&&!active&&state!=='expired'&&<div className="shop-frame shop-inner"><Breadcrumbs items={[{label:'Promociones'}]}/>
      <div className="catalog-intro"><div><h1>Promociones</h1>{state==='scheduled'&&campaign&&<p>La campaña navideña comienza el {limaInstant(campaign.start)} (Lima).</p>}</div></div></div>}
    {!!shown.length&&<div className="shop-frame festival-content" id="ofertas-navidad">
      {shop.content.demo&&<p className="store-note">Entorno DEMO · Precios, disponibilidad e imágenes de referencia.</p>}
      {!!flash.length&&<div className="festival-flash">{flash.map(rule=><article key={rule.id}><Zap size={23}/><div><h2>{rule.title}</h2>
        {rule.ends&&<p>Hasta el {limaInstant(rule.ends)} (Lima) · <FlashTimer end={rule.ends} now={now||data!.serverNow}/></p>}</div>
        {rule.remaining!==null&&<div><strong>{rule.remaining} unidades promocionales restantes</strong><progress aria-label="Unidades promocionales restantes" value={rule.remaining} max={rule.limitUnits??1}/></div>}</article>)}</div>}
      {!!productOffers.length&&<section className="shop-section"><div className="section-heading"><div><h2>{active?'Regalos que sí se usan':'Ofertas vigentes'}</h2><p>El precio final se verifica según las variantes y cantidades de tu pedido.</p></div></div>
        <div className="festival-filters" aria-label="Filtrar ofertas" role="group">{filters.map(([id,label])=><button key={id} className={'shop-action '+(id===filter?'primary':'secondary')} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div>
        {products.length?<div className="product-grid">{products.map(product=>{
          const target=productOffers.flatMap(rule=>rule.targets).filter(item=>item.productId===product.id).sort((a,b)=>b.saving-a.saving)[0];
          return <ProductCard key={product.id} product={product} promotion={target}/>;
        })}</div>:<p>Esta selección no tiene ofertas disponibles.</p>}
      </section>}
      {!!bundles.length&&<section className="shop-section"><div className="section-heading"><h2>{active?'Combos navideños':'Combos vigentes'}</h2></div><div className="festival-bundles">{bundles.map(rule=><Bundle key={rule.id} rule={rule} products={data!.products}/>)}</div></section>}
      {!!coupon.length&&<section className="shop-section" aria-labelledby="festival-coupon-heading"><div className="section-heading"><h2 id="festival-coupon-heading">Cupones disponibles</h2></div>
        <div className="festival-coupons">{coupon.map(rule=><article key={rule.id}><Tags size={24}/><h3>{rule.title}</h3><p>{rule.method==='percentage'?`${rule.value/100}% en productos elegibles`:rule.method==='fixed'?`Ahorro de ${pen(rule.value)}`:'Beneficio para tu selección'}
          {rule.minQty>1?' · Desde '+rule.minQty+' unidades elegibles':''}{rule.minSpend>0?' · Mínimo '+pen(rule.minSpend):''}</p>
          <button className="shop-action secondary" onClick={()=>{void navigator.clipboard.writeText(rule.code).then(()=>setCopy(rule.code)).catch(()=>setCopy(''));}}>{copy===rule.code?'Código copiado':rule.code+' · Copiar'}</button></article>)}</div>
      </section>}
      {campaign?.terms&&active&&<details className="festival-terms"><summary>Condiciones de la campaña</summary><p>{campaign.terms}</p><p>Fin de campaña · {limaInstant(campaign.end)} (hora de Lima)</p></details>}
      {active&&generic.length>0&&<p className="store-note">Beneficios independientes de Navidad · {generic.map(item=>item.title+(item.code?' ('+item.code+')':'')).join(' · ')}</p>}
    </div>}
    {data&&!active&&<BrowseScreen mode="promociones"/>}
  </div>;
}
