import { lazy, Suspense, useState } from 'react';
import { campaignSchema, christmasWindow, defaultCampaign, offerLabels, phase, phases, type Campaign, type Offer } from '@zyro/campaigns';
import { limaInstant } from '@zyro/campaigns/clock';
import { themeRegistry } from '@zyro/campaigns/themes';
import { ArrowLeft, ArrowRight, Button, CalendarDays, Field, Feedback, LoadingTiles, Overlay, Plus, Snowflake, Stepper, api } from '@zyro/ui';
import { LimaField, StudioErrors, useMarket } from '../marketing/shared';

const ChristmasScene=lazy(themeRegistry.christmas);
const steps=['Información','Fechas y ofertas','Apariencia','Publicación'];
const sliders=[['amount','Cantidad e intensidad',0,100],['speed','Velocidad',20,200],['size','Tamaño',30,160],['opacity','Opacidad',10,100],['drift','Dirección y viento',-100,100]] as const;
const switches=[['enabled','Nieve'],['sparkles','Destellos'],['lights','Iluminación'],['desktop','Mostrar en escritorio'],['mobile','Mostrar en móviles']] as const;

export function CampaignStudio({initial,navigate}:{initial:string;navigate:(url:string)=>void}) {
  const market=useMarket();
  const [editor,setEditor]=useState<Campaign>();
  const [step,setStep]=useState(0);
  const [preview,setPreview]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState<unknown>();
  const [busy,setBusy]=useState(false);
  const [history,setHistory]=useState<{revision:number;created:number}[]>([]);
  const [hold,setHold]=useState<number>();
  const selected=editor??(initial?market.data?.campaigns.find(item=>item.id===initial):undefined);
  function start(value?:Campaign) {
    setEditor(value??{...defaultCampaign,id:crypto.randomUUID()});setStep(0);setError(undefined);setHistory([]);
  }
  function change(value:Partial<Campaign>) {if(selected)setEditor({...selected,...value});}
  async function save(status:Campaign['status']) {
    if(!selected)return;
    const input=campaignSchema.safeParse({...selected,status});
    if(!input.success){setMessage(input.error.issues[0].message);setConfirm(false);return;}
    setBusy(true);setError(undefined);setMessage('');
    try {
      const saved=await api<Campaign>('/admin/marketing/campaigns/'+selected.id,{method:'PUT',data:input.data});
      setEditor(saved);setConfirm(false);setMessage(status==='published'?'Campaña publicada. La vigencia se aplica en la hora de Lima.':'Campaña guardada.');
      await market.refresh();
    }catch(error){setError(error);}
    finally {setBusy(false);}
  }
  async function scenario(instant:number|null) {
    setError(undefined);
    try {await api('/admin/marketing/demo-clock',{method:'PUT',data:{instant}});setMessage('Reloj DEMO actualizado. Vuelve a la tienda para ver el escenario.');await market.refresh();}
    catch(error){setError(error);}
  }
  function linked(kind:Offer['kind']) {
    if(!selected?.revision)return;
    const path=kind==='coupon'?'/cupones':kind==='bundle'?'/combos':kind==='flash'?'/ofertas-relampago':'/promociones';
    navigate(path+'?crear=1&campana='+selected.id);
  }
  if(market.error)return <Feedback kind="error">{market.error}</Feedback>;
  if(!market.data)return <LoadingTiles/>;
  const {campaigns,offers,serverNow,demo}=market.data;
  const attached=offers.filter(item=>item.campaignId===selected?.id);
  const stage=selected?phase(selected.status,selected.start,selected.end,serverNow):null;
  return <div className="admin-stack marketing-workspace">
    <div className="marketing-header admin-card"><div><p><Snowflake size={16}/> Marketing</p><h2>Planifica tus campañas</h2><span>Configura fechas, vincula beneficios y revisa la edición navideña antes de publicar.</span></div>
      <Button onClick={()=>start()}><Plus size={17}/>Nueva campaña</Button></div>
    {message&&<p className="marketing-message" role="status">{message}</p>}<StudioErrors error={error}/>
    <div className="marketing-summary">{(['active','scheduled','draft','expired'] as const).map(status=><div className="admin-card" key={status}><span>{phases[status]}</span>
      <strong>{campaigns.filter(item=>phase(item.status,item.start,item.end,serverNow)===status).length}</strong></div>)}</div>
    {demo&&<details className="admin-card"><summary>Reloj de pruebas DEMO · {limaInstant(serverNow)}</summary><div className="admin-actions marketing-selector-actions">
      <Button variant="glow" onClick={()=>void scenario((selected?.start??christmasWindow.start)-1000)}>Antes del inicio</Button>
      <Button variant="glow" onClick={()=>void scenario((selected?.start??christmasWindow.start)+60_000)}>Activa</Button>
      <Button variant="glow" onClick={()=>void scenario(selected?.end??christmasWindow.end)}>Finalizada</Button>
      <Button variant="glow" onClick={()=>void scenario(null)}>Reloj real</Button><a className="admin-link-button" href="http://127.0.0.1:4321/promociones/" target="_blank" rel="noreferrer">Abrir tienda local<ArrowRight size={15}/></a>
    </div></details>}
    <details className="admin-card"><summary>Reservas de pedidos y canjes</summary><p>El plazo se aplica a pedidos futuros sin atender. Usa 0 para desactivar la caducidad automática.</p>
      <div className="admin-actions marketing-selector-actions"><label className="zy-field">Plazo en minutos<input type="number" min={0} max={43200} value={hold??market.data.holdMinutes} onChange={event=>setHold(Number(event.target.value))}/></label>
        <Button variant="glow" disabled={hold===undefined} onClick={async()=>{
          try {await api('/admin/marketing/reservations',{method:'PUT',data:{minutes:hold}});setHold(undefined);setMessage('Plazo actualizado para pedidos futuros.');await market.refresh();}catch(error){setError(error);}
        }}>Guardar plazo</Button><Button variant="glow" onClick={async()=>{
          try {const result=await api<{released:number}>('/admin/marketing/reservations/release',{method:'POST'});setMessage('Reservas vencidas liberadas: '+result.released);await market.refresh();}catch(error){setError(error);}
        }}>Liberar las vencidas</Button></div>
    </details>
    {!selected&&<div className="admin-card"><h2>Campañas registradas</h2>{campaigns.length?<div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Campaña</th><th>Vigencia</th><th>Estado</th><th>Ofertas</th><th>Acción</th></tr></thead>
      <tbody>{campaigns.map(item=><tr key={item.id}><td>{item.name}</td><td>{limaInstant(item.start)} → {limaInstant(item.end)}</td>
        <td><span className="admin-chip">{phases[phase(item.status,item.start,item.end,serverNow)]}</span></td><td>{offers.filter(offer=>offer.campaignId===item.id).length}</td>
        <td><button className="admin-link-button" onClick={()=>start(item)}>Editar <ArrowRight size={16}/></button></td></tr>)}</tbody></table></div>:<p>Empieza con una campaña genérica o con la edición de Navidad.</p>}</div>}
    {selected&&<div className="marketing-editor">
      <section className="admin-card admin-stack"><div className="admin-heading"><h2>{selected.name||'Nueva campaña'}</h2><span className="admin-chip">{stage&&phases[stage]}</span></div>
        <Stepper labels={steps} current={step}/><progress className="marketing-wizard-progress" value={step+1} max={steps.length} aria-label="Avance del asistente"/>
        <h3>{steps[step]}</h3>
        {step===0&&<div className="zy-form">
          <Field name="campaign-name" label="Nombre de campaña" value={selected.name} onChange={event=>change({name:event.target.value})} maxLength={85}/>
          <Field name="campaign-description" label="Descripción comercial" multiline value={selected.description} onChange={event=>change({description:event.target.value})} maxLength={300}/>
          <Field name="campaign-terms" label="Condiciones" multiline value={selected.terms} onChange={event=>change({terms:event.target.value})} maxLength={1000}/>
          <label className="zy-field">Apariencia<select className="zy-select" value={selected.theme} onChange={event=>change({theme:event.target.value as Campaign['theme']})}>
            <option value="christmas">Christmas Edition · Navidad</option><option value="generic">Presentación comercial</option></select></label>
        </div>}
        {step===1&&<div className="zy-form"><p><CalendarDays size={17}/> Hora de Lima · UTC−05:00. El instante indicado como fin ya queda fuera de vigencia.</p>
          <div className="marketing-fields"><LimaField name="starts" label="Comienza el" value={selected.start} required onChange={start=>start!==null&&change({start})}/>
            <LimaField name="ends" label="Comercialmente termina en" value={selected.end} required onChange={end=>end!==null&&change({end})}/></div>
          <h4>Beneficios vinculados</h4>{attached.length?<ul>{attached.map(item=><li key={item.id}>{item.title} · {offerLabels[item.kind]}</li>)}</ul>:<p>Guarda la campaña para vincular descuentos, cupones o combos con productos del catálogo.</p>}
          <div className="admin-actions">{(['discount','coupon','bundle','flash'] as const).map(kind=><Button key={kind} variant="glow" disabled={!selected.revision} onClick={()=>linked(kind)}>{offerLabels[kind]}</Button>)}</div>
        </div>}
        {step===2&&<div className="zy-form">{selected.theme==='christmas'?<>
          {switches.map(([key,label])=><label className="zy-check" key={key}><input type="checkbox" checked={selected.visual[key]} onChange={event=>change({visual:{...selected.visual,[key]:event.target.checked}})}/>{label}</label>)}
          {sliders.map(([key,label,min,max])=><label className="studio-range" key={key}><span>{label}<output>{selected.visual[key]}</output></span>
            <input type="range" aria-label={label} min={min} max={max} value={selected.visual[key]} onChange={event=>change({visual:{...selected.visual,[key]:Number(event.target.value)}})}/></label>)}
        </>:<p>La presentación comercial usa el diseño general configurado en Theme Studio.</p>}</div>}
        {step===3&&<div className="zy-form"><p>{limaInstant(selected.start)} → {limaInstant(selected.end)} · Lima</p><p>Hay {attached.length} beneficios vinculados.</p>
          <div className="admin-actions"><Button loading={busy} onClick={()=>setConfirm(true)}>Publicar campaña</Button>
            {selected.status==='published'&&<Button variant="glow" onClick={()=>void save('paused')}>Pausar campaña</Button>}
            {selected.revision>0&&<Button variant="glow" onClick={()=>void api<typeof history>('/admin/marketing/history/'+selected.id).then(setHistory).catch(setError)}>Consultar historial</Button>}</div>
          {!!history.length&&<ul>{history.map(item=><li key={item.revision}>Versión {item.revision} · {limaInstant(item.created)}</li>)}</ul>}
        </div>}
        <div className="admin-actions"><Button variant="glow" disabled={step===0} onClick={()=>setStep(step-1)}><ArrowLeft size={16}/>Atrás</Button>
          <Button variant="glow" disabled={step===steps.length-1} onClick={()=>setStep(step+1)}>Siguiente<ArrowRight size={16}/></Button>
          <Button variant="glow" loading={busy} onClick={()=>void save(selected.status==='published'?'paused':'draft')}>{selected.status==='published'?'Guardar y pausar':'Guardar borrador'}</Button>
          <button className="admin-link-button" onClick={()=>{setEditor(undefined);navigate('/campanas');}}>Cerrar editor</button>
        </div>
      </section>
      <aside className="admin-card admin-stack"><div className="admin-heading"><h2>Vista previa</h2><label className="zy-check"><input type="checkbox" checked={preview} onChange={event=>setPreview(event.target.checked)}/>Animar</label></div>
        {selected.theme==='christmas'?<Suspense fallback={<LoadingTiles count={1}/>}><ChristmasScene compact campaign={{...selected,visual:{...selected.visual,enabled:preview&&selected.visual.enabled,lights:preview&&selected.visual.lights}}} now={Math.min(serverNow,selected.end-60_000)}/></Suspense>:
          <div className="marketing-ticket"><strong>{selected.name}</strong><p>{selected.description}</p></div>}
      </aside>
    </div>}
    <Overlay open={confirm} title="Publicar campaña" onClose={()=>setConfirm(false)}><p>Los beneficios vinculados se activan durante la ventana configurada.</p>
      <StudioErrors error={error}/><Button loading={busy} onClick={()=>void save('published')}>Confirmar publicación</Button></Overlay>
  </div>;
}
