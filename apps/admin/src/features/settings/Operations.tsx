import { useEffect, useState } from 'react';
import { limaDate, pen, topics, type Page } from '@zyro/domain';
import { ArrowRight, ChevronLeft, ChevronRight, Download, Overlay, api, ApiError, Button, Feedback, Field, FormErrors, messageOf, useFormErrors } from '@zyro/ui';

type Settings = {whatsapp:string;adminWhatsApp:string;mode:string};
const modeLabels: Record<string,string> = { mock:'Simulación local', disabled:'Envío automático desactivado', cloud:'WhatsApp Cloud API', 'cloud-test':'Prueba autorizada de Cloud API' };
const jobLabels: Record<string,string> = { queued:'En cola', sending:'En proceso', simulated:'Simulado', accepted:'Aceptado por Meta',
  sent:'Enviado por Meta', delivered:'Entregado', read:'Leído', failed:'Fallido', retry:'Reintento programado', uncertain:'Entrega sin confirmar', skipped:'Sin consentimiento' };
type Job = {key:string;event:string;audience:string;reference:string;status:string;created:number;attempts:number;error:string|null};
export function WhatsAppSettings() {
  const [settings,setSettings] = useState<Settings>();
  const [jobs,setJobs] = useState<Job[]>([]);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const form = useFormErrors();
  async function load() {
    try {
      const [settings,jobs] = await Promise.all([api<Settings>('/admin/settings'),api<Job[]>('/admin/messaging')]);
      setSettings(settings);setJobs(jobs);
    } catch(error) {setError(messageOf(error));}
  }
  useEffect(() => {void load();},[]);
  return <div className="admin-stack">
    {error && <Feedback kind="error">{error}</Feedback>}{notice && <Feedback kind="success">{notice}</Feedback>}
    <article className="admin-card"><h2>Números de WhatsApp</h2>
      {settings && <form className="zy-form" noValidate onSubmit={async event => {
        event.preventDefault();if (busy) return;setBusy(true);setError('');setNotice('');form.setErrors({});
        try {setSettings(await api('/admin/settings',{method:'PUT',data:settings}));setNotice('Números actualizados.');}
        catch(error) {
          if (error instanceof ApiError && Object.keys(error.fields).length) form.show(error.fields);
          else setError(messageOf(error));
        } finally {setBusy(false);}
      }}>
        <FormErrors errors={form.errors}/>
        <Field label="Número comercial para la tienda" name="whatsapp" type="tel" value={settings.whatsapp} error={form.errors.whatsapp}
          onChange={event => {setSettings({...settings,whatsapp:event.target.value});form.clear('whatsapp');}}/>
        <Field label="Destinatario de avisos administrativos" name="adminWhatsApp" type="tel" value={settings.adminWhatsApp} error={form.errors.adminWhatsApp}
          onChange={event => {setSettings({...settings,adminWhatsApp:event.target.value});form.clear('adminWhatsApp');}}/>
        <p>Modo actual · {modeLabels[settings.mode] ?? settings.mode}</p>
        <div><Button loading={busy} type="submit">Guardar números</Button></div>
      </form>}
    </article>
    <article className="admin-card"><div className="admin-heading"><h2>Registro de mensajes</h2><button className="zy-text-button" onClick={load}>Actualizar registro</button></div>
      {!jobs.length ? <p>Todavía no hay mensajes registrados.</p> : <ul className="admin-list">{jobs.map(job => <li key={job.key}><div>
        <strong>{jobLabels[job.status] ?? job.status}</strong><p>{job.reference} · {job.audience === 'admin' ? 'Administrador' : 'Cliente'}</p>
        <small>{limaDate(job.created)} · {job.attempts} intento(s){job.error && ' · '+job.error}</small></div></li>)}</ul>}
    </article>
  </div>;
}

const statusLabels: Record<string,string> = { received:'Recibida', diagnosis:'Diagnóstico', quoted:'Cotizada', approved:'Aprobada',
  repairing:'En reparación', testing:'En pruebas', ready:'Lista', delivered:'Completada', cancelled:'Cancelada', available:'Disponible' };
type Summary = {id:string;kind:keyof typeof topics;name:string;code:string;status:string;created:number;total:number|null};
type Detail = Summary & {phone:string;email:string;device_brand:string;device_model:string;issue:string;description:string; opted_in:number;
  attachments:{id:string;type:string}[];items:{sku:string;name:string;quantity:number;priceCents:number}[];next:string[];discount:number|null;coupon:string|null;
  benefits:{title:string;code?:string;amount:number;releasedAt:number|null}[]};
