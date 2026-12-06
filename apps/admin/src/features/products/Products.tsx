import { useEffect, useState, type FormEvent } from 'react';
import { conditionLabels, fieldErrors, pen, productSchema, productPhoto, type Page, type ProductInput } from '@zyro/domain';
import { ArrowRight, Boxes, ChevronLeft, ChevronRight, Eye, Image, Overlay, Plus, Search, api, ApiError, Button, Feedback, Field, FormErrors, messageOf, PhotoInput, useFormErrors } from '@zyro/ui';

type Variant = ProductInput['variants'][number];
type Saved = Omit<ProductInput,'photoIds'|'publish'|'variants'> & {id:string; revision:number; published:number; photos:string[];
  variants:(Variant & {regularPrice:number;id:string})[]};
type Entry = {id:string; name:string};
type Lookups = {categories:Entry[];brands:Entry[];models:(Entry & {brand_id:string})[]};
const blank = ():ProductInput => ({name:'',category:'',brand:null,model:null,description:'',warranty:'',specifications:'',compatibility:'',seoTitle:'',seoDescription:'',photoIds:[],variants:[],publish:false});
const newVariant = ():Variant => ({sku:'',capacity:'',color:'',condition:'new',priceCents:0,salePriceCents:null,saleUntil:null,stock:0,battery:null,notes:{aesthetic:'',functional:'',included:'',history:''}});
const limaInput = (iso:string|null) => iso ? new Date(Date.parse(iso)-5*3_600_000).toISOString().slice(0,16) : '';
const toIso = (value:string) => value ? new Date(value + '-05:00').toISOString() : null;
const textFields = [['description','Descripción'],['warranty','Garantía'],['specifications','Especificaciones'],['compatibility','Compatibilidad']] as const;

