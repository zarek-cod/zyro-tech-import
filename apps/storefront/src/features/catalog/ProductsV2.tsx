import { useEffect, useState } from 'react';
import { clickToChat, commercialMessage, conditionLabels, pen, productPath, productPhoto, type CommerceProduct, type Facets, type Page, type Variant } from '@zyro/domain';
import { ArrowLeft, ArrowRight, ArrowUpRight, BatteryCharging, Box, ChevronLeft, ChevronRight, CircleHelp, GitCompareArrows, Heart, LoadingTiles, MessageCircle, Overlay, Package, Search, Share2, ShieldCheck, ShoppingBag, SlidersHorizontal, X, ZoomIn, api, messageOf } from '@zyro/ui';
import { Breadcrumbs, EmptyShop } from './CommerceShell';
import { stockLabel, useShop } from './shop';

const pick = (product:CommerceProduct) => product.variants.find(item=>item.stock>0) ?? product.variants[0];
export function ProductCard({product,compact=false,promotion}:{product:CommerceProduct;compact?:boolean;promotion?:{saving:number;variantId:string}}) {
  const {saved,toggle,add,buyNow,content,settings}=useShop();
  const [quick,setQuick]=useState(false);
  const [variantId,setVariantId]=useState(promotion?.variantId??'');
  const [units,setUnits]=useState(1);
  const variant=product.variants.find(item=>item.id===variantId)??pick(product);
  if (!variant) return null;
  const favourite=saved.favorites.includes(product.id);
  const compare=saved.comparison.includes(product.id);
  const sale=variant.offerPriceCents??(variant.priceCents-(promotion?.variantId===variant.id?promotion.saving:0));
  const discount=Math.round(100*(variant.regularPrice-sale)/Math.max(1,variant.regularPrice));
  const first=product.photos[0],second=product.photos[1];
  return <>
    <article className={'product-card'+(compact?' compact':'')+(promotion?' seasonal-card':'')}>
      <div className="product-media">
        <a href={productPath(product.id)} className="product-image-link" aria-label={'Ver '+product.name}>
          {first ? <img src={productPhoto(first)} alt={content.demo ? 'Imagen referencial de '+product.name : product.name} width="420" height="420" loading="lazy"/> : <Package size={46}/>}
          {second && <img className="product-swap" src={productPhoto(second)} alt="" width="420" height="420" loading="lazy"/>}
        </a>
        <div className="product-badges">
          <span className="product-tag" data-tone={variant.condition==='new'?'neutral':'green'}>{conditionLabels[variant.condition]}</span>
          {!!discount&&<span className="product-tag" data-tone="blue">−{discount}%</span>}
        </div>
        <button className="zy-icon-button product-heart" type="button" aria-label={favourite?'Quitar de favoritos':'Guardar en favoritos'} aria-pressed={favourite}
          onClick={()=>toggle('favorites',product.id)}><Heart size={19} fill={favourite?'currentColor':'none'}/></button>
        <button className="product-quick" type="button" onClick={()=>setQuick(true)}><ZoomIn size={17}/> Vista rápida</button>
      </div>
      <div className="product-copy">
        <div className="product-overline"><span>{product.brandName}</span>{(content.demo||variant.sku.startsWith('DEMO-'))&&<span className="demo-label">DEMO</span>}</div>
        <h3><a href={productPath(product.id)}>{product.name}</a></h3>
        <p>{[variant.capacity,variant.color,variant.battery!==null?'Batería '+variant.battery+'%':''].filter(Boolean).join(' · ')}</p>
        <div className="product-bottom"><div>
          <div className="product-price"><strong>{pen(sale)}</strong>{variant.regularPrice>sale&&<del>{pen(variant.regularPrice)}</del>}</div>
          <span className="product-stock" data-stock={variant.stock>0}>{stockLabel(variant.stock)}</span>
        </div><div className="product-controls">
          <button className="zy-icon-button" type="button" aria-label={compare?'Quitar de comparación':'Añadir a comparación'} aria-pressed={compare}
            onClick={()=>toggle('comparison',product.id)}><GitCompareArrows size={18}/></button>
        </div></div>
        <div className="product-purchase">
          <button className="shop-action secondary" type="button" disabled={!variant.stock} onClick={()=>product.variants.length>1?setQuick(true):add(product,variant)}><ShoppingBag size={17}/>Agregar al carrito</button>
          <button className="shop-action primary" type="button" disabled={!variant.stock} onClick={()=>product.variants.length>1?setQuick(true):buyNow([{product,variant,quantity:1}])}>Comprar ahora <ArrowUpRight size={16}/></button>
        </div>
      </div>
    </article>
    <Overlay open={quick} onClose={()=>setQuick(false)} title={product.name}>
      <div className="quick-grid">
        {first&&<img src={productPhoto(first)} alt={content.demo?'Imagen referencial DEMO':product.name} width="420" height="420"/>}
        <div><p>{product.description}</p>
          <label className="zy-field zy-label">Variante<select className="zy-select" value={variant.id} onChange={event=>{setVariantId(event.target.value);setUnits(1);}}>
            {product.variants.map(item=><option key={item.id} value={item.id}>{[item.capacity,item.color,conditionLabels[item.condition],item.sku].filter(Boolean).join(' · ')}</option>)}</select></label>
          <p className="detail-price">{pen(sale)}</p>
          <label className="zy-field">Cantidad <input type="number" min={1} max={Math.min(20,variant.stock)} value={units}
            onChange={event=>setUnits(Math.min(Math.max(1,Number(event.target.value)),Math.max(1,Math.min(20,variant.stock))))}/></label>
          <div className="product-purchase"><button className="shop-action secondary" disabled={!variant.stock} onClick={()=>{setQuick(false);add(product,variant,units);}}><ShoppingBag size={18}/>Agregar al carrito</button>
            <button className="shop-action primary" disabled={!variant.stock} onClick={()=>buyNow([{product,variant,quantity:units}])}>Comprar ahora <ArrowRight size={17}/></button></div>
          <a className="shop-action secondary" href={productPath(product.id)}>Ver ficha completa <ArrowRight size={17}/></a>
          {settings?.whatsapp&&<a className="shop-action quiet" href={clickToChat(settings.whatsapp,commercialMessage('availability',{...variant,name:product.name,url:productPath(product.id)}))??undefined}
            rel="noreferrer" target="_blank"><MessageCircle size={17}/> Consultar por WhatsApp</a>}
        </div>
      </div>
    </Overlay>
  </>;
}

