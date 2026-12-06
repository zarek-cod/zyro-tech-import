import { useEffect, useState } from 'react';
import { limaDate, topics } from '@zyro/domain';
import { ArrowRight, Boxes, ClipboardList, Gauge, LoadingTiles, PackageCheck, ShoppingBag, api, messageOf } from '@zyro/ui';

type Overview={
  totals:{published:number;lowStock:number;activeRequests:number;orders:number};
  recent:{id:string;kind:keyof typeof topics;status:string;created:number}[];
  series:{date:string;count:number}[];demo:boolean;
};
const labels:Record<string,string>={received:'Recibida', diagnosis:'En diagnóstico',quoted:'Cotizada',approved:'Aprobada',repairing:'En reparación',
  testing:'En pruebas',ready:'Lista',delivered:'Completada',cancelled:'Cancelada',available:'Disponible'};
const cards=[
  ['published','Productos publicados',Boxes,'/productos'],['orders','Pedidos de los últimos 30 días',ShoppingBag,'/solicitudes'],
  ['activeRequests','Solicitudes activas',ClipboardList,'/solicitudes'],['lowStock','Variantes con stock bajo',Gauge,'/productos'],
] as const;
export function Dashboard({owner,navigate}:{owner:boolean;navigate:(path:string)=>void}) {
  const [state,setState]=useState<Overview>();
  const [error,setError]=useState('');
  const [day,setDay]=useState<string|null>(null);
  useEffect(()=>{if(owner)api<Overview>('/admin/overview').then(setState).catch(error=>setError(messageOf(error)));},[owner]);
  if(!owner)return <div className="admin-card admin-inline"><ClipboardList size={30}/><div><h2>Bandeja de atención</h2><p>Consulta pedidos y solicitudes de servicio.</p></div>
    <button type="button" className="admin-link-button" onClick={()=>navigate('/solicitudes')}>Abrir solicitudes<ArrowRight size={17}/></button></div>;
  if(error)return <p role="alert" className="admin-card">{error}</p>;
  if(!state)return <LoadingTiles/>;
  const scale=Math.max(1,...state.series.map(item=>item.count));
  const selected=state.series.find(item=>item.date===day);
  return <div className="dashboard admin-stack">
    {state.demo&&<div className="admin-demo">Entorno DEMO · Los indicadores corresponden a registros de prueba.</div>}
    <div className="dashboard-kpis">{cards.map(([key,label,Icon,path])=><button type="button" key={key} className="dashboard-kpi" onClick={()=>navigate(path)}>
      <span className="dashboard-kpi-icon"><Icon size={20}/></span><ArrowRight size={17} aria-hidden="true"/>
      <strong>{state.totals[key]}</strong><small>{label}</small>
    </button>)}</div>
    <div className="dashboard-grid">
      <article className="admin-card dashboard-activity"><div className="admin-heading"><div><h2>Actividad de solicitudes</h2><p>Últimos siete días · hora de Lima</p></div><ClipboardList size={22}/></div>
        {state.series.length?<><div className="dashboard-chart" aria-label="Solicitudes por día">
          {state.series.map(item=><button key={item.date} title={item.count+' solicitudes'} aria-pressed={day===item.date} aria-label={item.date+' · '+item.count+' solicitudes'}
            onClick={()=>setDay(item.date)}><span style={{height:Math.round(88*item.count/scale)+'%'}}/><small>{item.date.slice(8)}</small></button>)}
        </div><p role="status">{selected?selected.date+' · '+selected.count+' solicitudes':'Selecciona un día para ver el total.'}</p></>:<p>Las solicitudes aparecerán aquí al registrarse.</p>}
      </article>
      <article className="admin-card dashboard-shortcuts"><h2>Accesos rápidos</h2>
        <button onClick={()=>navigate('/productos?crear=1')}><PackageCheck size={20}/><span><strong>Registrar un producto</strong><small>Editar ficha, fotos y variantes</small></span><ArrowRight size={17}/></button>
        <button onClick={()=>navigate('/solicitudes')}><ClipboardList size={20}/><span><strong>Atender solicitudes</strong><small>Revisar reparaciones y pedidos</small></span><ArrowRight size={17}/></button>
        <button onClick={()=>navigate('/theme-studio')}><Gauge size={20}/><span><strong>Editar la tienda</strong><small>Publicar tema y campañas</small></span><ArrowRight size={17}/></button>
      </article>
    </div>
    <article className="admin-card">
      <div className="admin-heading"><h2>Solicitudes recientes</h2><button className="admin-link-button" onClick={()=>navigate('/solicitudes')}>Ver bandeja<ArrowRight size={16}/></button></div>
      {!state.recent.length?<p>Todavía no hay solicitudes para revisar.</p>:<div className="admin-table-scroll"><table className="admin-table">
        <thead><tr><th>Tipo</th><th>Estado</th><th>Fecha</th><th>Detalle</th></tr></thead><tbody>
          {state.recent.map(item=><tr key={item.id}><td>{topics[item.kind]}</td><td><span className="admin-chip">{labels[item.status]??item.status}</span></td>
            <td>{limaDate(item.created)}</td><td><button className="admin-link-button" onClick={()=>navigate('/solicitudes?solicitud='+item.id)}>Abrir<ArrowRight size={15}/></button></td></tr>)}
        </tbody></table></div>}
    </article>
  </div>;
}
