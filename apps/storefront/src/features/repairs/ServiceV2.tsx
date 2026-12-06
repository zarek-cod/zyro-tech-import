import { useEffect, useState } from 'react';
import { limaDate, topics } from '@zyro/domain';
import { ArrowRight, BatteryCharging, Camera, Check, ClipboardList, Clock3, Cpu, FileText, Link2, MessageCircle, Smartphone, Wrench, Zap, api, messageOf } from '@zyro/ui';
import { Breadcrumbs, ContactGroups } from '../catalog/CommerceShell';
import { useShop } from '../catalog/shop';
import { RequestForm } from './RequestForm';

const repairs=[
  {title:'Pantalla',icon:Smartphone,detail:'Vidrio, imagen o respuesta táctil.'},{title:'Batería',icon:BatteryCharging,detail:'Pérdida de autonomía o apagados.'},
  {title:'Cámaras',icon:Camera,detail:'Enfoque, sensores o imagen.'},{title:'Carga',icon:Zap,detail:'Puerto, cable o carga intermitente.'},
  {title:'No enciende',icon:Cpu,detail:'Equipo sin respuesta al iniciar.'},{title:'Software',icon:FileText,detail:'Sistema lento o fallos del equipo.'},
  {title:'Daño por líquidos',icon:Zap,detail:'Consulta el diagnóstico del equipo.'},{title:'Diagnóstico general',icon:ClipboardList,detail:'Identifica el origen del problema.'},
];
const states:Record<string,string>={received:'Solicitud recibida',diagnosis:'En diagnóstico',quoted:'Cotización preparada',approved:'Reparación aprobada',
  repairing:'En reparación',testing:'En pruebas',ready:'Lista para entrega',delivered:'Atención completada',cancelled:'Solicitud cancelada',available:'Producto disponible'};
type Tracking={code:string;kind:keyof typeof topics;status:string;created:number;updated:number};

export function ServiceScreen({mode}:{mode:'servicio-tecnico'|'cotizaciones'|'garantias'}) {
  const {settings}=useShop();
  const [issue,setIssue]=useState('');
  const service=mode==='servicio-tecnico';
  const title=service?'Servicio técnico':mode==='garantias'?'Garantías':'Cotizaciones';
  return <>
    <section className="service-hero on-night">
      <img src="/editorial/repair.webp" alt="" width="1450" height="650" fetchPriority="high"/>
      <div className="shop-frame"><Breadcrumbs items={[{label:title}]}/><Wrench size={31} aria-hidden="true"/>
        <h1>{service?<>Tu equipo,<br/>en buenas manos.</>:title}</h1>
        <p>{service?'Cuéntanos qué falla. Registra la consulta y sigue el avance desde un enlace privado.':'Registra tu consulta para revisar las condiciones de atención.'}</p>
        <div className="hero-actions"><a className="shop-action ice" href="#solicitud">{service?'Iniciar solicitud':'Registrar consulta'} <ArrowRight size={17}/></a>
          {service&&<a className="shop-action transparent" href="/seguimiento/"><Link2 size={17}/>Seguir reparación</a>}</div>
      </div>
    </section>
    <div className="shop-frame shop-inner">
      {service&&<section className="shop-section" aria-labelledby="servicios">
        <div className="section-heading"><div><h2 id="servicios">¿Qué necesita tu equipo?</h2><p>Selecciona un inconveniente para iniciar la solicitud.</p></div></div>
        <div className="repair-grid">{repairs.map(item=><a href="#solicitud" key={item.title} onClick={()=>setIssue(item.title)}><item.icon size={25}/>
          <strong>{item.title}</strong><span>{item.detail}</span><ArrowRight size={16}/></a>)}</div>
      </section>}
      <section id="solicitud" className="service-request shop-section">
        <div className="service-process"><h2>{service?'El proceso de atención':'Cómo se atiende tu consulta'}</h2>
          <ol>
            <li><ClipboardList size={21}/><div><strong>Registra los detalles</strong><p>Indica el equipo y el inconveniente. Puedes adjuntar fotos.</p></div></li>
            <li><Wrench size={21}/><div><strong>Revisión técnica</strong><p>El equipo de atención revisa los datos de tu solicitud.</p></div></li>
            <li><Clock3 size={21}/><div><strong>Consulta el avance</strong><p>Usa el enlace privado que recibirás tras el registro.</p></div></li>
          </ol>
          <a className="shop-action secondary" href="/preguntas-frecuentes/">Preguntas frecuentes <ArrowRight size={17}/></a>
        </div>
        <div className="service-form-card"><h2>Datos de la solicitud</h2>
          {settings ? <RequestForm siteKey={settings.turnstileSiteKey} initial={mode==='garantias'?'warranty':mode==='cotizaciones'?'quote':'repair'}
            suggestedIssue={issue} onComplete={()=>{}}/>:<p role="status">Cargando el formulario de atención…</p>}
        </div>
      </section>
    </div>
  </>;
}