const labels:Record<string,string>={q:'Búsqueda',brand:'Marca',category:'Categoría',color:'Color',capacity:'Capacidad',condition:'Condición',availability:'Stock',
  min:'Desde',max:'Hasta',offer:'Con descuento',warranty:'Con garantía'};
const views:Record<string,{title:string;description:string;defaults?:Record<string,string>}>={
  catalogo:{title:'Catálogo',description:'Encuentra celulares, tablets y accesorios por marca, condición o precio.'},
  celulares:{title:'Celulares',description:'Explora modelos y compara sus variantes.',defaults:{category:'celulares'}},
  nuevos:{title:'Celulares nuevos',description:'Compara los equipos nuevos del catálogo.',defaults:{category:'celulares',condition:'new'}},
  seminuevos:{title:'Celulares seminuevos',description:'Consulta el estado y la salud de batería de cada variante.',defaults:{category:'celulares',condition:'used'}},
  accesorios:{title:'Accesorios',description:'Encuentra audio, fundas, carga y complementos para tu equipo.',defaults:{category:'accesorios-todos'}},
  novedades:{title:'Novedades',description:'Productos publicados recientemente.'},
  promociones:{title:'Promociones',description:'Descubre los precios promocionales vigentes.',defaults:{offer:'1'}},
};
const options=(values:string[])=>values.map(value=>({value,label:value}));
export function BrowseScreen({mode='catalogo'}:{mode?:string}) {
  const view=views[mode]??views.catalogo;
  const [filters,setFilters]=useState<Record<string,string>>(view.defaults??{});
  const [facets,setFacets]=useState<Facets>({categories:[],brands:[],colors:[],capacities:[]});
  const [result,setResult]=useState<Page<CommerceProduct>>();
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [filterDrawer,setFilterDrawer]=useState(false);
  const [ready,setReady]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const query=new URLSearchParams(location.search);
    const data={...view.defaults};
    for (const key of [...Object.keys(labels),'sort','page']) if(query.has(key))data[key]=query.get(key)??'';
    setFilters(data);setReady(true);
    api<Facets>('/catalog/facets').then(setFacets).catch(()=>{});
  },[view]);
  useEffect(()=>{
    if (!ready) return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      const values=Object.fromEntries(Object.entries(filters).filter(([,value])=>value.trim()));
      const url=new URLSearchParams({...values,size:'12'});
      for (const key of ['min','max']) if(url.has(key))url.set(key,String(Math.round(Number(url.get(key))*100)));
      const historyParams=new URLSearchParams(values);
      history.replaceState(null,'',location.pathname+(historyParams.size?'?'+historyParams.toString():''));
      setLoading(true);setError('');
      api<Page<CommerceProduct>>('/catalog/browse?'+url,{signal:controller.signal}).then(data=>{
        setResult(data);setLoading(false);
      }).catch(error=>{if(!controller.signal.aborted){setResult(undefined);setError(messageOf(error));setLoading(false);}});
    },170);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[filters,ready,retry]);
  function change(key:string,value:string) {setFilters(previous=>({...previous,...(key==='page'?{}:{page:'1'}),[key]:value}));}
  function go(page:number) {
    change('page',String(page));document.getElementById('catalog-title')?.scrollIntoView({block:'start'});
  }
  const select=(name:string,items:{value:string;label:string}[])=><label className="zy-field" key={name}>{labels[name]}
    <select className="zy-select" value={filters[name]??''} onChange={event=>change(name,event.target.value)}>
      <option value="">Todas las opciones</option>{items.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>;
  const controls=<div className="filter-controls">
    {select('category',facets.categories.length ? [
      ...facets.categories.map(item=>({value:item.id,label:item.name})),{value:'accesorios-todos',label:'Todos los accesorios'},
    ] : [])}
    {select('brand',options(facets.brands))}
    {select('condition',[{value:'new',label:'Nuevo'},{value:'used',label:'Seminuevo'},{value:'refurbished',label:'Reacondicionado'}])}
    {select('availability',[{value:'stock',label:'Disponible'},{value:'sold',label:'Agotado'}])}
    {facets.capacities.length>0&&select('capacity',options(facets.capacities))}
    {facets.colors.length>0&&select('color',options(facets.colors))}
    <fieldset className="filter-prices"><legend>Precio en soles</legend>{['min','max'].map(name=><label className="zy-field" key={name}>{labels[name]}<input min={0} max={1000000} type="number" inputMode="decimal" value={filters[name]??''} onChange={event=>change(name,event.target.value)}/></label>)}</fieldset>
    <label className="zy-check"><input type="checkbox" checked={filters.offer==='1'} onChange={event=>change('offer',event.target.checked?'1':'')}/>Precios con descuento</label>
    <label className="zy-check"><input type="checkbox" checked={filters.warranty==='1'} onChange={event=>change('warranty',event.target.checked?'1':'')}/>Con garantía registrada</label>
    <button className="shop-action secondary full" onClick={()=>setFilters({...view.defaults})}>Limpiar filtros</button>
  </div>;
  const filterChips=Object.entries(filters).filter(([key,value])=>labels[key]&&value);
  const format=(key:string,value:string)=>key==='condition'?conditionLabels[value as keyof typeof conditionLabels]??value:key==='category'?
    (value==='accesorios-todos'?'Accesorios':facets.categories.find(item=>item.id===value)?.name??value):
    key==='availability'?(value==='stock'?'Disponible':'Agotado'):value==='1'&&['offer','warranty'].includes(key)?'Sí':value;
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={[{label:view.title}]}/>
    <div className="catalog-intro"><div><h1 id="catalog-title">{view.title}</h1><p>{view.description}</p></div><Search size={56} aria-hidden="true"/></div>
    <div className="catalog-layout">
      <aside className="catalog-filter"><h2><SlidersHorizontal size={18}/> Filtros</h2>{controls}</aside>
      <section className="catalog-results" aria-label="Resultados del catálogo">
        <div className="catalog-toolbar">
          <label className="shop-inline-search"><Search size={19}/><input aria-label="Buscar en el catálogo" type="search" maxLength={100} value={filters.q??''} onChange={event=>change('q',event.target.value)} placeholder="Buscar en el catálogo"/></label>
          <button className="shop-action secondary mobile-filter" onClick={()=>setFilterDrawer(true)}><SlidersHorizontal size={17}/> Filtros</button>
          <label className="catalog-sort">Ordenar<select className="zy-select" value={filters.sort??'recent'} onChange={event=>change('sort',event.target.value)}>
            <option value="recent">Más recientes</option><option value="price-asc">Menor precio</option><option value="price-desc">Mayor precio</option><option value="name">Nombre</option>
          </select></label>
        </div>
        {!!filterChips.length&&<div className="filter-chips" aria-label="Filtros activos">{filterChips.map(([key,value])=><button key={key} type="button"
          onClick={()=>change(key,'')}>{labels[key]} · {format(key,value)}<X size={14}/></button>)}</div>}
        <p className="catalog-count" role="status">{loading?'Buscando productos…':result?result.total+(result.total===1?' producto':' productos'):''}</p>
        {error && <div className="shop-error" role="alert">{error}<button className="shop-action secondary" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></div>}
        {loading ? <LoadingTiles count={6}/> : result?.items.length ? <div className="product-grid catalog-grid">{result.items.map(product=><ProductCard key={product.id} product={product}/>)}</div> :
          !error&&<EmptyShop icon={Search} title="No encontramos coincidencias" copy="Prueba otro modelo o elimina algunos filtros." href="/catalogo/" action="Ver todo el catálogo"/>}
        {!!result&&result.pages>1&&<nav className="shop-pagination" aria-label="Páginas del catálogo">
          <button className="zy-icon-button" aria-label="Página anterior" disabled={result.page<=1} onClick={()=>go(result.page-1)}><ChevronLeft size={21}/></button>
          <span>Página {result.page} de {result.pages}</span>
          <button className="zy-icon-button" aria-label="Página siguiente" disabled={result.page>=result.pages} onClick={()=>go(result.page+1)}><ChevronRight size={21}/></button>
        </nav>}
      </section>
    </div>
    <Overlay open={filterDrawer} onClose={()=>setFilterDrawer(false)} title="Filtrar catálogo" placement="right">
      {controls}<button className="shop-action primary full" onClick={()=>setFilterDrawer(false)}>Ver {result?.total??0} resultados <ArrowRight size={16}/></button>
    </Overlay>
  </div>;
}

