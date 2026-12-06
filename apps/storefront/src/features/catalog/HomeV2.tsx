import { useEffect, useState } from 'react';
import { campaignImages, defaultStudio, type Campaign, type CommerceProduct, type Facets, type Page } from '@zyro/domain';
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, GitCompareArrows, Headphones, ShieldCheck, Smartphone, Snowflake, Tablet, Wrench, Zap, api } from '@zyro/ui';
import { ProductCard } from './ProductsV2';
import { useShop } from './shop';
import { useServerClock } from '@zyro/campaigns/clock';

export function Countdown({end}:{end:number}) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
  const remaining=Math.max(0,Math.floor((end-now)/1000));
  const units=[[Math.floor(remaining/86400),'días'],[Math.floor(remaining/3600)%24,'horas'],[Math.floor(remaining/60)%60,'min'],[remaining%60,'seg']] as const;
  return <div className="campaign-clock" aria-label="Cuenta regresiva">{units.map(([value,label])=><span key={label}><strong>{String(value).padStart(2,'0')}</strong>{label}</span>)}</div>;
}
export function CampaignBanner({campaign}:{campaign:Campaign}) {
  return <article className={'campaign-banner on-night'+(campaign.image==='holiday'?' holiday':'')} data-image={campaign.image}>
    <img src={campaignImages[campaign.image]} alt="" loading="lazy"/>
    <div className="campaign-banner-content">
      {campaign.image==='holiday'&&<span className="campaign-caption"><Snowflake size={17}/> Campaña navideña</span>}
      <h2>{campaign.title}</h2><p>{campaign.subtitle}</p>
      {campaign.end&&campaign.image!=='holiday'&&<Countdown end={campaign.end}/>}
      <a className="shop-action ice" href={campaign.href}>{campaign.cta}<ArrowUpRight size={18}/></a>
    </div>
  </article>;
}
const tiles=[
  {label:'Celulares',href:'/celulares/',image:'celulares',icon:Smartphone},
  {label:'Seminuevos',href:'/seminuevos/',image:'renovados',icon:ShieldCheck},
  {label:'Audio',href:'/catalogo/?category=audio',image:'audio',icon:Headphones},
  {label:'Accesorios',href:'/accesorios/',image:'accesorios',icon:Zap},
  {label:'Tablets',href:'/catalogo/?category=tablets',image:'tablets',icon:Tablet},
];
export function HomeScreen() {
  const {featured,content}=useShop();
  const now=useServerClock(content.christmas?content.serverNow:undefined);
  const [slide,setSlide]=useState(0);
  const [latest,setLatest]=useState<CommerceProduct[]>([]);
  const [brands,setBrands]=useState<string[]>([]);
  useEffect(()=>{
    api<Page<CommerceProduct>>('/catalog/browse?size=4').then(data=>setLatest(data.items)).catch(()=>{});
    api<Facets>('/catalog/facets').then(data=>setBrands(data.brands.filter(name=>name!=='ZYRO'))).catch(()=>{});
  },[]);
  const lead=featured.filter(item=>['hero','holiday','new','offers'].includes(item.image));
  const hero=lead[slide]??lead[0]??defaultStudio.campaigns[0];
  const secondary=featured.filter(item=>['repair','renewed','audio'].includes(item.image));
  if(content.christmas&&content.christmas.end>now)secondary.unshift({id:'christmas',...content.christmas,image:'holiday',href:'/promociones/',cta:'Ver campaña',enabled:true,start:null});
  const title=hero.id==='principal'&&hero.title===defaultStudio.campaigns[0].title;
  return <>
    <section className="shop-hero on-night" aria-label="Campañas de la tienda">
      <picture key={hero.id} className="shop-hero-media">
        {(hero.image==='hero'||hero.image==='new'||hero.image==='offers')&&<source media="(max-width:640px)" srcSet="/editorial/hero-mobile.webp"/>}
        <img src={campaignImages[hero.image]} alt="" width="1920" height="800" fetchPriority="high"/>
      </picture>
      <div className="shop-frame shop-hero-frame">
        <div className="shop-hero-content" key={hero.id}>
          <div className="shop-hero-kicker"><span/> {hero.image==='holiday'?'Campaña navideña':title?'Celulares · Audio · Accesorios':'Colecciones ZYRO'}</div>
          <h1>{title?<>Tecnología<br/><em>a otro nivel.</em></>:hero.title}</h1>
          <p>{hero.subtitle}</p>
          <div className="hero-actions"><a className="shop-action ice" href={hero.href}>{hero.cta}<ArrowRight size={20}/></a>
            <a className="shop-action transparent" href="/servicio-tecnico/"><Wrench size={17}/> Servicio técnico</a></div>
        </div>
        {lead.length>1&&<div className="hero-pager"><span className="hero-position">{String(Math.max(0,lead.indexOf(hero))+1).padStart(2,'0')} / {String(lead.length).padStart(2,'0')}</span>
          <button className="zy-icon-button" aria-label="Campaña anterior" onClick={()=>setSlide((Math.max(0,lead.indexOf(hero))+lead.length-1)%lead.length)}><ChevronLeft size={20}/></button>
          <button className="zy-icon-button" aria-label="Campaña siguiente" onClick={()=>setSlide((Math.max(0,lead.indexOf(hero))+1)%lead.length)}><ChevronRight size={20}/></button>
        </div>}
      </div>
    </section>
    {brands.length>0&&<div className="shop-brandbar"><div className="shop-frame"><span>Explora por marca</span>
      {brands.map(name=><a key={name} href={'/catalogo/?brand='+encodeURIComponent(name)}>{name}</a>)}</div></div>}
    <div className="shop-frame home-content">
      <section className="shop-section">
        <div className="section-heading"><div><h2>Compra por categoría</h2><p>Encuentra el equipo y los accesorios adecuados para ti.</p></div><a href="/catalogo/">Ver catálogo <ArrowUpRight size={17}/></a></div>
        <div className="shop-tiles">{tiles.map(item=><a className="shop-tile" key={item.label} href={item.href}>
          <img src={'/editorial/'+item.image+'.webp'} alt="" width="360" height="360" loading="lazy"/>
          <div><item.icon size={19}/><strong>{item.label}</strong><ArrowUpRight size={17}/></div>
        </a>)}</div>
      </section>
      {latest.length>0&&<section className="shop-section">
        <div className="section-heading"><div><h2>Recién llegados</h2><p>{content.demo?'Recorre una selección del catálogo de demostración.':'Explora los últimos productos publicados.'}</p></div><a href="/novedades/">Ver novedades <ArrowUpRight size={17}/></a></div>
        <div className="product-grid">{latest.map(item=><ProductCard key={item.id} product={item}/>)}</div>
      </section>}
      {!!secondary.length&&<section className="shop-section campaign-collection" aria-label="Colecciones y campañas">
        {secondary.slice(0,4).map(item=><CampaignBanner campaign={item} key={item.id}/>)}
      </section>}
      <section className="shop-section home-compare">
        <GitCompareArrows size={40}/><div><h2>La decisión, lado a lado.</h2><p>Compara precio, capacidad y condición de hasta tres equipos.</p></div>
        <a className="shop-action primary" href="/comparador/">Abrir comparador <ArrowRight size={18}/></a>
      </section>
      <section className="shop-section shop-faq-short">
        <div><h2>Antes de elegir</h2><p>Resuelve dudas sobre disponibilidad, garantías y atención técnica.</p><a href="/preguntas-frecuentes/">Ver preguntas frecuentes <ArrowUpRight size={16}/></a></div>
        <div><details><summary>¿Puedo confirmar el stock antes de hacer un pedido?</summary><p>Sí. La tienda revisa el precio y la disponibilidad antes de registrar el pedido.</p></details>
          <details><summary>¿Dónde encuentro la garantía de un equipo?</summary><p>Consulta la cobertura registrada en su ficha de producto.</p></details>
          <details><summary>¿Cómo reviso mi solicitud de reparación?</summary><p>Abre el enlace privado que se genera al registrar tu consulta.</p></details></div>
      </section>
    </div>
  </>;
}