export function Products({create=false,initialId}:{create?:boolean;initialId?:string}) {
  const [products,setProducts] = useState<Saved[]>();
  const [lookups,setLookups] = useState<Lookups>({categories:[],brands:[],models:[]});
  const [selected,setSelected] = useState<Saved>();
  const [id,setId] = useState('');
  const [product,setProduct] = useState<ProductInput>(blank);
  const [photos,setPhotos] = useState<File[]>([]);
  const [photoError,setPhotoError] = useState('');
  const [name,setName] = useState('');
  const [modelBrand,setModelBrand] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [page,setPage]=useState(1);
  const [pageInfo,setPageInfo]=useState({total:0,pages:0});
  const [query,setQuery]=useState('');
  const [search,setSearch]=useState('');
  const [panel,setPanel]=useState<'general'|'inventory'|'media'>('general');
  const [confirm,setConfirm]=useState(false);
  const [preview,setPreview]=useState(false);
  const [categories,setCategories]=useState(false);
  const [categoryName,setCategoryName]=useState('');
  const form = useFormErrors();
  async function load() {
    setError('');
    try {
      const [products,lookups] = await Promise.all([api<Page<Saved>>('/admin/catalog/browse?size=12&page='+page+'&q='+encodeURIComponent(query)),api<Lookups>('/admin/catalog/lookups')]);
      setProducts(products.items);setLookups(lookups);setPageInfo({total:products.total,pages:products.pages});
    } catch(error) {setError(messageOf(error));}
  }
  useEffect(() => {void load();},[page,query]);
  useEffect(()=>{if(create)edit();},[create]);
  useEffect(()=>{
    if(!initialId)return;
    const controller=new AbortController();
    api<Saved>('/admin/catalog/product/'+encodeURIComponent(initialId),{signal:controller.signal})
      .then(value=>edit(value)).catch(error=>{if(!controller.signal.aborted)setError(messageOf(error));});
    return()=>controller.abort();
  },[initialId]);
  function edit(entry?:Saved) {
    setSelected(entry);setId(entry?.id ?? crypto.randomUUID());
    setProduct(entry ? {...entry,photoIds:entry.photos,publish:!!entry.published,variants:entry.variants.map(item => ({...item,priceCents:item.regularPrice}))} : blank());
    setPhotos([]);setPhotoError('');form.setErrors({});setPanel('general');
    requestAnimationFrame(()=>document.getElementById('product-editor')?.scrollIntoView({block:'start',behavior:'instant'}));
  }
  function showErrors(errors:Record<string,string>) {
    const first=Object.keys(errors)[0]??'';
    setPanel(first.startsWith('product.variants')?'inventory':first==='product.photoIds'?'media':'general');
    setConfirm(false);form.show(errors);
  }
  function change<K extends keyof ProductInput>(key:K,value:ProductInput[K]) {
    setProduct(previous => ({...previous,[key]:value}));form.clear('product.' + key);
  }
  function variant<K extends keyof Variant>(index:number,key:K,value:Variant[K]) {
    setProduct(previous => ({...previous,variants:previous.variants.map((item,position) => index === position ? {...item,[key]:value} : item)}));
    form.clear('product.variants.' + index + '.' + key);
  }
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const trigger = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const publish = trigger?.value === 'publish';
    let input = {...product,publish};
    if (photos.length) {
      const check = productSchema.safeParse({...input,publish:false});
      if (!check.success) {showErrors(Object.fromEntries(Object.entries(fieldErrors(check.error)).map(([key,error]) => ['product.'+key,error])));return;}
    } else {
      const check = productSchema.safeParse(input);
      if (!check.success) {showErrors(Object.fromEntries(Object.entries(fieldErrors(check.error)).map(([key,error]) => ['product.'+key,error])));return;}
    }
    if (photoError) {showErrors({'product.photoIds':photoError});return;}
    setBusy(true);setError('');setNotice('');form.setErrors({});
    try {
      if (photos.length) {
        const upload = new FormData(); upload.append('photos',photos[0]);
        const photo = await api<{id:string}>('/admin/catalog/photos',{method:'POST',data:upload});
        input = {...input,photoIds:[...input.photoIds,photo.id]};setProduct(input);setPhotos([]);
      }
      const saved = await api<Saved>('/admin/catalog/' + id,{method:'PUT',data:{product:input,revision:selected?.revision ?? 0}});
      edit(saved);setConfirm(false);setNotice(publish ? 'Producto publicado.' : 'Borrador guardado.');
      await load();
    } catch(error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) showErrors(error.fields);
      else setError(messageOf(error));
    } finally {setBusy(false);}
  }
  return <div className="admin-stack">
    {error && <Feedback kind="error">{error} <button className="zy-text-button" onClick={load}>Recargar datos</button></Feedback>}
    {notice && <Feedback kind="success">{notice}</Feedback>}
    <article className="admin-card"><div className="admin-heading"><div><h2>Productos</h2><p>{pageInfo.total} registros del catálogo</p></div><div className="admin-actions">
      <Button variant="glow" onClick={()=>setCategories(true)}>Marcas y categorías</Button><Button onClick={() => edit()}><Plus size={17}/> Nuevo producto</Button></div></div>
      <form className="admin-search-row" onSubmit={event=>{event.preventDefault();setPage(1);setQuery(search.trim());}}>
        <label className="zy-field"><span>Filtrar catálogo</span><input aria-label="Buscar un producto del catálogo" type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
        <Button variant="glow" type="submit"><Search size={16}/>Buscar</Button>
      </form>
      {!products ? <p role="status">Cargando catálogo…</p> : products.length === 0 ? <p>El catálogo todavía está vacío.</p> :
        <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Producto</th><th>Estado</th><th>Variantes</th><th>Unidades</th><th>Acción</th></tr></thead>
          <tbody>{products.map(item=><tr key={item.id}><td><div className="admin-product-name">
            {item.published&&item.photos[0]?<img src={productPhoto(item.photos[0])} alt="" width="42" height="42"/>:<Boxes size={21}/>}
            <strong>{item.name||'Borrador sin nombre'}</strong></div></td><td><span className="admin-chip">{item.published?'Publicado':'Borrador'}</span></td>
            <td>{item.variants.length}</td><td>{item.variants.reduce((sum,variant)=>sum+variant.stock,0)}</td>
            <td><button className="admin-link-button" onClick={()=>edit(item)}>Editar <ArrowRight size={15}/></button></td></tr>)}</tbody></table></div>}
      {pageInfo.pages>1&&<div className="admin-pagination"><button className="zy-icon-button" aria-label="Página anterior de productos" disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={19}/></button>
        <span>Página {page} de {pageInfo.pages}</span><button className="zy-icon-button" aria-label="Página siguiente de productos" disabled={page>=pageInfo.pages} onClick={()=>setPage(page+1)}><ChevronRight size={19}/></button></div>}
    </article>
    <Overlay open={categories} onClose={()=>setCategories(false)} title="Marcas, modelos y categorías" placement="right">
      <h3>Marcas y modelos</h3>
      <form className="zy-form" onSubmit={async event => {
        event.preventDefault();setError('');setNotice('');
        try {await api('/admin/catalog/lookups',{ method:'POST',data:{name,brand:modelBrand || undefined} });setName('');await load();setNotice(modelBrand ? 'Modelo registrado.' : 'Marca registrada.');}
        catch(error) {setError(messageOf(error));}
      }}>
        <div className="zy-form-grid"><Field name="lookup-name" label="Nombre de marca o modelo" value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={80}/>
          <label className="zy-field zy-label">Tipo de registro<select className="zy-select" value={modelBrand} onChange={event => setModelBrand(event.target.value)}>
            <option value="">Nueva marca</option>{lookups.brands.map(brand => <option key={brand.id} value={brand.id}>Modelo de {brand.name}</option>)}</select></label></div>
        <div><Button variant="glow" type="submit">Agregar</Button></div></form>
      <h3>Nueva categoría</h3>
      <form className="zy-form" onSubmit={async event=>{
        event.preventDefault();setError('');setNotice('');
        const id=categoryName.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
        try {await api('/admin/catalog/categories',{method:'POST',data:{id,name:categoryName}});setCategoryName('');await load();setNotice('Categoría registrada.');setCategories(false);}
        catch(error){setError(messageOf(error));}
      }}><Field name="category-name" label="Nombre de la categoría" required minLength={2} maxLength={40} value={categoryName} onChange={event=>setCategoryName(event.target.value)}/>
        <div><Button type="submit" variant="glow">Crear categoría</Button></div></form>
      {error&&<Feedback kind="error">{error}</Feedback>}
    </Overlay>
    {id && <article className="admin-card" id="product-editor"><div className="admin-heading"><h2>{selected?.name || 'Nuevo producto'}</h2>
      <div className="admin-actions"><Button variant="glow" onClick={()=>setPreview(true)}><Eye size={17}/>Vista previa</Button>
      {selected&&<><a className="admin-link-button" href={'/promociones?crear=1&producto='+selected.id}>Aplicar descuento</a><a className="admin-link-button" href={'/cupones?crear=1&producto='+selected.id}>Crear cupón</a></>}</div></div>
      <div className="admin-segmented editor-tabs" aria-label="Secciones de la ficha">
        {([['general','Información'],['inventory','Variantes y stock'],['media','Fotos']] as const).map(([value,label])=>
          <button type="button" key={value} aria-pressed={panel===value} onClick={()=>setPanel(value)}>{label}</button>)}
      </div>
      <form id="product-form" className="zy-form" noValidate onSubmit={save}><FormErrors errors={form.errors}/>
        <div className="editor-pane zy-form" hidden={panel!=='general'}>
        <Field name="product.name" label="Nombre del producto" value={product.name} error={form.errors['product.name']} onChange={event => change('name',event.target.value)}/>
        <div className="zy-form-grid">
          <label className="zy-field zy-label">Categoría<select id="product.category" className="zy-select" value={product.category} onChange={event => change('category',event.target.value)}>
            <option value="">Selecciona</option>{lookups.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="zy-field zy-label">Marca<select id="product.brand" className="zy-select" value={product.brand ?? ''} onChange={event => {
            setProduct({...product,brand:event.target.value || null,model:null});form.clear('product.brand');
          }}><option value="">Selecciona</option>{lookups.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="zy-field zy-label">Modelo<select id="product.model" className="zy-select" value={product.model ?? ''} onChange={event => change('model',event.target.value || null)}>
            <option value="">Selecciona</option>{lookups.models.filter(model => model.brand_id === product.brand).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        </div>
        {textFields.map(([key,label]) => <Field multiline key={key} name={'product.'+key} label={label} value={product[key]}
          error={form.errors['product.'+key]} onChange={event => change(key,event.target.value)}/>)}
        <details><summary>Configuración SEO</summary><div className="zy-form-grid">
          <Field name="product.seoTitle" label="Título SEO" value={product.seoTitle} maxLength={70} onChange={event=>change('seoTitle',event.target.value)}/>
          <Field name="product.seoDescription" label="Descripción SEO" value={product.seoDescription} maxLength={160} onChange={event=>change('seoDescription',event.target.value)}/>
        </div></details>
        </div>
        <div className="editor-pane zy-form" hidden={panel!=='media'}>
        {!!product.photoIds.length && <ul className="admin-list">{product.photoIds.map((photo,index) => <li key={photo} draggable
          onDragStart={event=>event.dataTransfer.setData('text/plain',photo)} onDragOver={event=>event.preventDefault()} onDrop={event=>{
            event.preventDefault();const picked=event.dataTransfer.getData('text/plain');
            if(picked===photo||!product.photoIds.includes(picked))return;
            const next=product.photoIds.filter(id=>id!==picked);next.splice(index,0,picked);change('photoIds',next);
          }}>
          <span className="admin-product-name">{selected?.published?<img src={productPhoto(photo)} width="54" height="54" alt=""/>:<Image size={20}/>}Foto {index+1}</span>
          <div className="admin-actions">
            <button className="admin-link-button" disabled={index===0} type="button" onClick={()=>{
              const next=product.photoIds.filter(id=>id!==photo);next.splice(index-1,0,photo);change('photoIds',next);
            }}>Subir foto</button>
            <button className="admin-link-button" type="button" onClick={() => change('photoIds',product.photoIds.filter(id => id !== photo))}>Quitar foto {index+1}</button>
          </div>
        </li>)}</ul>}
        {product.photoIds.length < 6 && <PhotoInput id="product.photoIds" max={1} files={photos} error={photoError || form.errors['product.photoIds']}
          onChange={(files,error) => {setPhotos(files);setPhotoError(error);if (!error) form.clear('product.photoIds');}}/>}
        </div>
        <div className="editor-pane" hidden={panel!=='inventory'}>
        <fieldset id="product.variants" tabIndex={-1}><legend>Variantes</legend>
          {product.variants.map((item,index) => {
            const field = 'product.variants.' + index + '.';
            return <div className="admin-variant" key={item.id ?? index}>
              <h3>Variante {index+1}</h3><div className="zy-form-grid">
                <Field name={field+'sku'} label="SKU" value={item.sku} error={form.errors[field+'sku']} onChange={event => variant(index,'sku',event.target.value)}/>
                <Field name={field+'capacity'} label="Capacidad" value={item.capacity} error={form.errors[field+'capacity']} onChange={event => variant(index,'capacity',event.target.value)}/>
                <Field name={field+'color'} label="Color" value={item.color} error={form.errors[field+'color']} onChange={event => variant(index,'color',event.target.value)}/>
                <label className="zy-field zy-label">Condición<select className="zy-select" value={item.condition}
                  onChange={event => variant(index,'condition',event.target.value as Variant['condition'])}>
                  {Object.entries(conditionLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <Field name={field+'priceCents'} label="Precio en céntimos" hint={pen(item.priceCents)} type="number" min={0} value={item.priceCents}
                  error={form.errors[field+'priceCents']} onChange={event => variant(index,'priceCents',Number(event.target.value))}/>
                <Field name={field+'salePriceCents'} label="Oferta en céntimos" type="number" min={0} value={item.salePriceCents ?? ''} error={form.errors[field+'salePriceCents']}
                  onChange={event => variant(index,'salePriceCents',event.target.value === '' ? null : Number(event.target.value))}/>
                <Field name={field+'saleUntil'} label="Oferta hasta (hora de Lima)" type="datetime-local" value={limaInput(item.saleUntil)}
                  onChange={event => variant(index,'saleUntil',toIso(event.target.value))}/>
                <Field name={field+'battery'} label="Salud de batería (%)" type="number" min={0} max={100} value={item.battery ?? ''} error={form.errors[field+'battery']}
                  onChange={event => variant(index,'battery',event.target.value === '' ? null : Number(event.target.value))}/>
                <Field name={field+'stock'} label="Stock" type="number" min={0} value={item.stock} error={form.errors[field+'stock']}
                  onChange={event => variant(index,'stock',Number(event.target.value))}/>
              </div>
              {item.condition!=='new'&&<div className="zy-form-grid">
                {([['aesthetic','Condición estética'],['functional','Estado funcional'],['included','Accesorios incluidos'],['history','Historial conocido']] as const)
                  .map(([key,label])=><Field key={key} name={field+'notes.'+key} label={label} value={item.notes[key]} maxLength={key==='history'?420:240}
                    onChange={event=>variant(index,'notes',{...item.notes,[key]:event.target.value})}/>)}
              </div>}
              <div className="admin-actions">
                {item.id && <Button type="button" variant="glow" loading={busy} onClick={async () => {
                  const before = selected?.variants.find(candidate => candidate.id === item.id)?.stock;
                  setBusy(true);setError('');setNotice('');
                  try {
                    await api('/admin/catalog/stock/' + item.id,{method:'PUT',data:{stock:item.stock,previous:before}});
                    setSelected(previous => previous && {...previous,variants:previous.variants.map(variant => variant.id === item.id ? {...variant,stock:item.stock} : variant)});
                    await load();setNotice('Stock actualizado.');
                  } catch (error) {setError(messageOf(error));} finally {setBusy(false);}
                }}>Actualizar stock</Button>}
                <button type="button" className="zy-text-button" onClick={() => change('variants',product.variants.filter((_,position) => index !== position))}>Retirar variante {index+1}</button>
              </div></div>;
          })}
          <button type="button" className="zy-text-button" disabled={product.variants.length >= 12} onClick={() => change('variants',[...product.variants,newVariant()])}>Agregar variante</button>
        </fieldset>
        </div>
        <div className="admin-actions"><Button type="submit" value="draft" variant="glow" loading={busy}>{selected?.published ? 'Retirar a borrador' : 'Guardar borrador'}</Button>
          <Button type="button" loading={busy} onClick={()=>setConfirm(true)}>Publicar producto</Button></div>
      </form>
    </article>}
    <Overlay open={confirm} onClose={()=>setConfirm(false)} title="Publicar producto">
      <p>La ficha y sus variantes quedarán visibles en la tienda de este entorno si superan las validaciones.</p>
      <div className="admin-actions"><Button variant="glow" onClick={()=>setConfirm(false)}>Cancelar</Button>
        <Button type="submit" form="product-form" value="publish" loading={busy}>Confirmar publicación</Button></div>
    </Overlay>
    <Overlay open={preview} onClose={()=>setPreview(false)} title="Vista previa de la ficha">
      <div className="admin-preview-product">
        {selected?.published&&product.photoIds[0]?<img src={productPhoto(product.photoIds[0])} alt="" width="250" height="250"/>:<Image size={54}/>}
        <div><h3>{product.name||'Nombre del producto'}</h3><p>{product.description}</p>
          {product.variants[0]&&<><strong>{pen(product.variants[0].priceCents)}</strong><p>{conditionLabels[product.variants[0].condition]} · {product.variants[0].stock} unidades</p></>}
          <p>{product.warranty}</p></div>
      </div>
    </Overlay>
  </div>;
}