function VariantSelectors({product,variant,onChange}:{product:CommerceProduct;variant:Variant;onChange:(value:Variant)=>void}) {
  const fields=[['capacity','Capacidad'],['color','Color'],['condition','Condición']] as const;
  function select(field:'capacity'|'color'|'condition',value:string) {
    const match=product.variants.find(item=>item[field]===value&&fields.every(([key])=>key===field||item[key]===variant[key]))
      ??product.variants.find(item=>item[field]===value);
    if(match)onChange(match);
  }
  return <div className="variant-groups">{fields.map(([field,label])=>{
    const values=[...new Set(product.variants.map(item=>item[field]).filter(Boolean))];
    return values.length ? <fieldset key={field}><legend>{label}</legend><div>
      {values.map(value=><button key={value} className="variant-button" type="button" aria-pressed={variant[field]===value} onClick={()=>select(field,value)}>
        {field==='condition'?conditionLabels[value as Variant['condition']]:value}</button>)}</div></fieldset> : null;
  })}</div>;
}
export function ProductDetail({initial}:{initial?:string}) {
  const shop=useShop();
  const [id,setId]=useState(initial??'');
  const [product,setProduct]=useState<CommerceProduct>();
  const [related,setRelated]=useState<CommerceProduct[]>([]);
  const [selected,setSelected]=useState<Variant>();
  const [index,setIndex]=useState(0);
  const [zoom,setZoom]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    const query=new URLSearchParams(location.search);
    setId(initial??query.get('id')??query.get('producto')??'');
    if (!initial && !query.get('id') && !query.get('producto')) setError('Elige un producto del catálogo.');
  },[initial]);
  useEffect(()=>{
    if(!id)return;
    api<CommerceProduct>('/catalog/product/'+encodeURIComponent(id)).then(item=>{
      setProduct(item);setSelected(pick(item));document.title=(item.seoTitle||item.name)+' | ZYRO TECH IMPORT';
      document.querySelector('meta[name="description"]')?.setAttribute('content',item.seoDescription||item.description.slice(0,160));
      document.querySelector('meta[property="og:title"]')?.setAttribute('content',document.title);
      if(item.photos[0])document.querySelector('meta[property="og:image"]')?.setAttribute('content',new URL(productPhoto(item.photos[0]),location.origin).href);
      const link=document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if(link)link.href=new URL(productPath(item.id),location.origin).href;
      const query=new URLSearchParams({size:'5',category:item.category??''});
      api<Page<CommerceProduct>>('/catalog/browse?'+query).then(page=>setRelated(page.items.filter(value=>value.id!==item.id).slice(0,4))).catch(()=>{});
    }).catch(error=>setError(messageOf(error)));
  },[id]);
  if(error) return <div className="shop-frame shop-inner"><EmptyShop title="Producto no disponible" copy={error}/></div>;
  if(!product||!selected) return <div className="shop-frame shop-inner"><LoadingTiles count={2}/></div>;
  const hero=product.photos[index];
  const wa=shop.settings?.whatsapp ? clickToChat(shop.settings.whatsapp,commercialMessage('availability',
    {...selected,name:product.name,url:new URL(productPath(product.id),location.origin).href})) : null;
  const favorite=shop.saved.favorites.includes(product.id);
  const compare=shop.saved.comparison.includes(product.id);
  const add=()=>shop.add(product,selected);
  const advertised=selected.offerPriceCents??selected.priceCents;
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={[{label:'Catálogo',href:'/catalogo/'},{label:product.name}]}/>
    <div className="detail-shell">
      <div className="detail-gallery">
        <button className="detail-main-image" disabled={!hero} onClick={()=>setZoom(true)} aria-label="Ampliar fotografía">
          {hero?<img src={productPhoto(hero)} alt={shop.content.demo?'Imagen referencial de '+product.name:product.name} width="640" height="640"/>:<Package size={60}/>}
          {hero&&<span><ZoomIn size={21}/>Ampliar</span>}
        </button>
        {product.photos.length>1&&<div className="detail-thumbs" aria-label="Galería">{product.photos.map((id,position)=><button key={id} type="button"
          aria-label={'Ver foto '+(position+1)} aria-pressed={index===position} onClick={()=>setIndex(position)}><img src={productPhoto(id)} alt="" width="76" height="76"/></button>)}</div>}
        {shop.content.demo&&<small>Imágenes referenciales generadas para el catálogo DEMO.</small>}
      </div>
      <section className="detail-copy">
        <div className="product-overline"><span>{product.brandName}</span>{shop.content.demo&&<span className="demo-label">DEMO</span>}</div>
        <h1>{product.name}</h1><p className="detail-description">{product.description}</p>
        <div className="detail-price">{pen(advertised)} {selected.regularPrice>advertised&&<del>{pen(selected.regularPrice)}</del>}</div>
        <p className="product-stock" data-stock={selected.stock>0}>{stockLabel(selected.stock)} <span>· {selected.sku}</span></p>
        <VariantSelectors product={product} variant={selected} onChange={setSelected}/>
        <div className="detail-actions">
          <button className="shop-action primary" disabled={!selected.stock} onClick={add}><ShoppingBag size={19}/> Agregar al carrito</button>
          <button className="shop-action secondary" disabled={!selected.stock} onClick={()=>shop.buyNow([{product,variant:selected,quantity:1}])}>Comprar ahora <ArrowRight size={17}/></button>
          {wa&&<a className="shop-action secondary" href={wa} target="_blank" rel="noreferrer"><MessageCircle size={19}/> Consultar por WhatsApp</a>}
        </div>
        <div className="detail-secondary">
          <button className="shop-action quiet" aria-pressed={favorite} onClick={()=>shop.toggle('favorites',product.id)}><Heart size={17}/>{favorite?'Guardado':'Favoritos'}</button>
          <button className="shop-action quiet" aria-pressed={compare} onClick={()=>shop.toggle('comparison',product.id)}><GitCompareArrows size={17}/>{compare?'En comparación':'Comparar'}</button>
          <button className="shop-action quiet" onClick={async()=>{
            const url=new URL(productPath(product.id),location.origin).href;
            try {if(navigator.share)await navigator.share({title:product.name,url});else {await navigator.clipboard.writeText(url);shop.setNotice('Enlace copiado');}}
            catch { /* A cancelled native share needs no feedback. */ }
          }}><Share2 size={17}/>Compartir</button>
        </div>
        {product.warranty&&<div className="detail-warranty"><ShieldCheck size={22}/><div><strong>Garantía</strong><p>{product.warranty}</p></div></div>}
      </section>
    </div>
    <section className="detail-information">
      <div><h2><Box size={22}/> Especificaciones</h2><p>{product.specifications}</p></div>
      {product.compatibility&&<div><h2><CircleHelp size={22}/> Compatibilidad</h2><p>{product.compatibility}</p></div>}
      {selected.condition!=='new'&&<div className="detail-condition"><h2><BatteryCharging size={22}/> Estado del equipo</h2>
        <p>{selected.battery===null?'Salud de batería por confirmar.':'Salud de batería · '+selected.battery+'%'}</p>
        {selected.battery!==null&&<progress max={100} value={selected.battery} aria-label="Salud de batería"/>}
        {selected.notes&&<dl className="detail-unit-notes">{([['aesthetic','Condición estética'],['functional','Estado funcional'],
          ['included','Accesorios incluidos'],['history','Historial conocido']] as const).filter(([key])=>selected.notes?.[key]).map(([key,label])=>
            <div key={key}><dt>{label}</dt><dd>{selected.notes?.[key]}</dd></div>)}</dl>}
        {shop.content.demo&&<p>Datos de condición de demostración.</p>}</div>}
    </section>
    {!!related.length&&<section className="shop-section"><div className="section-heading"><h2>También te puede interesar</h2><a href="/catalogo/">Ver catálogo <ArrowUpRight size={17}/></a></div>
      <div className="product-grid">{related.map(item=><ProductCard key={item.id} product={item} compact/>)}</div>
    </section>}
    <div className="sticky-buy"><div><strong>{pen(advertised)}</strong><small>{stockLabel(selected.stock)}</small></div>
      <button className="shop-action primary" disabled={!selected.stock} onClick={add}><ShoppingBag size={17}/>Agregar</button></div>
    <Overlay open={zoom} onClose={()=>setZoom(false)} title={'Galería de '+product.name}>
      {hero&&<img className="detail-zoom" src={productPhoto(hero)} alt={shop.content.demo?'Imagen referencial DEMO':product.name}/>}
      {product.photos.length>1&&<div className="detail-zoom-nav"><button className="zy-icon-button" aria-label="Foto anterior" onClick={()=>setIndex((index+product.photos.length-1)%product.photos.length)}><ArrowLeft size={20}/></button>
        <span>{index+1} / {product.photos.length}</span><button className="zy-icon-button" aria-label="Foto siguiente" onClick={()=>setIndex((index+1)%product.photos.length)}><ArrowRight size={20}/></button></div>}
    </Overlay>
  </div>;
}