export function Requests({ initial }: {initial:string}) {
  const [rows,setRows] = useState<Summary[]>();
  const [page,setPage]=useState(1);
  const [pages,setPages]=useState(0);
  const [kind,setKind]=useState('');
  const [filterStatus,setFilterStatus]=useState('');
  const [detail,setDetail] = useState<Detail>();
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  async function open(id:string) {
    setError('');setStatus('');
    try {setDetail(await api<Detail>('/admin/requests/'+id));}
    catch(error) {setDetail(undefined);setError(messageOf(error));}
  }
  async function list() {
    try {
      const result=await api<Page<Summary>>('/admin/requests/browse?'+new URLSearchParams({page:String(page),kind,status:filterStatus}));
      setRows(result.items);setPages(result.pages);
    }
    catch(error) {setError(messageOf(error));}
  }
  useEffect(() => {void list();},[page,kind,filterStatus]);
  useEffect(()=>{if(initial)void open(initial);},[initial]);
  function exportList() {
    const clean=(value:string)=>'"'+value.replaceAll('"','""')+'"';
    const csv=['Código,Tipo,Estado,Fecha',...(rows??[]).map(row=>[row.code,topics[row.kind],statusLabels[row.status]??row.status,limaDate(row.created)].map(clean).join(','))].join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}));
    const link=document.createElement('a');link.href=url;link.download='zyro-solicitudes-pagina-'+page+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="admin-stack">
    {error && <Feedback kind="error">{error} <button className="zy-text-button" onClick={list}>Reintentar</button></Feedback>}
    {notice && <Feedback kind="success">{notice}</Feedback>}
    <article className="admin-card"><div className="admin-heading"><h2>Bandeja de atención</h2><Button variant="glow" disabled={!rows?.length} onClick={exportList}><Download size={17}/> Exportar página</Button></div>
      <div className="zy-form-grid">
        <label className="zy-field">Tipo<select className="zy-select" value={kind} onChange={event=>{setKind(event.target.value);setPage(1);}}>
          <option value="">Todos</option>{Object.entries(topics).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label className="zy-field">Estado<select className="zy-select" value={filterStatus} onChange={event=>{setFilterStatus(event.target.value);setPage(1);}}>
          <option value="">Todos</option>{Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      {!rows ? <p role="status">Cargando solicitudes…</p> : rows.length === 0 ? <p>Todavía no hay solicitudes registradas.</p> :
        <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Código</th><th>Tipo</th><th>Cliente</th><th>Estado</th><th>Fecha</th><th>Acción</th></tr></thead>
          <tbody>{rows.map(row=><tr key={row.id}><td>{row.code}</td><td>{topics[row.kind]}</td><td>{row.name}</td><td><span className="admin-chip">{statusLabels[row.status]??row.status}</span></td>
            <td>{limaDate(row.created)}</td><td><button className="admin-link-button" onClick={()=>{setNotice('');void open(row.id);}}>Ver {row.code}<ArrowRight size={14}/></button></td></tr>)}</tbody></table></div>}
      {pages>1&&<div className="admin-pagination"><button className="zy-icon-button" aria-label="Página anterior de solicitudes" disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={19}/></button>
        <span>Página {page} de {pages}</span><button className="zy-icon-button" aria-label="Página siguiente de solicitudes" disabled={page>=pages} onClick={()=>setPage(page+1)}><ChevronRight size={19}/></button></div>}
    </article>
    <Overlay open={!!detail} onClose={()=>setDetail(undefined)} title={detail?detail.code+' · '+topics[detail.kind]:'Solicitud'} placement="right">
    {detail && <article>
      <h2>{detail.code} · {topics[detail.kind]}</h2>
      <dl className="admin-detail"><div><dt>Cliente</dt><dd>{detail.name}</dd></div><div><dt>Contacto</dt><dd>{detail.phone}<br/>{detail.email}</dd></div>
        <div><dt>Estado</dt><dd>{statusLabels[detail.status] ?? detail.status}</dd></div>
        <div><dt>Fecha</dt><dd>{limaDate(detail.created)}</dd></div>
        {detail.device_brand && <div><dt>Equipo</dt><dd>{detail.device_brand} {detail.device_model}</dd></div>}
        {detail.issue && <div><dt>Inconveniente</dt><dd>{detail.issue}</dd></div>}
        <div><dt>Avisos por WhatsApp</dt><dd>{detail.opted_in ? 'Autorizados' : 'Desactivados'}</dd></div>
      </dl><p className="admin-description">{detail.description}</p>
      {!!detail.attachments.length && <ul>{detail.attachments.map((item,index) => <li key={item.id}><a href={'/api/v1/admin/requests/attachment/'+item.id}>Descargar foto {index+1}</a></li>)}</ul>}
      {!!detail.items.length && <><h3>Detalle del pedido</h3><ul>{detail.items.map(item => <li key={item.sku}>
        {item.quantity} × {item.name} · {item.sku} · {pen(item.priceCents)}
      </li>)}</ul>{detail.benefits?.map((benefit,index)=><p key={index}>{benefit.title} {benefit.code} · −{pen(benefit.amount)} {benefit.releasedAt?'· Liberado':''}</p>)}
      <p>Total {pen(detail.total ?? 0)} {detail.discount ? '· Descuento '+pen(detail.discount) : ''}</p></>}
      {!!detail.next.length && <form className="zy-form" onSubmit={async event => {
        event.preventDefault();if (busy || !status) return;setBusy(true);setError('');
        try {await api('/admin/requests/'+detail.id,{method:'PATCH',data:{status}});await open(detail.id);await list();setNotice('Estado actualizado.');}
        catch(error) {setError(messageOf(error));} finally {setBusy(false);}
      }}><label className="zy-field zy-label">Nuevo estado<select className="zy-select" value={status} onChange={event => setStatus(event.target.value)} required>
        <option value="">Selecciona el estado</option>{detail.next.map(next => <option key={next} value={next}>{statusLabels[next] ?? next}</option>)}</select></label>
        <div><Button loading={busy} type="submit">Actualizar estado</Button></div>
      </form>}
    </article>}
    {detail&&error&&<Feedback kind="error">{error}</Feedback>}
    </Overlay>
  </div>;
}
type Promotion = {code:string;percent:number;starts:number;ends:number;active:number};
const inputDate = (time:number) => new Date(time - 5 * 3_600_000).toISOString().slice(0,16);
export function Promotions() {
  const [rows,setRows] = useState<Promotion[]>([]);
  const [values,setValues] = useState({code:'',percent:'',starts:'',ends:'',active:true});
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const load = () => api<Promotion[]>('/admin/promotions').then(setRows).catch(error => setError(messageOf(error)));
  useEffect(() => {void load();},[]);
  return <div className="admin-stack">
    {error && <Feedback kind="error">{error}</Feedback>}{notice && <Feedback kind="success">{notice}</Feedback>}
    <article className="admin-card"><h2>Cupones registrados</h2>{!rows.length ? <p>Todavía no hay cupones.</p> :
      <ul className="admin-list">{rows.map(row => <li key={row.code}><div><strong>{row.code} · {row.percent}%</strong><p>{limaDate(row.starts)} a {limaDate(row.ends)}</p></div>
        <button className="zy-text-button" onClick={() => setValues({code:row.code,percent:String(row.percent),starts:inputDate(row.starts),ends:inputDate(row.ends),active:!!row.active})}>Editar cupón</button>
      </li>)}</ul>}</article>
    <article className="admin-card"><h2>Configurar cupón</h2><form className="zy-form" onSubmit={async event => {
      event.preventDefault();if (busy) return;setBusy(true);setError('');setNotice('');
      try {
        await api('/admin/promotions/'+encodeURIComponent(values.code.toUpperCase()),{method:'PUT',data:{ ...values,percent:Number(values.percent),
          starts:Date.parse(values.starts+'-05:00'),ends:Date.parse(values.ends+'-05:00') }});await load();setNotice('Cupón guardado.');
      } catch(error) {setError(messageOf(error));} finally {setBusy(false);}
    }}>
      <div className="zy-form-grid">
        <Field name="code" label="Código" value={values.code} pattern="[A-Za-z0-9\-]{2,24}" required onChange={event => setValues({...values,code:event.target.value})}/>
        <Field name="percent" label="Descuento (%)" type="number" min={1} max={90} value={values.percent} required onChange={event => setValues({...values,percent:event.target.value})}/>
        <Field name="starts" label="Inicio (Lima)" type="datetime-local" value={values.starts} required onChange={event => setValues({...values,starts:event.target.value})}/>
        <Field name="ends" label="Vencimiento (Lima)" type="datetime-local" value={values.ends} required onChange={event => setValues({...values,ends:event.target.value})}/>
      </div>
      <label className="zy-check"><input type="checkbox" checked={values.active} onChange={event => setValues({...values,active:event.target.checked})}/>Cupón activo</label>
      <div><Button loading={busy} type="submit">Guardar cupón</Button></div>
    </form></article>
  </div>;
}

export function Audit() {
  const [rows,setRows] = useState<{event:string;target:string|null;created:number;username:string|null}[]>();
  const [error,setError] = useState('');
  useEffect(() => {api<typeof rows>('/admin/audit').then(setRows).catch(error => setError(messageOf(error)));},[]);
  return <article className="admin-card"><h2>Auditoría reciente</h2>{error ? <Feedback kind="error">{error}</Feedback> : !rows ?
    <p role="status">Cargando actividad…</p> : <ul className="admin-list">{rows.map((row,index) => <li key={index}>
      <div><strong>{row.event}</strong><p>{row.username ?? 'Sistema'}{row.target ? ' · '+row.target : ''}</p></div><time>{limaDate(row.created)}</time>
    </li>)}</ul>}</article>;
}