export function TrackingScreen() {
  const {content}=useShop();
  const demoTracking=content.demoTracking;
  const [token,setToken]=useState('');
  const [result,setResult]=useState<Tracking>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function lookup(value:string) {
    setBusy(true);setError('');setResult(undefined);
    try {
      const clean=value.includes('#')?value.split('#').at(-1)?.trim()??'':value.trim();
      setResult(await api<Tracking>('/requests/tracking',{method:'POST',data:{token:clean}}));
    } catch(error){setError(messageOf(error));}
    finally{setBusy(false);}
  }
  useEffect(()=>{
    const fragment=location.hash.slice(1);
    if(/^[a-f\d]{64}$/i.test(fragment)) {setToken(fragment);void lookup(fragment);}
  },[]);
  useEffect(()=>{if(content.demoTracking&&location.hash==='#demo')void lookup(content.demoTracking);},[content.demoTracking]);
  const phase = result?.status==='received'?0:['diagnosis','quoted','approved'].includes(result?.status??'')?1:
    ['repairing','testing'].includes(result?.status??'')?2:3;
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={[{label:'Servicio técnico',href:'/servicio-tecnico/'},{label:'Seguimiento'}]}/>
    <div className="catalog-intro"><div><h1>Seguimiento de reparación</h1><p>Consulta el avance con el enlace privado de tu solicitud.</p></div></div>
    <div className="tracking-grid">
      <section className="service-form-card"><h2><Link2 size={21}/> Código privado</h2>
        <form className="zy-form" onSubmit={event=>{event.preventDefault();void lookup(token);}}>
          <label className="zy-field">Enlace o código<input type="text" required autoComplete="off" maxLength={300} value={token} onChange={event=>setToken(event.target.value)}/></label>
          {error&&<p className="shop-error" role="alert">{error}</p>}
          <button className="shop-action primary" disabled={busy}>{busy?'Consultando…':'Consultar avance'} <ArrowRight size={17}/></button>
        </form>
        {demoTracking&&<button className="shop-action secondary" onClick={()=>void lookup(demoTracking)}>Ver seguimiento DEMO</button>}
      </section>
      <section className="service-form-card tracking-status" aria-label="Estado de la solicitud" aria-live="polite">
        {result?<>
          <div className="tracking-summary"><span className="product-tag" data-tone="blue">{result.code}</span><h2>{states[result.status]??result.status}</h2>
            <p>Última actualización · {limaDate(result.updated)}</p></div>
          {result.kind==='repair'&&result.status!=='cancelled'&&<ol className="tracking-timeline">
            {['Solicitud recibida','Diagnóstico y cotización','Reparación y pruebas','Entrega'].map((state,index)=><li key={state} data-reached={index<=phase} aria-current={index===phase?'step':undefined}>
              <span aria-hidden="true">{index<phase?<Check size={16}/>:index+1}</span>
              <div><strong>{state}</strong>{index===0&&<small>{limaDate(result.created)}</small>}{index===phase&&<small>Etapa actual</small>}</div>
            </li>)}
          </ol>}
        </>:<><Clock3 size={35}/><h2>Avance de tu atención</h2><p>Ingresa el enlace compartido al registrar la solicitud para consultar su estado.</p></>}
      </section>
    </div>
  </div>;
}

export function InfoScreen({mode}:{mode:string}) {
  const titles:Record<string,string>={contacto:'Contacto',nosotros:'Nosotros','preguntas-frecuentes':'Preguntas frecuentes'};
  const title=titles[mode]??'Información';
  return <div className="shop-frame shop-inner">
    <Breadcrumbs items={[{label:title}]}/><div className="catalog-intro"><div><h1>{title}</h1><p>{mode==='contacto'?'Elige el canal que mejor se ajuste a tu consulta.':'ZYRO TECH IMPORT · Perú'}</p></div></div>
    {mode==='contacto'?<section className="tracking-grid">
      <div className="service-form-card"><h2><MessageCircle size={22}/> WhatsApp comercial</h2><ContactGroups/></div>
      <div className="service-form-card shop-menu-list"><h2>Atención en línea</h2><a href="/servicio-tecnico/">Servicio técnico <ArrowRight size={17}/></a>
        <a href="/seguimiento/">Seguimiento <ArrowRight size={17}/></a><a href="/cotizaciones/">Solicitar cotización <ArrowRight size={17}/></a><a href="/garantias/">Consultar una garantía <ArrowRight size={17}/></a></div>
    </section>:mode==='nosotros'?<article className="service-form-card"><h2>Tecnología y atención en Perú</h2><p>ZYRO TECH IMPORT reúne celulares, accesorios y servicio técnico. Puedes consultar el catálogo, revisar las condiciones de cada ficha o registrar una solicitud de atención.</p><a className="shop-action primary" href="/catalogo/">Explorar la tienda <ArrowRight size={17}/></a></article>:
      <section className="shop-faq-short"><div className="service-form-card"><h2>Compras</h2>
        <details><summary>¿Cuándo se reserva el stock?</summary><p>Cuando se registra el pedido y se verifica su disponibilidad.</p></details>
        <details><summary>¿Cómo uso un cupón?</summary><p>Ingresa el código en el carrito y verifica el total actualizado.</p></details>
        <details><summary>¿Cómo consulto la garantía?</summary><p>Lee la cobertura en la ficha o registra una consulta desde Garantías.</p></details></div>
        <div className="service-form-card"><h2>Servicio técnico</h2>
        <details><summary>¿Necesito adjuntar fotos?</summary><p>Son opcionales. Puedes agregar hasta tres imágenes para explicar el inconveniente.</p></details>
        <details><summary>¿Dónde veo el estado de la atención?</summary><p>En la pantalla de seguimiento con el enlace privado generado al confirmar la solicitud.</p></details></div></section>}
  </div>;
}