export function SavedScreen({comparison=false}:{comparison?:boolean}) {
  const {saved,toggle}=useShop();
  const ids=comparison?saved.comparison:saved.favorites;
  const key=ids.join(',');
  const [products,setProducts]=useState<CommerceProduct[]>([]);
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    let current=true;
    if(!key){setProducts([]);setLoading(false);return;}
    setLoading(true);
    Promise.allSettled(key.split(',').map(id=>api<CommerceProduct>('/catalog/product/'+encodeURIComponent(id)))).then(results=>{
      if(!current)return;
      setProducts(results.flatMap(value=>value.status==='fulfilled'?[value.value]:[]));setLoading(false);
    });
    return ()=>{current=false;};
  },[key]);
  const title=comparison?'Comparador':'Favoritos';
  const rows=[
    ['Precio',(item:Variant)=>pen(item.priceCents)],['Condición',(item:Variant)=>conditionLabels[item.condition]],
    ['Capacidad',(item:Variant)=>item.capacity],['Color',(item:Variant)=>item.color],['Disponibilidad',(item:Variant)=>stockLabel(item.stock)],
    ['Batería',(item:Variant)=>item.battery===null?'—':item.battery+'%'],
  ] as const;
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={[{label:title}]}/><div className="catalog-intro"><div><h1>{title}</h1><p>{comparison?'Revisa hasta tres equipos lado a lado.':'Encuentra los productos que guardaste en este navegador.'}</p></div></div>
    {loading ? <LoadingTiles count={3}/> : !products.length ? <EmptyShop icon={comparison?GitCompareArrows:Heart} title={comparison?'Elige equipos para comparar':'Aún no tienes favoritos'}
      copy={comparison?'Usa el botón de comparación en una tarjeta del catálogo.':'Guarda los productos que te interesan desde su tarjeta o ficha.'}/> :
      comparison ? <div className="comparison-scroll" tabIndex={0} role="region" aria-label="Comparación de equipos"><table>
        <thead><tr><th scope="col">Equipo</th>{products.map(product=><th key={product.id} scope="col">
          {product.photos[0]&&<img src={productPhoto(product.photos[0])} alt="" width="110" height="110"/>}<a href={productPath(product.id)}>{product.name} <ArrowUpRight size={14}/></a>
          <button className="zy-icon-button" aria-label={'Quitar '+product.name} onClick={()=>toggle('comparison',product.id)}><X size={15}/></button></th>)}</tr></thead>
        <tbody>{rows.map(([label,show])=><tr key={label}><th scope="row">{label}</th>{products.map(product=>{
          const item=pick(product);return <td key={product.id}>{item?show(item)||'—':'—'}</td>;
        })}</tr>)}</tbody>
      </table></div> : <div className="product-grid">{products.map(product=><ProductCard key={product.id} product={product}/>)}</div>}
  </div>;
}
