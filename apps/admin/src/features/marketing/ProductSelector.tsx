import { useEffect, useState } from 'react';
import { conditionLabels, pen, productPhoto, type CommerceProduct, type Page } from '@zyro/domain';
import { ArrowLeft, ArrowRight, Boxes, Button, Grid3X3, List, LoadingTiles, api, messageOf } from '@zyro/ui';

type Choice={variantId:string;quantity:number};
export function ProductSelector({selected,onChange,label='Selección de variantes'}:{selected:Choice[];onChange:(items:Choice[])=>void;label?:string}) {
  const [q,setQ]=useState('');
  const [category,setCategory]=useState('');
  const [brand,setBrand]=useState('');
  const [condition,setCondition]=useState('');
  const [layout,setLayout]=useState<'grid'|'list'>('list');
  const [page,setPage]=useState(1);
  const [data,setData]=useState<Page<CommerceProduct>>();
  const [lookups,setLookups]=useState<{categories:{id:string;name:string}[];brands:{id:string;name:string}[]}>();
  const [error,setError]=useState('');
  const search=new URLSearchParams({q,category,brand,condition,size:'6'}).toString();
  useEffect(()=>{api<typeof lookups>('/admin/catalog/lookups').then(setLookups).catch(()=>{});},[]);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>api<Page<CommerceProduct>>('/admin/catalog/browse?'+search+'&page='+page,{signal:controller.signal})
      .then(result=>{setData(result);setError('');}).catch(error=>{if(!controller.signal.aborted)setError(messageOf(error));}),180);
    return()=>{controller.abort();clearTimeout(timer);};
  },[search,page]);
  function toggle(id:string,checked:boolean) {
    onChange(checked?[...selected,{variantId:id,quantity:1}]:selected.filter(item=>item.variantId!==id));
  }
  async function selectAll() {
    try {
      const params=new URLSearchParams(search);params.set('size','48');
      const first=await api<Page<CommerceProduct>>('/admin/catalog/browse?'+params);
      if(first.total>150){setError('Acota la búsqueda a 150 productos para seleccionar todos. Para catálogos grandes usa filtros por categoría o marca.');return;}
      const pages=await Promise.all(Array.from({length:Math.max(0,first.pages-1)},(_,index)=>api<Page<CommerceProduct>>('/admin/catalog/browse?'+params+'&page='+(index+2))));
      const ids=[first,...pages].flatMap(value=>value.items.flatMap(item=>item.variants.filter(v=>!condition||v.condition===condition).map(v=>({variantId:v.id,quantity:1}))));
      const merged=[...new Map([...ids,...selected].map(item=>[item.variantId,item])).values()];
      if(merged.length>150){setError('La selección contiene más de 150 variantes. Usa un filtro amplio como condición, marca o categoría.');return;}
      setError('');onChange(merged);
    }catch(error){setError(messageOf(error));}
  }
  return <div className="marketing-selector">
    <div className="admin-heading"><h3>{label}</h3><span className="admin-chip">{selected.length} seleccionadas</span></div>
    <div className="marketing-fields">
      <label className="zy-field">Buscar producto<input type="search" value={q} onChange={event=>{setQ(event.target.value);setPage(1);}}/></label>
      <label className="zy-field">Categoría<select className="zy-select" value={category} onChange={event=>{setCategory(event.target.value);setPage(1);}}><option value="">Todas</option>{lookups?.categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="zy-field">Marca<select className="zy-select" value={brand} onChange={event=>{setBrand(event.target.value);setPage(1);}}><option value="">Todas</option>{lookups?.brands.map(item=><option key={item.id}>{item.name}</option>)}</select></label>
      <label className="zy-field">Condición<select className="zy-select" value={condition} onChange={event=>{setCondition(event.target.value);setPage(1);}}><option value="">Todas</option>{Object.entries(conditionLabels).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    <div className="admin-actions marketing-selector-actions"><Button variant="glow" onClick={selectAll} disabled={!data?.total}>Seleccionar todos los resultados</Button>
      <button className="admin-link-button" disabled={!selected.length} onClick={()=>onChange([])}>Limpiar selección</button>
      <button type="button" className="zy-icon-button" aria-label="Cuadrícula" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}><Grid3X3 size={18}/></button>
      <button type="button" className="zy-icon-button" aria-label="Lista" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List size={18}/></button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {!data?<LoadingTiles count={1}/>:!data.items.length?<p>No encontramos productos para estos filtros.</p>:<div className="marketing-product-list" data-layout={layout}>
      {data.items.map(item=><section key={item.id}>
        <div className="marketing-product-head">{item.photos[0]&&item.published?<img src={productPhoto(item.photos[0])} alt="" width="44" height="44" loading="lazy"/>:<Boxes size={25}/>}
          <div><strong>{item.name}</strong><small>{[item.brandName,item.categoryName].filter(Boolean).join(' · ')}</small></div></div>
        {item.variants.filter(v=>!condition||condition===v.condition).map(variant=>{
          const picked=selected.find(line=>line.variantId===variant.id);
          return <div className="marketing-variant" key={variant.id}><label className="zy-check"><input type="checkbox" checked={!!picked} onChange={event=>toggle(variant.id,event.target.checked)}/>
            <span>{[variant.capacity,variant.color,conditionLabels[variant.condition]].filter(Boolean).join(' · ')}<small>{variant.sku} · {pen(variant.priceCents)} · {variant.stock} en stock</small></span></label>
            {picked&&<input type="number" aria-label={'Cantidad '+variant.sku} min={1} max={20} value={picked.quantity} onChange={event=>onChange(selected.map(line=>line.variantId===variant.id?{...line,quantity:Math.max(1,Math.min(20,Number(event.target.value)))}:line))}/>}
          </div>;
        })}
      </section>)}
    </div>}
    {!!data?.pages&&<div className="admin-actions marketing-selector-actions"><Button variant="glow" disabled={page<=1} onClick={()=>setPage(page-1)}><ArrowLeft size={16}/>Anterior</Button>
      <span>Página {page} de {data.pages}</span><Button variant="glow" disabled={page>=data.pages} onClick={()=>setPage(page+1)}>Siguiente<ArrowRight size={16}/></Button></div>}
  </div>;
}
