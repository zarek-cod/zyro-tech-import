import { useEffect, useState, type ReactNode } from 'react';
import { clickToChat, commercialMessage, pen, productPath, productPhoto, topics, type CommerceProduct, type Page, type Topic } from '@zyro/domain';
import { ArrowRight, ArrowUpRight, Brandmark, ChevronDown, ChevronRight, GitCompareArrows, Headphones, Heart, Home, Menu, MessageCircle, Minus, Overlay, Package, Plus, Search, ShoppingBag, Smartphone, Sparkles, ThemeToggle, Trash2, Wrench, X, api } from '@zyro/ui';
import { type CartLine, useShop } from './shop';

export const categoryLinks = [
  ['Todos los productos','/catalogo/'],['Celulares','/celulares/'],['Seminuevos','/seminuevos/'],['Accesorios','/accesorios/'],
  ['Novedades','/novedades/'],['Promociones','/promociones/'],['Servicio técnico','/servicio-tecnico/'],
];
export function Breadcrumbs({items}:{items:{label:string;href?:string}[]}) {
  return <nav className="shop-crumbs" aria-label="Ruta de navegación"><a href="/">Inicio</a>
    {items.map(item=><span key={item.label}><ChevronRight size={13} aria-hidden="true"/>{item.href ? <a href={item.href}>{item.label}</a> : <span aria-current="page">{item.label}</span>}</span>)}</nav>;
}
export function EmptyShop({icon:Icon=Package,title,copy,href='/catalogo/',action='Explorar catálogo'}:{
  icon?:typeof Package; title:string;copy:string;href?:string;action?:string;
}) {
  return <div className="shop-empty"><div className="shop-empty-art" aria-hidden="true"><Icon size={36}/></div>
    <div><h2>{title}</h2><p>{copy}</p><a className="shop-action secondary" href={href}>{action}<ArrowRight size={17}/></a></div></div>;
}

export function CartLines({lines,direct=false,save=false}:{lines:CartLine[];direct?:boolean;save?:boolean}) {
  const shop=useShop();
  const quantity=direct?shop.changeDirect:shop.quantity;
  return <ul className="cart-lines">
    {lines.map(item=><li key={item.variant.id}>
      <a className="cart-thumb" href={productPath(item.product.id)}>{item.product.photos[0] ? <img src={productPhoto(item.product.photos[0])} alt="" width="72" height="72"/> : <Package size={24}/>}</a>
      <div className="cart-item"><a href={productPath(item.product.id)}>{item.product.name}</a><small>{[item.variant.capacity,item.variant.color].filter(Boolean).join(' · ')}</small>
        <div className="cart-controls" role="group" aria-label={'Unidades de '+item.product.name}>
          <button className="zy-icon-button" onClick={()=>quantity(item.variant.id,item.quantity-1)} aria-label="Quitar una unidad"><Minus size={15}/></button>
          <output>{item.quantity}</output><button className="zy-icon-button" disabled={item.quantity>=Math.min(item.variant.stock,20)} onClick={()=>quantity(item.variant.id,item.quantity+1)} aria-label="Añadir una unidad"><Plus size={15}/></button>
        </div>{save&&<button className="zy-text-button" onClick={()=>shop.saveLater(item)}>Guardar para después</button>}
      </div>
      <div className="cart-item-total"><strong>{pen(item.variant.priceCents*item.quantity)}</strong>
        <button className="zy-icon-button" aria-label={'Eliminar '+item.product.name} onClick={()=>quantity(item.variant.id,0)}><Trash2 size={16}/></button></div>
    </li>)}</ul>;
}

const groups:{label:string;icon:typeof ShoppingBag;topics:Topic[]}[]=[
  {label:'Compras',icon:ShoppingBag,topics:['availability','phone','accessories','order','promotions','tradeIn']},
  {label:'Servicio y soporte',icon:Wrench,topics:['repair','repairInfo','warranty','quote']},
  {label:'Ventas',icon:MessageCircle,topics:['seller']},
];
export function ContactGroups() {
  const {settings}=useShop();
  if (!settings?.whatsapp) return <p role="status">Canal comercial disponible al cargar la configuración.</p>;
  return <div className="shop-contact-groups">{groups.map(group=><details key={group.label} open={group.label==='Compras'}>
    <summary><group.icon size={20}/>{group.label}<ChevronDown size={15}/></summary>
    <div>{group.topics.map(topic=><a key={topic} href={clickToChat(settings.whatsapp,commercialMessage(topic)) ?? undefined} target="_blank" rel="noopener noreferrer">
      {topics[topic]}<ArrowUpRight size={15}/></a>)}</div></details>)}</div>;
}

