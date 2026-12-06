import { useEffect, useRef, useState } from 'react';
import { cartMessage, clickToChat, pen, productPath, type CommerceProduct, type Page, type ProductMessage } from '@zyro/domain';
import type { Benefit, Progress } from '@zyro/campaigns';
import { UnlockProgress } from '@zyro/campaigns/progress';
import { ArrowRight, Check, MessageCircle, RotateCcw, ShoppingBag, Tags, X, api, messageOf } from '@zyro/ui';
import { Breadcrumbs, CartLines, EmptyShop } from '../catalog/CommerceShell';
import { ProductCard } from '../catalog/ProductsV2';
import { useShop } from '../catalog/shop';
import { RequestForm, type LineInput, type Receipt } from '../repairs/RequestForm';

type Quote={summary:number;discount:number;total:number;expires:number;serverNow:number;priceChanged:boolean;benefits:Benefit[];progress?:Progress;
  rejected:{code:string;message:string;reason:string}[];lines:(LineInput&Omit<ProductMessage,'url'>&{productId:string})[]};
export function CartScreen({direct=false}:{direct?:boolean}) {
  const shop=useShop();
  const lines=direct?shop.direct:shop.saved.cart;
  const [coupon,setCoupon]=useState('');
  const [codes,setCodes]=useState<string[]>([]);
  const [quote,setQuote]=useState<Quote>();
  const [confirmed,setConfirmed]=useState(false);
  const [formOpen,setFormOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [receipt,setReceipt]=useState<Receipt>();
  const [receiptHref,setReceiptHref]=useState('');
  const [related,setRelated]=useState<CommerceProduct[]>([]);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>{api<Page<CommerceProduct>>('/catalog/browse?size=4').then(data=>setRelated(data.items)).catch(()=>{});},[]);
  useEffect(()=>{
    if(!lines.length||receipt)return;
    setConfirmed(false);setQuote(undefined);setError('');
    void verify(codes,false);
    return()=>controller.current?.abort();
  },[lines,receipt]);
  useEffect(()=>{
    if(!quote||receipt||!lines.length)return;
    const timer=window.setTimeout(()=>{if(!document.hidden)void verify(codes,false);},Math.max(250,quote.expires-quote.serverNow)+100);
    const refresh=()=>{if(!document.hidden)void verify(codes,false);};
    document.addEventListener('visibilitychange',refresh);
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};
  },[quote,receipt,lines,codes]);
  const subtotal=lines.reduce((sum,item)=>sum+item.variant.priceCents*item.quantity,0);
  function whatsapp(message:Quote,code?:string) {
    if (!shop.settings?.whatsapp || typeof window==='undefined' || shop.content.demo) return null;
    const items=message.lines.map(line=>({product:{...line,url:new URL(productPath(line.productId),location.origin).href},quantity:line.quantity}));
    return clickToChat(shop.settings.whatsapp,cartMessage(items,message.total,code,message.benefits));
  }
  const url=quote&&confirmed?whatsapp(quote):null;
  async function verify(active=codes,confirm=true) {
    if(!lines.length)return;
    controller.current?.abort();
    const request=new AbortController();controller.current=request;
    setBusy(true);setError('');
    try {
      const next=await api<Quote>('/requests/cart',{method:'POST',signal:request.signal,data:{coupons:active,items:lines.map(item=>({variantId:item.variant.id,quantity:item.quantity,priceCents:item.variant.priceCents}))}});
      const changed=quote!==undefined&&(next.total!==quote.total||next.lines.some((line,index)=>quote.lines[index]?.priceCents!==line.priceCents));
      setQuote(next);
      if(changed&&!confirm){setConfirmed(false);setNotice('El precio o el beneficio cambió. Revisa el nuevo total.');}
      else if(!quote&&next.priceChanged)setNotice('Actualizamos los precios guardados con los importes vigentes.');
      if(confirm&&!next.rejected.length){setConfirmed(true);setFormOpen(true);}
      if(next.rejected.length)setConfirmed(false);
      return next;
    } catch(error){if(!request.signal.aborted){setError(messageOf(error));setConfirmed(false);}}
    finally{if(!request.signal.aborted)setBusy(false);}
  }
  async function apply() {
    const code=coupon.trim().toUpperCase();
    if(!/^[A-Z0-9-]{2,24}$/.test(code)){setError('Escribe entre 2 y 24 letras, números o guiones.');return;}
    if(codes.includes(code)||codes.length>=3){setError('Puedes aplicar hasta tres códigos distintos.');return;}
    const active=[...codes,code];
    setConfirmed(false);
    const next=await verify(active,false);
    if(next){setCodes(active);setCoupon('');}
  }
  function remove(code:string) {
    const next=codes.filter(value=>value!==code);
    setCodes(next);setConfirmed(false);void verify(next,false);
  }
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={direct?[{label:'Carrito',href:'/carrito/'},{label:'Compra directa'}]:[{label:'Carrito'}]}/>
    <div className="catalog-intro"><div><h1>{direct?'Compra directa':'Tu carrito'}</h1><p>{direct?'Revisa esta selección y registra tu pedido. Tus otros artículos siguen en el carrito.':'Revisa los artículos, aplica un cupón y confirma el importe antes de registrar el pedido.'}</p></div></div>
    {receipt?<div className="shop-confirm" role="status"><Check size={29}/><div><h2>Pedido registrado</h2><p>{receipt.code} · {pen(receipt.total??0)}</p>
      <a href={'/?preferencias=1#'+receipt.preferenceToken}>Administrar avisos de esta solicitud</a></div>{receiptHref&&<a className="shop-action primary" target="_blank" rel="noreferrer" href={receiptHref}>Continuar en WhatsApp<ArrowRight size={17}/></a>}</div>:
      !lines.length?<EmptyShop icon={ShoppingBag} title="Elige algo para tu pedido" copy="Agrega una variante disponible desde el catálogo o desde su ficha."/>:
      <div className="checkout-layout">
        <section className="checkout-items"><h2>Productos seleccionados</h2><CartLines lines={lines} direct={direct} save={!direct}/>
          {shop.removed&&!direct&&<button className="shop-action quiet" onClick={()=>shop.removed&&shop.restore(shop.removed)}><RotateCcw size={17}/> Deshacer eliminación</button>}
          <a className="shop-action secondary" href="/catalogo/">Seguir comprando <ArrowRight size={17}/></a></section>
        <aside className="checkout-summary"><h2>Resumen del pedido</h2>
          <div className="drawer-totals"><span>{quote?'Subtotal verificado':'Subtotal estimado'}</span><strong>{pen(quote?.summary??subtotal)}</strong></div>
          {quote?.benefits.map(item=><div className="drawer-totals" key={item.id}><span>{item.title}</span><strong>−{pen(item.amount)}</strong></div>)}
          <div className="drawer-totals checkout-total"><span>Total</span><strong>{pen(quote?.total??subtotal)}</strong></div>
          <div className="checkout-cupon"><label className="zy-field" htmlFor="coupon-code"><span><Tags size={15}/> Cupón</span></label>
            <div><input id="coupon-code" className="zy-input" maxLength={24} value={coupon} autoComplete="off" onKeyDown={event=>{if(event.key==='Enter')void apply();}}
              onChange={event=>setCoupon(event.target.value)}/><button className="shop-action secondary" disabled={busy||!coupon.trim()} type="button" onClick={apply}>{busy?'Revisando…':'Aplicar'}</button></div>
          </div>
          {!!codes.length&&<div className="checkout-code-list">{codes.map(code=><button className="shop-action quiet" type="button" key={code} onClick={()=>remove(code)} aria-label={'Eliminar cupón '+code}>{code}<X size={15}/></button>)}</div>}
          {quote?.rejected.map(item=><p key={item.code} className="shop-error" role="alert">{item.code} · {item.message}</p>)}
          {quote?.benefits.some(item=>item.kind==='coupon')&&<p className="checkout-gain" role="status"><Check size={17}/> Cupón aplicado. Ahorras {pen(quote.discount)} en total.</p>}
          {quote?.progress&&<UnlockProgress progress={quote.progress}/>}
          <button className="shop-action primary full" disabled={busy||!shop.settings} type="button" onClick={()=>void verify()}>{busy?'Verificando…':'Verificar stock y total'}<ArrowRight size={17}/></button>
          {notice&&<p role="status">{notice}</p>}{error&&<p className="shop-error" role="alert">{error}</p>}
          {url&&<a className="shop-action secondary full" href={url} target="_blank" rel="noreferrer"><MessageCircle size={18}/>Enviar carrito por WhatsApp</a>}
          {quote&&shop.content.demo&&<p className="store-note">Pedido de demostración. El registro afecta únicamente al catálogo DEMO.</p>}
        </aside>
        {formOpen&&quote&&<section className="checkout-confirm"><h2>Datos para registrar el pedido</h2><RequestForm siteKey={shop.settings?.turnstileSiteKey??''} blocked={!confirmed||busy}
          order={{items:quote.lines,coupon:'',coupons:codes,expectedTotal:quote.total}} onComplete={value=>{
            setReceiptHref(whatsapp(quote,value.code)??'');setReceipt(value);if(direct)shop.clearDirect();else shop.clearCart();
          }}/></section>}
      </div>}
    {!direct&&!!shop.saved.later.length&&<section className="shop-section"><h2>Guardado para después</h2><ul className="cart-lines">{shop.saved.later.map(item=><li key={item.variant.id}>
      <strong>{item.product.name}</strong><button className="shop-action secondary" onClick={()=>shop.restore(item)}>Volver al carrito</button></li>)}</ul></section>}
    {!!related.length&&<section className="shop-section"><div className="section-heading"><h2>Explora más productos</h2></div><div className="product-grid">
      {related.map(product=><ProductCard key={product.id} product={product} compact/>)}</div></section>}
  </div>;
}
