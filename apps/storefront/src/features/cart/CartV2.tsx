import { useEffect, useState } from 'react';
import { cartMessage, clickToChat, pen, productPath, type CommerceProduct, type Page, type ProductMessage } from '@zyro/domain';
import { ArrowRight, Check, MessageCircle, ShoppingBag, Tags, api, messageOf } from '@zyro/ui';
import { Breadcrumbs, CartLines, EmptyShop } from '../catalog/CommerceShell';
import { ProductCard } from '../catalog/ProductsV2';
import { useShop } from '../catalog/shop';
import { RequestForm, type LineInput, type Receipt } from '../repairs/RequestForm';

type Quote = {summary:number;discount:number;total:number;lines:(LineInput & Omit<ProductMessage,'url'> & {productId:string})[]};
export function CartScreen() {
  const shop=useShop();
  const lines=shop.saved.cart;
  const [coupon,setCoupon]=useState('');
  const [quote,setQuote]=useState<Quote>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [receipt,setReceipt]=useState<Receipt>();
  const [receiptHref,setReceiptHref]=useState('');
  const [related,setRelated]=useState<CommerceProduct[]>([]);
  useEffect(()=>{api<Page<CommerceProduct>>('/catalog/browse?size=4').then(data=>setRelated(data.items)).catch(()=>{});},[]);
  useEffect(()=>{setQuote(undefined);setError('');},[lines,coupon]);
  const subtotal=lines.reduce((sum,item)=>sum+item.variant.priceCents*item.quantity,0);
  function whatsapp(message:Quote,code?:string) {
    if (!shop.settings?.whatsapp || typeof window==='undefined' || shop.content.demo) return null;
    return clickToChat(shop.settings.whatsapp,cartMessage(message.lines.map(line=>({product:{...line,url:new URL(productPath(line.productId),location.origin).href},quantity:line.quantity})),message.total,code));
  }
  const url=quote?whatsapp(quote):null;
  async function verify() {
    setBusy(true);setError('');setQuote(undefined);
    try {
      setQuote(await api<Quote>('/requests/cart',{method:'POST',data:{coupon,items:lines.map(item=>({variantId:item.variant.id,quantity:item.quantity,priceCents:item.variant.priceCents}))}}));
    } catch(error){setError(messageOf(error));}
    finally{setBusy(false);}
  }
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={[{label:'Carrito'}]}/><div className="catalog-intro"><div><h1>Tu carrito</h1><p>Revisa las variantes y verifica los importes de tu pedido.</p></div></div>
    {receipt?<div className="shop-confirm" role="status"><Check size={29}/><div><h2>Pedido registrado</h2><p>{receipt.code} · {pen(receipt.total??0)}</p>
      <a href={'/?preferencias=1#'+receipt.preferenceToken}>Administrar avisos de esta solicitud</a></div>{receiptHref&&<a className="shop-action primary" target="_blank" rel="noreferrer" href={receiptHref}>Continuar en WhatsApp<ArrowRight size={17}/></a>}</div>:
      !lines.length?<EmptyShop icon={ShoppingBag} title="Elige algo para tu carrito" copy="Agrega una variante disponible desde el catálogo o desde su ficha."/>:
      <div className="checkout-layout">
        <section className="checkout-items"><h2>Productos seleccionados</h2><CartLines lines={lines}/><a className="shop-action secondary" href="/catalogo/">Seguir comprando <ArrowRight size={17}/></a></section>
        <aside className="checkout-summary"><h2>Resumen del pedido</h2>
          <div className="drawer-totals"><span>{quote?'Subtotal verificado':'Subtotal estimado'}</span><strong>{pen(quote?.summary??subtotal)}</strong></div>
          {!!quote?.discount&&<div className="drawer-totals"><span>Descuento</span><strong>−{pen(quote.discount)}</strong></div>}
          <div className="drawer-totals checkout-total"><span>Total</span><strong>{pen(quote?.total??subtotal)}</strong></div>
          <label className="zy-field"><span><Tags size={15}/> Cupón opcional</span><input maxLength={24} value={coupon} onChange={event=>setCoupon(event.target.value)}/></label>
          <button className="shop-action primary full" disabled={busy||!shop.settings} type="button" onClick={verify}>{busy?'Verificando…':'Verificar stock y total'}<ArrowRight size={17}/></button>
          {error&&<p className="shop-error" role="alert">{error}</p>}
          {url&&<a className="shop-action secondary full" href={url} target="_blank" rel="noreferrer"><MessageCircle size={18}/>Enviar carrito por WhatsApp</a>}
          {quote&&shop.content.demo&&<p className="store-note">Pedido de demostración. El registro afecta únicamente al catálogo DEMO.</p>}
        </aside>
        {quote&&<section className="checkout-confirm"><h2>Datos para registrar el pedido</h2><RequestForm siteKey={shop.settings?.turnstileSiteKey??''}
          order={{items:quote.lines,coupon,expectedTotal:quote.total}} onComplete={value=>{
            setReceiptHref(whatsapp(quote,value.code)??'');setReceipt(value);shop.clearCart();
          }}/></section>}
      </div>}
    {!!related.length&&<section className="shop-section"><div className="section-heading"><h2>Explora más productos</h2></div><div className="product-grid">
      {related.map(product=><ProductCard key={product.id} product={product} compact/>)}</div></section>}
  </div>;
}