export function CommerceShell({children}:{children:ReactNode}) {
  const shop=useShop();
  const [menu,setMenu]=useState(false);
  const [search,setSearch]=useState(false);
  const [chat,setChat]=useState(false);
  const [q,setQ]=useState('');
  const [suggestions,setSuggestions]=useState<CommerceProduct[]>([]);
  const [history,setHistory]=useState<string[]>([]);
  const [mega,setMega]=useState(false);
  const [path,setPath]=useState('');
  useEffect(()=>{
    setPath(location.pathname);
    try {setHistory(JSON.parse(localStorage.getItem('zyro-search-v2') ?? '[]'));} catch { /* Search suggestions are optional. */ }
  },[]);
  useEffect(()=>{
    if (!search || q.trim().length<2) {setSuggestions([]);return;}
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      api<Page<CommerceProduct>>('/catalog/browse?size=5&q='+encodeURIComponent(q.trim()),{signal:controller.signal})
        .then(value=>setSuggestions(value.items)).catch(()=>{});
    },180);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[search,q]);
  const units=shop.saved.cart.reduce((sum,item)=>sum+item.quantity,0);
  const subtotal=shop.saved.cart.reduce((sum,item)=>sum+item.quantity*item.variant.priceCents,0);
  const {studio,content}=shop;
  const track=content.demoTracking ? '/seguimiento/#demo' : '/seguimiento/';
  return <div className="shop-root">
    <a className="shop-skip" href="#contenido">Saltar al contenido</a>
    <div className="shop-topbar"><div className="shop-frame">
      <span>{content.demo ? 'Modo DEMO · Precios, stock e imágenes referenciales' : studio.announcement}</span>
      <a href={track}>Seguir una reparación <ArrowUpRight size={13}/></a>
    </div></div>
    <header className="shop-header">
      <div className="shop-frame shop-mainnav">
        <button className="zy-icon-button shop-menu-trigger" type="button" aria-label="Abrir menú" onClick={()=>setMenu(true)}><Menu size={23}/></button>
        <a href="/" className="shop-logo" aria-label="ZYRO TECH IMPORT · Inicio"><Brandmark variant={studio.logo}/></a>
        <button className="shop-search-trigger" onClick={()=>setSearch(true)} aria-label="Buscar productos"><Search size={19}/><span>Busca un modelo, marca o accesorio</span></button>
        <div className="shop-tools">
          <button className="zy-icon-button search-mobile" aria-label="Buscar productos" onClick={()=>setSearch(true)}><Search size={21}/></button>
          <a className="zy-icon-button desktop-tool" href="/favoritos/" aria-label={'Favoritos ('+shop.saved.favorites.length+')'}><Heart size={21}/></a>
          <a className="zy-icon-button desktop-tool" href="/comparador/" aria-label={'Comparador ('+shop.saved.comparison.length+')'}><GitCompareArrows size={21}/></a>
          <button className="zy-icon-button shop-bag" type="button" aria-label={'Abrir carrito ('+units+')'} onClick={()=>shop.setDrawer(true)}><ShoppingBag size={22}/><span key={units}>{units}</span></button>
          <ThemeToggle iconOnly/>
        </div>
      </div>
      <div className="shop-categories-bar"><div className="shop-frame">
        <nav aria-label="Categorías principales">
          <button className="shop-mega-trigger" aria-expanded={mega} onClick={()=>setMega(!mega)} onKeyDown={event=>{if (event.key==='Escape')setMega(false);}}><Menu size={16}/> Categorías <ChevronDown size={14}/></button>
          {categoryLinks.slice(1).map(([label,href])=><a key={href} href={href} aria-current={path===href?'page':undefined}>{label}</a>)}
        </nav>
        <button className="shop-support" onClick={()=>setChat(true)}><Headphones size={18}/> Atención comercial</button>
        {mega&&<div className="shop-mega" onKeyDown={event=>{if(event.key==='Escape'){setMega(false);document.querySelector<HTMLButtonElement>('.shop-mega-trigger')?.focus();}}}>
          <div><h2>Encuentra tu equipo</h2>{categoryLinks.map(([label,href])=><a key={href} href={href}>{label} <ArrowRight size={15}/></a>)}</div>
          <div><h2>Marcas</h2>{['Apple','Samsung','Xiaomi','Motorola','Honor'].map(name=><a key={name} href={'/catalogo/?brand='+encodeURIComponent(name)}>{name}<ArrowRight size={15}/></a>)}</div>
          <a className="shop-mega-image" href="/seminuevos/"><img src="/editorial/renovados.webp" alt="" width="250" height="160"/><strong>Explorar seminuevos <ArrowRight size={16}/></strong></a>
        </div>}
      </div></div>
    </header>
    <main id="contenido">{children}</main>
    <footer className="shop-footer on-night"><div className="shop-frame shop-footer-grid">
      <div><a href="/" aria-label="ZYRO TECH IMPORT · Inicio"><Brandmark/></a><p>{studio.footer || 'Celulares, accesorios y servicio técnico.'}</p></div>
      <div><strong>Explorar</strong><a href="/catalogo/">Catálogo</a><a href="/promociones/">Promociones</a><a href="/comparador/">Comparar equipos</a></div>
      <div><strong>Atención</strong><a href="/servicio-tecnico/">Servicio técnico</a><a href="/garantias/">Garantías</a><a href="/cotizaciones/">Cotizaciones</a></div>
      <div><strong>ZYRO TECH IMPORT</strong><a href="/nosotros/">Nosotros</a><a href="/contacto/">Contacto</a><a href="/preguntas-frecuentes/">Preguntas frecuentes</a><a href="/privacidad/">Privacidad</a></div>
    </div></footer>
    <nav className="shop-dock" aria-label="Navegación móvil">
      <a href="/" aria-current={path==='/'?'page':undefined}><Home size={19}/>Inicio</a>
      <a href="/catalogo/" aria-current={path==='/catalogo/'?'page':undefined}><Smartphone size={19}/>Catálogo</a>
      <a href="/favoritos/" aria-current={path==='/favoritos/'?'page':undefined}><Heart size={19}/>Favoritos</a>
      <button onClick={()=>shop.setDrawer(true)}><ShoppingBag size={19}/>Carrito{units ? ' ('+units+')' : ''}</button>
    </nav>
    <button className="shop-chat-launch" aria-label="Abrir atención por WhatsApp" onClick={()=>setChat(true)}><MessageCircle size={23}/><span>WhatsApp</span></button>
    {shop.notice && <div className="shop-toast" role="status"><Sparkles size={18}/>{shop.notice}<button className="zy-icon-button" onClick={()=>shop.setNotice('')} aria-label="Cerrar aviso"><X size={16}/></button></div>}
    <Overlay open={search} onClose={()=>setSearch(false)} title="Buscar en la tienda">
      <form className="shop-search-form" action="/catalogo/" onSubmit={()=>{
        if (!q.trim()) return;
        try {localStorage.setItem('zyro-search-v2',JSON.stringify([q.trim(),...history.filter(value=>value!==q.trim())].slice(0,5)));} catch { /* Search still works. */ }
      }}>
        <label className="zy-field"><span>Producto, marca o modelo</span><input name="q" autoFocus maxLength={100} type="search" value={q} onChange={event=>setQ(event.target.value)}/></label>
        <button className="shop-action primary" type="submit"><Search size={17}/>Buscar</button>
      </form>
      {suggestions.length>0 && <div className="shop-suggestions">{suggestions.map(item=><a key={item.id} href={productPath(item.id)}>{item.photos[0]&&<img src={productPhoto(item.photos[0])} alt="" width="44" height="44"/>}<span>{item.name}</span><ArrowRight size={16}/></a>)}</div>}
      {!q && !!history.length && <div className="filter-chips">{history.map(term=><button type="button" key={term} onClick={()=>setQ(term)}>{term}</button>)}</div>}
    </Overlay>
    <Overlay open={menu} onClose={()=>setMenu(false)} title="Explorar tienda" placement="left">
      <div className="shop-menu-list">{categoryLinks.map(([label,href])=><a key={href} href={href}>{label}<ArrowRight size={17}/></a>)}
        <a href="/comparador/">Comparador<GitCompareArrows size={17}/></a><a href={track}>Seguimiento<Wrench size={17}/></a></div>
    </Overlay>
    <Overlay open={chat} onClose={()=>setChat(false)} title="Atención por WhatsApp" placement="right"><ContactGroups/><a className="shop-action secondary" href={track}>Consultar seguimiento <ArrowRight size={17}/></a></Overlay>
    <Overlay open={shop.drawer} onClose={()=>shop.setDrawer(false)} title="Tu carrito" placement="right">
      {shop.saved.cart.length ? <>
        <CartLines lines={shop.saved.cart}/>
        <label className="zy-check"><input type="checkbox" checked={shop.saved.autoDrawer} onChange={event=>shop.setAutoDrawer(event.target.checked)}/> Abrir el carrito al agregar</label>
        <div className="drawer-totals"><span>Subtotal estimado</span><strong>{pen(subtotal)}</strong></div>
        <a className="shop-action primary full" href="/carrito/">Ir al carrito <ArrowRight size={17}/></a>
        <button className="shop-action secondary full" type="button" onClick={()=>shop.setDrawer(false)}>Seguir explorando</button>
      </> : <EmptyShop icon={ShoppingBag} title="Tu carrito está vacío" copy="Elige una variante disponible para agregarla."/>}
    </Overlay>
  </div>;
}
