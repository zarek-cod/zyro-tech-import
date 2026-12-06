import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowRight, api, messageOf } from '@zyro/ui';
import { CartScreen } from '../cart/CartV2';
import { InfoScreen, ServiceScreen, TrackingScreen } from '../repairs/ServiceV2';
import { Breadcrumbs, CommerceShell } from './CommerceShell';
import { HomeScreen } from './HomeV2';
import { BrowseScreen, ProductDetail, SavedScreen } from './ProductsV2';
import { ShopProvider } from './shop';
const PromotionScreen=lazy(()=>import('../promotions/PromotionScreen').then(module=>({default:module.PromotionScreen})));

function Preferences({token}:{token:string}) {
  const [state,setState]=useState<'ready'|'busy'|'success'>('ready');
  const [error,setError]=useState('');
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={[{label:'Preferencias'}]}/><div className="catalog-intro"><div><h1>Preferencias de WhatsApp</h1><p>Administra los avisos de esta solicitud.</p></div></div>
    <section className="service-form-card">
      {state==='success'?<p role="status">Avisos de WhatsApp desactivados.</p>:<>
        {error&&<p className="shop-error" role="alert">{error}</p>}
        <button className="shop-action primary" disabled={state==='busy'} onClick={async()=>{
          setState('busy');setError('');
          try {await api('/requests/preferences',{method:'POST',data:{token,enabled:false}});setState('success');}
          catch(error){setError(messageOf(error));setState('ready');}
        }}>Desactivar avisos <ArrowRight size={17}/></button>
      </>}
    </section>
  </div>;
}

export function StorefrontV2({view='inicio'}:{view?:string}) {
  const [legacy,setLegacy]=useState('');
  const [preference,setPreference]=useState('');
  useEffect(()=>{
    if(view!=='inicio')return;
    const query=new URLSearchParams(location.search);
    const product=query.get('producto');
    if(product){setLegacy(product);history.replaceState(null,'','/producto/?id='+encodeURIComponent(product));}
    if(query.has('preferencias')&&/^[a-f\d]{64}$/.test(location.hash.slice(1)))setPreference(location.hash.slice(1));
  },[view]);
  let content;
  if(preference) content=<Preferences token={preference}/>;
  else if(view==='producto'||legacy) content=<ProductDetail initial={legacy||undefined}/>;
  else if(view==='carrito'||view==='comprar') content=<CartScreen direct={view==='comprar'}/>;
  else if(view==='promociones') content=<Suspense fallback={<p className="shop-frame shop-inner">Cargando promociones…</p>}><PromotionScreen/></Suspense>;
  else if(view==='favoritos'||view==='comparador') content=<SavedScreen comparison={view==='comparador'}/>;
  else if(view==='seguimiento') content=<TrackingScreen/>;
  else if(view==='servicio-tecnico'||view==='cotizaciones'||view==='garantias') content=<ServiceScreen mode={view}/>;
  else if(view==='contacto'||view==='nosotros'||view==='preguntas-frecuentes') content=<InfoScreen mode={view}/>;
  else if(view==='inicio') content=<HomeScreen/>;
  else content=<BrowseScreen mode={view}/>;
  return <ShopProvider><CommerceShell>{content}</CommerceShell></ShopProvider>;
}
