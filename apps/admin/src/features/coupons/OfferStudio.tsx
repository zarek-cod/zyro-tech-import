import { useEffect, useState } from 'react';
import { measures, newOffer, offerLabels, offerSchema, phase, phases, type Offer, type OfferInput, type Usage } from '@zyro/campaigns';
import { limaInstant, useServerClock } from '@zyro/campaigns/clock';
import { conditionLabels, pen } from '@zyro/domain';
import { ArrowRight, Button, Copy, Download, Field, Feedback, LoadingTiles, Overlay, Plus, Tags, api } from '@zyro/ui';
import { ProductSelector } from '../marketing/ProductSelector';
import { exportCsv, LimaField, StudioErrors, useMarket } from '../marketing/shared';

const methods={percentage:'Porcentaje',fixed:'Importe fijo',price:'Precio promocional',tier:'Escalonado',buyget:'Compra y recibe'};
const weekday=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const schedule=(value:number|null)=>value===null?'':String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
const minutes=(value:string)=>value?Number(value.slice(0,2))*60+Number(value.slice(3)):null;
const labels=['Regla','Calendario','Productos','Límites','Simulador'] as const;
type Tab=typeof labels[number];
const blankUsage:Usage={count:0,units:0,value:0,phone:0,period:0,released:0,reserved:0,consumed:0,expired:0};
type Sim={summary:number;discount:number;total:number;rejected:{message:string}[];progress?:{current:number;goal:number;message:string}};

