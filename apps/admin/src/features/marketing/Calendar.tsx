import { useState } from 'react';
import { offerLabels, type Offer } from '@zyro/campaigns';
import { limaInstant, toLimaInput } from '@zyro/campaigns/clock';
import { ArrowLeft, ArrowRight, Button, CalendarDays, Feedback, LoadingTiles } from '@zyro/ui';
import { useMarket } from './shared';

const day=86_400_000;
const zone=18_000_000;
const week=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
const paths:Record<Offer['kind'],string>={discount:'/promociones',coupon:'/cupones',flash:'/ofertas-relampago',bundle:'/combos'};
const calendarDate=(instant:number)=>new Date(instant-zone);
const startOfDay=(instant:number)=>Math.floor((instant-zone)/day)*day+zone;
export function Calendar({navigate}:{navigate:(path:string)=>void}) {
  const market=useMarket();
  const [anchor,setAnchor]=useState<number>();
  const [view,setView]=useState<'month'|'week'|'day'>('month');
  const [type,setType]=useState('');
  if(market.error)return <Feedback kind="error">{market.error}</Feedback>;
  if(!market.data)return <LoadingTiles/>;
  const now=anchor??market.data.serverNow;
  const date=calendarDate(now);
  const month=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1)+zone;
  const offset=view==='month'?(calendarDate(month).getUTCDay()+6)%7:(date.getUTCDay()+6)%7;
  const start=view==='month'?month-offset*day:view==='week'?startOfDay(now)-offset*day:startOfDay(now);
  const numDays=view==='month'?42:view==='week'?7:1;
  const event=(id:string,hour:number,label:string,path:string,kind:string,state:string)=>({id,hour,label,path,kind,state});
  const entries=[...market.data.campaigns.flatMap(item=>[
    event(item.id+'start',item.start,'Inicio · '+item.name,'/campanas?editar='+item.id,'campaign',item.status),
    event(item.id+'end',item.end,'Fin · '+item.name,'/campanas?editar='+item.id,'campaign',item.status),
  ]),...market.data.offers.flatMap(item=>([['Inicio',item.start],['Fin',item.end]] as const).flatMap(([label,hour])=>hour===null?[]:
    [event(item.id+label,hour,label+' · '+item.title,paths[item.kind]+'?editar='+item.id,item.kind,item.status)]))]
    .filter(item=>item.state!=='archived'&&(!type||item.kind===type)).sort((a,b)=>a.hour-b.hour);
  function shift(delta:number) {
    if(view==='month')setAnchor(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+delta,1)+zone);
    else setAnchor(now+(view==='week'?7:1)*day*delta);
  }
  const title=new Intl.DateTimeFormat('es-PE',{month:'long',year:'numeric',timeZone:'America/Lima'}).format(now);
  return <div className="admin-stack marketing-workspace"><div className="admin-card marketing-header"><div><p><CalendarDays size={17}/> Hora de Lima</p><h2>Calendario comercial</h2><span>Inicios y vencimientos de tus campañas y beneficios.</span></div>
    <Button onClick={()=>navigate('/campanas')}>Gestionar campañas <ArrowRight size={17}/></Button></div>
    <div className="admin-card admin-stack"><div className="admin-heading"><h2 className="calendar-title">{title}</h2><div className="admin-actions">
      <button className="zy-icon-button" aria-label="Periodo anterior" onClick={()=>shift(-1)}><ArrowLeft size={20}/></button>
      <Button variant="glow" onClick={()=>setAnchor(market.data?.serverNow)}>Hoy</Button>
      <button className="zy-icon-button" aria-label="Periodo siguiente" onClick={()=>shift(1)}><ArrowRight size={20}/></button>
    </div></div>
    <div className="marketing-fields"><label className="zy-field">Vista<select className="zy-select" value={view} onChange={e=>setView(e.target.value as typeof view)}>
      <option value="month">Mes</option><option value="week">Semana</option><option value="day">Día</option></select></label>
      <label className="zy-field">Filtrar por tipo<select className="zy-select" value={type} onChange={e=>setType(e.target.value)}><option value="">Todos</option><option value="campaign">Campaña</option>
        {Object.entries(offerLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
    <div className="marketing-calendar" data-view={view}>
      {view!=='day'&&week.map(name=><strong className="calendar-day-title" key={name}>{name}</strong>)}
      {Array.from({length:numDays},(_,index)=>{
        const stamp=start+index*day;
        const events=entries.filter(entry=>entry.hour>=stamp&&entry.hour<stamp+day);
        return <section key={stamp} data-outside={view==='month'&&calendarDate(stamp).getUTCMonth()!==date.getUTCMonth()}>
          <button className="calendar-date" disabled={view==='day'} aria-label={'Ver '+limaInstant(stamp)} onClick={()=>{setAnchor(stamp);setView('day');}}>{calendarDate(stamp).getUTCDate()}</button>
          {events.map(item=><button className="calendar-event" key={item.id} data-kind={item.kind} data-status={item.state} onClick={()=>navigate(item.path)}>
            <time dateTime={new Date(item.hour).toISOString()}>{toLimaInput(item.hour).slice(11,16)}</time> {item.label}</button>)}
          {view==='day'&&!events.length&&<p>No hay eventos para este día.</p>}
          {view==='day'&&<button className="admin-link-button" onClick={()=>navigate('/cupones?crear=1&inicio='+stamp)}>Crear cupón para este día</button>}
        </section>;
      })}
    </div></div>
  </div>;
}