function NumberField({label,value,onChange,scale=1,min=0,max=1_000_000}:{label:string;value:number|null;onChange:(value:number|null)=>void;scale?:number;min?:number;max?:number}) {
  return <label className="zy-field">{label}<input type="number" min={min} max={max} step={scale===100?.01:1} value={value===null?'':value/scale}
    onChange={event=>onChange(event.target.value===''?null:Math.round(Number(event.target.value)*scale))}/></label>;
}
function ScopeFilters({scope,onChange}:{scope:Offer['include'];onChange:(scope:Offer['include'])=>void}) {
  const [lookups,setLookups]=useState<{categories:{id:string;name:string}[];brands:{id:string;name:string}[]}>();
  useEffect(()=>{api<typeof lookups>('/admin/catalog/lookups').then(setLookups).catch(()=>{});},[]);
  return <div className="marketing-fields">{(['categories','brands'] as const).map(key=><label className="zy-field" key={key}>{key==='categories'?'Categorías':'Marcas'}
    <select className="zy-select" multiple size={4} value={scope[key]} onChange={event=>onChange({...scope,[key]:Array.from(event.target.selectedOptions).map(option=>option.value)})}>
      {lookups?.[key].map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>)}<fieldset><legend>Condición</legend>{Object.entries(conditionLabels).map(([id,name])=>{
      const value=id as keyof typeof conditionLabels;
      return <label className="zy-check" key={id}><input type="checkbox" checked={scope.conditions.includes(value)} onChange={event=>onChange({...scope,
        conditions:event.target.checked?[...scope.conditions,value]:scope.conditions.filter(item=>item!==value)})}/>{name}</label>;
    })}</fieldset></div>;
}
function generate() {
  return Array.from(crypto.getRandomValues(new Uint8Array(7)),number=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[number&31]).join('');
}

export function OfferStudio({kind,create,initial,campaignId,preset,starts}:{kind:Offer['kind'];create:boolean;initial:string;campaignId:string;preset:string;starts:number|null}) {
  const market=useMarket();
  const [editor,setEditor]=useState<Offer>(()=>({...newOffer(kind),id:crypto.randomUUID(),campaignId:campaignId||null,start:starts,
    include:preset?{...newOffer(kind).include,products:[preset]}:newOffer(kind).include}));
  const [editing,setEditing]=useState(create);
  const [tab,setTab]=useState<Tab>('Regla');
  const [confirm,setConfirm]=useState(false);
  const [batch,setBatch]=useState(false);
  const [error,setError]=useState<unknown>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [q,setQ]=useState('');
  const [only,setOnly]=useState('');
  const [mode,setMode]=useState<'include'|'exclude'>('include');
  const [picks,setPicks]=useState<Offer['components']>([]);
  const [result,setResult]=useState<Sim>();
  const [at,setAt]=useState<number|null>(null);
  const [duration,setDuration]=useState({count:1,unit:60,minutes:0});
  const [expiry,setExpiry]=useState('permanent');
  const [groups,setGroups]=useState({prefix:'ZYRO-',suffix:'',length:6,count:5});
  const [history,setHistory]=useState<{revision:number;created:number}[]>([]);
  const now=useServerClock(market.data?.serverNow,market.data?.demo);

  function open(value:Offer) {
    setEditor(value);setEditing(true);setTab('Regla');setError(undefined);setResult(undefined);setHistory([]);setMode('include');
    setExpiry(value.end!==null?'exact':value.duration!==null?'duration':'permanent');
  }
  useEffect(()=>{
    const value=market.data?.offers.find(item=>item.id===initial);
    if(value)open(value);
  },[initial,market.data?.offers.find(item=>item.id===initial)?.id]);
  function fresh() {open({...newOffer(kind),id:crypto.randomUUID(),campaignId:campaignId||null});}
  function change(value:Partial<Offer>) {setEditor(current=>({...current,...value}));setResult(undefined);}
  function input(status:Offer['status']):OfferInput|null {
    const response=offerSchema.safeParse({...editor,status});
    if(response.success)return response.data;
    setMessage(response.error.issues.map(issue=>issue.message).join(' '));return null;
  }
  async function save(status:Offer['status']) {
    const valid=input(status);
    if(!valid){setConfirm(false);return;}
    setBusy(true);setError(undefined);setMessage('');
    try {
      const saved=await api<Offer>('/admin/marketing/offers/'+editor.id,{method:'PUT',data:valid});
      setEditor(saved);setExpiry(saved.end!==null?'exact':saved.duration!==null?'duration':'permanent');setConfirm(false);
      setMessage(status==='published'?'Beneficio publicado. Su aplicación depende de las condiciones registradas.':'Beneficio guardado.');await market.refresh();
    }catch(error){setError(error);}
    finally{setBusy(false);}
  }
  async function simulate() {
    const valid=input(editor.status);
    if(!valid)return;
    setBusy(true);setError(undefined);setMessage('');
    try {setResult(await api<Sim>('/admin/marketing/simulate',{method:'POST',data:{offer:valid,at:at??now,items:picks.map(item=>({...item,priceCents:0}))}}));}
    catch(error){setError(error);}
    finally{setBusy(false);}
  }
  async function bulk() {
    const template=offerSchema.safeParse({...editor,code:editor.code||'MUESTRA',title:editor.title||'Cupón por lote',status:'draft'});
    if(!template.success){setMessage(template.error.issues.map(issue=>issue.message).join(' '));return;}
    setBusy(true);setError(undefined);
    try {
      const results=await api<Offer[]>('/admin/marketing/codes',{method:'POST',data:{...groups,template:template.data}});
      exportCsv('zyro-cupones.csv',[['Código','Título','Estado'],...results.map(item=>[item.code,item.title,'Borrador'])]);
      setBatch(false);setMessage('Se generaron '+results.length+' códigos en borrador.');await market.refresh();
    }catch(error){setError(error);}
    finally{setBusy(false);}
  }
  function expiryMode(value:string) {
    setExpiry(value);
    change({end:value==='exact'?editor.end??(editor.start??now)+86_400_000:null,duration:value==='duration'?duration.count*duration.unit+duration.minutes:null});
  }
  function setTiming(value:Partial<typeof duration>) {
    const next={...duration,...value};setDuration(next);change({duration:next.count*next.unit+next.minutes});
  }
  if(market.error)return <Feedback kind="error">{market.error}</Feedback>;
  if(!market.data)return <LoadingTiles/>;
  const data=market.data;
  const rules=data.offers.filter(item=>item.kind===kind);
  const filtered=rules.filter(item=>(!only||phase(item.status,item.start,item.end,now)===only)&&(item.title+' '+item.code).toLowerCase().includes(q.toLowerCase()));
  const stats=data.usage[editor.id]??blankUsage;
  const offerMetric=editor.kind==='coupon'?'Nuevo cupón':editor.kind==='bundle'?'Nuevo combo':'Nueva oferta';
  return <div className="admin-stack marketing-workspace">
    <div className="admin-card marketing-header"><div><p><Tags size={17}/> {kind==='coupon'?'Coupon Studio':'Beneficios comerciales'}</p>
      <h2>{kind==='coupon'?'Crea beneficios que puedas medir':kind==='bundle'?'Agrupa variantes en un solo pedido':kind==='flash'?'Controla la ventana de la oferta':'Define descuentos por alcance y cantidad'}</h2></div>
      <div className="admin-actions">{kind==='coupon'&&<Button variant="glow" onClick={()=>setBatch(true)}>Generar lote</Button>}<Button onClick={fresh}><Plus size={17}/>{offerMetric}</Button></div></div>
    {message&&<p className="marketing-message" role="status">{message}</p>}<StudioErrors error={error}/>
    {!editing&&<div className="admin-card admin-stack">
      <div className="admin-heading"><h2>{offerLabels[kind]} · reglas registradas</h2><button className="admin-link-button" disabled={!rules.length} onClick={()=>exportCsv('zyro-ofertas.csv',
        [['Nombre','Código','Estado','Inicio Lima','Fin Lima','Canjes activos','Canjes liberados'],...rules.map(item=>[item.title,item.code,phases[phase(item.status,item.start,item.end,now)],
          item.start===null?'Inmediato':limaInstant(item.start),item.end===null?'Sin fin':limaInstant(item.end),data.usage[item.id]?.count??0,data.usage[item.id]?.released??0])])}><Download size={17}/> Exportar CSV</button></div>
      <div className="marketing-fields"><Field name="market-search" label="Buscar por nombre o código" type="search" value={q} onChange={event=>setQ(event.target.value)}/>
        <label className="zy-field">Estado<select className="zy-select" value={only} onChange={event=>setOnly(event.target.value)}><option value="">Todos</option>{Object.entries(phases).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
      {filtered.length?<div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Beneficio</th><th>Vigencia</th><th>Estado</th><th>Canjes</th><th>Acción</th></tr></thead>
        <tbody>{filtered.map(item=><tr key={item.id}><td><strong>{item.title}</strong><br/>{item.code}</td><td>{item.end===null?'Sin fecha final':limaInstant(item.end)}</td>
          <td><span className="admin-chip">{phases[phase(item.status,item.start,item.end,now)]}</span></td><td>{data.usage[item.id]?.count??0}{item.limit!==null?' / '+item.limit:''}</td>
          <td><button className="admin-link-button" onClick={()=>open(item)}>Editar <ArrowRight size={15}/></button></td></tr>)}</tbody></table></div>:<p>No hay beneficios para esta búsqueda.</p>}
      {kind==='coupon'&&data.legacy.length>0&&<details><summary>Cupones del sistema anterior</summary><a href="/cupones-anteriores">Editar cupones anteriores</a><ul>{data.legacy.map(item=><li key={item.code}>{item.code} · {item.percent}% · {limaInstant(item.ends)}</li>)}</ul></details>}
    </div>}
    {editing&&<div className="marketing-editor"><section className="admin-card admin-stack">
      <div className="admin-heading"><h2>{editor.title||offerMetric}</h2><span className="admin-chip">{phases[phase(editor.status,editor.start,editor.end,now)]}</span></div>
      <div className="admin-segmented marketing-tabs" role="group" aria-label="Secciones del editor">{labels.map(item=><button type="button" key={item} aria-pressed={tab===item} onClick={()=>setTab(item)}>{item}</button>)}</div>
      {tab==='Regla'&&<div className="zy-form">
        <Field name="offer-title" label="Nombre comercial" value={editor.title} onChange={event=>change({title:event.target.value})} maxLength={80}/>
        {kind==='coupon'&&<div className="marketing-fields"><Field name="offer-code" label="Código" value={editor.code} onChange={event=>change({code:event.target.value.toUpperCase()})} maxLength={24}/>
          <Button variant="glow" onClick={()=>change({code:generate()})}>Generar código</Button></div>}
        <div className="marketing-fields">
          <label className="zy-field">Campaña asociada<select className="zy-select" value={editor.campaignId??''} onChange={event=>change({campaignId:event.target.value||null})}><option value="">Independiente</option>
            {data.campaigns.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="zy-field">Visibilidad<select className="zy-select" value={editor.visibility} onChange={event=>change({visibility:event.target.value as Offer['visibility']})}><option value="public">Pública</option><option value="private">Privada</option></select></label>
          <label className="zy-field">Tipo de descuento<select className="zy-select" value={editor.method} onChange={event=>change({method:event.target.value as Offer['method']})}>
            {Object.entries(methods).filter(([id])=>kind!=='bundle'||['percentage','fixed','price'].includes(id)).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
          {['percentage','fixed','price'].includes(editor.method)&&<NumberField label={editor.method==='percentage'?'Porcentaje (%)':'Importe (PEN)'} value={editor.value} onChange={value=>change({value:value??0})} scale={100} max={editor.method==='percentage'?100:20_000_000}/>}
        </div>
        {editor.method==='percentage'&&<label className="studio-range"><span>Porcentaje visual<output>{editor.value/100}%</output></span><input type="range" min={.01} max={100} step={.01} value={editor.value/100} onChange={event=>change({value:Math.round(Number(event.target.value)*100)})}/></label>}
        {editor.method==='buyget'&&<div className="marketing-fields"><NumberField label="Unidades pagadas" value={editor.buy} onChange={value=>change({buy:value??1})} min={1} max={19}/>
          <NumberField label="Unidades de regalo" value={editor.give} onChange={value=>change({give:value??1})} min={1} max={19}/></div>}
        {editor.method==='tier'&&<div className="zy-form"><label className="zy-field">Aplicación de niveles<select className="zy-select" value={editor.tierMode} onChange={event=>change({tierMode:event.target.value as Offer['tierMode']})}>
          <option value="all">Todas las unidades al nivel alcanzado</option><option value="marginal">Cada unidad según su tramo</option></select></label>
          {editor.tiers.map((tier,index)=><div className="marketing-fields" key={index}><NumberField label="Desde la cantidad" value={tier.from} onChange={value=>change({tiers:editor.tiers.map((item,i)=>i===index?{...item,from:value??1}:item)})} min={1}/>
            <NumberField label="Porcentaje del tramo" value={tier.bps} scale={100} max={100} onChange={value=>change({tiers:editor.tiers.map((item,i)=>i===index?{...item,bps:value??1}:item)})}/>
            <button className="admin-link-button" type="button" onClick={()=>change({tiers:editor.tiers.filter((_,i)=>i!==index)})}>Quitar nivel</button></div>)}
          <Button variant="glow" disabled={editor.tiers.length>=12} onClick={()=>change({tiers:[...editor.tiers,{from:(editor.tiers.at(-1)?.from??0)+1,bps:Math.min(10_000,(editor.tiers.at(-1)?.bps??0)+500)}]})}>Agregar nivel</Button></div>}
        <label className="zy-check"><input type="checkbox" checked={editor.freeConfirmed} onChange={event=>change({freeConfirmed:event.target.checked})}/>Confirmo que se puede ofrecer un artículo gratis.</label>
        <label className="zy-check"><input type="checkbox" checked={editor.stack} onChange={event=>change({stack:event.target.checked})}/>Permitir acumulación con beneficios compatibles y precios rebajados.</label>
        <NumberField label="Prioridad de la oferta automática (0–100)" value={editor.priority} max={100} onChange={value=>change({priority:value??0})}/>
      </div>}
      {tab==='Calendario'&&<div className="zy-form"><p>Horario de Lima · UTC−05:00. Un inicio vacío se fija al publicar.</p>
        <LimaField name="offer-start" label="Inicio programado" value={editor.start} onChange={start=>change({start})}/>
        <label className="zy-field">Vencimiento<select className="zy-select" value={expiry} onChange={event=>expiryMode(event.target.value)}>
          <option value="permanent">Permanente</option><option value="exact">Fecha y hora exactas</option><option value="duration">Duración desde el inicio</option></select></label>
        {expiry==='exact'&&<LimaField name="offer-end" label="Vence el" value={editor.end} onChange={end=>change({end})}/>}
        {expiry==='duration'&&<div className="marketing-fields"><NumberField label="Duración" value={duration.count} min={1} max={525600} onChange={value=>setTiming({count:value??1})}/>
          <label className="zy-field">Unidad<select className="zy-select" value={duration.unit} onChange={event=>setTiming({unit:Number(event.target.value)})}>
            <option value={1}>Minutos</option><option value={60}>Horas</option><option value={1440}>Días</option><option value={10080}>Semanas</option></select></label>
          <NumberField label="Minutos adicionales" value={duration.minutes} max={59} onChange={value=>setTiming({minutes:value??0})}/></div>}
        <fieldset><legend>Días habilitados · vacío para todos</legend><div className="admin-actions">{weekday.map((label,index)=><label key={label} className="zy-check"><input type="checkbox" checked={editor.days.includes(index)} onChange={event=>change({days:event.target.checked?[...editor.days,index]:editor.days.filter(day=>day!==index)})}/>{label}</label>)}</div></fieldset>
        <div className="marketing-fields"><label className="zy-field">Hora diaria desde<input type="time" value={schedule(editor.dailyFrom)} onChange={event=>change({dailyFrom:minutes(event.target.value)})}/></label>
          <label className="zy-field">Hora diaria hasta<input type="time" value={schedule(editor.dailyUntil)} onChange={event=>change({dailyUntil:minutes(event.target.value)})}/></label></div>
      </div>}
      {tab==='Productos'&&<div className="zy-form">{kind==='bundle'?<ProductSelector label="Variantes y unidades del combo" selected={editor.components} onChange={components=>change({components})}/>:<>
        <div className="admin-segmented" role="group" aria-label="Alcance">{(['include','exclude'] as const).map(item=><button key={item} type="button" aria-pressed={mode===item} onClick={()=>setMode(item)}>{item==='include'?'Incluir':'Excluir'}</button>)}</div>
        <p>En cada grupo basta una coincidencia. Entre grupos de inclusión deben coincidir todos los que tengan selección.</p>
        <ScopeFilters scope={editor[mode]} onChange={scope=>change({[mode]:scope})}/>
        <ProductSelector selected={editor[mode].variants.map(variantId=>({variantId,quantity:1}))} onChange={rows=>change({[mode]:{...editor[mode],variants:rows.map(item=>item.variantId)}})}/>
        {!!editor[mode].products.length&&<button className="admin-link-button" onClick={()=>change({[mode]:{...editor[mode],products:[]}})}>Quitar {editor[mode].products.length} productos explícitos</button>}
      </>}</div>}
      {tab==='Límites'&&<div className="zy-form"><label className="zy-field">Forma de contar<select className="zy-select" value={editor.metric} onChange={event=>change({metric:event.target.value as Offer['metric']})}>
        {Object.entries(measures).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <div className="marketing-fields">{([['minQty','Cantidad mínima',1],['maxQty','Cantidad máxima',1],['minSpend','Importe mínimo elegible (PEN)',100],['maxSpend','Importe máximo elegible (PEN)',100],
          ['maxDiscount','Tope de descuento por pedido (PEN)',100],['maxUnits','Unidades beneficiadas por pedido',1],['limit','Canjes totales',1],['perPhone','Canjes por teléfono declarado',1],
          ['periodLimit','Canjes por día de Lima',1],['budget','Presupuesto total (PEN)',100],['unitLimit','Unidades promocionales totales',1]] as const).map(([key,label,scale])=>
            <NumberField key={key} label={label} value={editor[key]} scale={scale} onChange={value=>change({[key]:value??(key==='minSpend'?0:key==='minQty'?1:null)})}/> )}</div>
        <p>Los campos opcionales vacíos quedan sin límite. El número declarado se normaliza y puede pertenecer a una persona distinta.</p>
      </div>}
      {tab==='Simulador'&&<div className="zy-form"><p>Usa variantes publicadas. La simulación consulta el catálogo y calcula el beneficio sin reservar stock ni canjes.</p>
        <LimaField name="simulate-at" label="Fecha y hora simulada" value={at??now} onChange={setAt}/><ProductSelector label="Selección para la simulación" selected={picks} onChange={setPicks}/>
        <Button disabled={!picks.length||picks.length>10} loading={busy} onClick={simulate}>Calcular resultado</Button>
        {result&&<div className="marketing-ticket" role="status"><strong>{pen(result.total)}</strong><p>Subtotal {pen(result.summary)} · Ahorro {pen(result.discount)}</p>
          {result.rejected.map(item=><p key={item.message}>{item.message}</p>)}{result.progress&&<progress value={result.progress.current} max={result.progress.goal} aria-label={result.progress.message}/>}</div>}
      </div>}
      <div className="admin-actions"><Button variant="glow" loading={busy} onClick={()=>void save(editor.status==='published'?'paused':'draft')}>{editor.status==='published'?'Guardar y pausar':'Guardar borrador'}</Button>
        <Button loading={busy} onClick={()=>setConfirm(true)}>{editor.status==='published'?'Publicar cambios':'Publicar beneficio'}</Button>
        {editor.revision>0&&<><button className="admin-link-button" onClick={()=>open({...editor,id:crypto.randomUUID(),status:'draft',revision:0,code:kind==='coupon'?generate():'',title:editor.title.slice(0,68)+' · copia'})}>Duplicar</button>
          <button className="admin-link-button" onClick={()=>void save(editor.status==='published'?'paused':'archived')}>{editor.status==='published'?'Pausar':'Archivar'}</button>
          <button className="admin-link-button" onClick={()=>void api<typeof history>('/admin/marketing/history/'+editor.id).then(setHistory).catch(setError)}>Historial</button></>}
        <button className="admin-link-button" onClick={()=>setEditing(false)}>Cerrar editor</button></div>
      {!!history.length&&<ul>{history.map(item=><li key={item.revision}>Versión {item.revision} · {limaInstant(item.created)}</li>)}</ul>}
    </section><aside className="admin-card admin-stack"><h2>Vista previa</h2>
      <article className="marketing-ticket"><Tags size={24}/><strong>{editor.code||editor.title||offerLabels[kind]}</strong><p>{methods[editor.method]} {editor.method==='percentage'?'· '+editor.value/100+'%':['fixed','price'].includes(editor.method)?'· '+pen(editor.value):''}</p>
        {editor.code&&<button className="admin-link-button" onClick={()=>void navigator.clipboard.writeText(editor.code).then(()=>setMessage('Código copiado.')).catch(setError)}><Copy size={17}/>Copiar</button>}</article>
      <dl className="marketing-uses"><div><dt>Reservados</dt><dd>{stats.reserved}</dd></div><div><dt>Consumidos</dt><dd>{stats.consumed}</dd></div>
        <div><dt>Liberados</dt><dd>{stats.released}</dd></div><div><dt>Reservas vencidas</dt><dd>{stats.expired}</dd></div><div><dt>Ahorro acumulado</dt><dd>{pen(stats.value)}</dd></div>
        {editor.limit!==null&&<div><dt>Restantes</dt><dd>{Math.max(0,editor.limit-stats.count)}</dd></div>}</dl>
      {editor.limit!==null&&<progress value={stats.count} max={editor.limit} aria-label="Canjes vigentes"/>}
      <p>{editor.end===null?'Sin vencimiento propio':`Vence el ${limaInstant(editor.end)} · ${Math.max(0,Math.ceil((editor.end-now)/60_000))} minutos restantes`}</p>
    </aside></div>}
    <Overlay open={confirm} title="Publicar beneficio" onClose={()=>setConfirm(false)}><p>La regla se aplicará según su horario, condiciones y límites.</p><StudioErrors error={error}/>
      <Button loading={busy} onClick={()=>void save('published')}>Confirmar publicación</Button></Overlay>
    <Overlay open={batch} title="Generar códigos en lote" onClose={()=>setBatch(false)}><div className="zy-form">
      <p>El lote usa las reglas del editor y se guarda en borrador. Descarga el CSV al terminar.</p><StudioErrors error={error}/>
      <Field name="code-prefix" label="Prefijo" maxLength={10} value={groups.prefix} onChange={event=>setGroups({...groups,prefix:event.target.value})}/>
      <Field name="code-suffix" label="Sufijo" maxLength={10} value={groups.suffix} onChange={event=>setGroups({...groups,suffix:event.target.value})}/>
      <NumberField label="Longitud de la parte aleatoria" value={groups.length} min={4} max={20} onChange={value=>setGroups({...groups,length:value??4})}/>
      <NumberField label="Cantidad de códigos" value={groups.count} min={1} max={24} onChange={value=>setGroups({...groups,count:value??1})}/>
      <Button loading={busy} onClick={bulk}>Generar y descargar</Button></div></Overlay>
  </div>;
}
