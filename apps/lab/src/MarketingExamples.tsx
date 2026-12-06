import { lazy, Suspense, useEffect, useState } from 'react';
import { defaultCampaign, newOffer, type Offer } from '@zyro/campaigns';
import { evaluate, noUsage } from '@zyro/campaigns/engine';
import { UnlockProgress } from '@zyro/campaigns/progress';
import { themeRegistry } from '@zyro/campaigns/themes';
import { fromLimaInput, toLimaInput } from '@zyro/campaigns/clock';
import { pen } from '@zyro/domain';
import { ArrowRight, Button, Feedback, Field, Gift, LoadingTiles, Overlay, Snowflake, Stepper, Zap } from '@zyro/ui';

const Scene=lazy(themeRegistry.christmas);
const timestamp=defaultCampaign.start;
export function WinterExample() {
  const [size,setSize]=useState(54);
  const [running,setRunning]=useState(false);
  const [elapsed,setElapsed]=useState(0);
  const end=timestamp+15_000;
  useEffect(()=>{
    if(!running)return;
    const start=performance.now();
    const timer=setInterval(()=>setElapsed(performance.now()-start),250);
    return()=>clearInterval(timer);
  },[running]);
  const finished=elapsed>=15_000;
  useEffect(()=>{if(finished)setRunning(false);},[finished]);
  return <div className="lab-market">
    {finished?<Feedback kind="info">Las promociones navideñas han terminado.</Feedback>:<Suspense fallback={<LoadingTiles count={1}/>}>
      <Scene compact campaign={{...defaultCampaign,id:'lab-christmas',end,visual:{...defaultCampaign.visual,amount:size,enabled:running}}} now={timestamp+elapsed}/>
    </Suspense>}
    <label className="zy-field">Intensidad de nieve<input type="range" min={0} max={100} value={size} onChange={event=>setSize(Number(event.target.value))}/></label>
    <Button onClick={()=>{setElapsed(0);setRunning(true);}} disabled={running}><Snowflake size={17}/> Probar durante 15 segundos</Button>
  </div>;
}
export function CouponExample() {
  const [quantity,setQuantity]=useState(3);
  const [code,setCode]=useState('');
  const [applied,setApplied]=useState('');
  const [amount,setAmount]=useState(20);
  const offer:Offer={...newOffer('coupon'),id:'lab',title:'Ahorro por cantidad',code:'LAB20',minQty:5,status:'published',value:amount*100};
  const result=evaluate(offer,[{variantId:'cable',productId:'cable',category:'cables',brand:'zyro',condition:'new',regularPrice:4900,priceCents:4900,quantity}],timestamp,noUsage,false);
  return <div className="lab-market">
    <label className="zy-field">Unidades de ejemplo<input type="number" min={1} max={10} value={quantity} onChange={event=>setQuantity(Math.max(1,Math.min(10,Number(event.target.value))))}/></label>
    <label className="zy-field">Porcentaje · {amount}%<input type="range" min={1} max={99} value={amount} onChange={event=>setAmount(Number(event.target.value))}/></label>
    <Field name="lab-coupon" label="Código de prueba" value={code} onChange={e=>setCode(e.target.value)}/>
    <div className="lab-actions"><Button onClick={()=>setApplied(code.trim().toUpperCase())}>Aplicar</Button><Button variant="glow" onClick={()=>setCode('LAB20')}>Usar cupón de ejemplo</Button></div>
    {applied&&applied!=='LAB20'&&<Feedback kind="error">El código indicado no existe.</Feedback>}
    {applied==='LAB20'&&('benefit' in result?<Feedback kind="success">Cupón aplicado. Ahorro de {pen(result.benefit.amount)}.</Feedback>:<Feedback kind="info">{result.message}</Feedback>)}
    {'progress' in result&&result.progress&&<UnlockProgress progress={result.progress}/>}
  </div>;
}
export function ScheduleExample() {
  const [start,setStart]=useState<number|null>(timestamp);
  const [end,setEnd]=useState<number|null>(timestamp+3_600_000);
  return <div className="lab-market">
    <Field name="lab-start" label="Inicio en Lima" type="datetime-local" value={toLimaInput(start)} onChange={e=>setStart(fromLimaInput(e.target.value))}/>
    <Field name="lab-end" label="Fin en Lima" type="datetime-local" value={toLimaInput(end)} onChange={e=>setEnd(fromLimaInput(e.target.value))}/>
    {start!==null&&end!==null&&(start<end?<Feedback kind="success">Duración de {Math.round((end-start)/60_000)} minutos.</Feedback>:<Feedback kind="error">El fin debe ser posterior al inicio.</Feedback>)}
  </div>;
}
export function BundleExample() {
  const [chosen,setChosen]=useState<string[]>([]);
  const [open,setOpen]=useState(false);
  const components=['Cargador USB-C','Cable trenzado'];
  return <div className="lab-market"><div className="lab-actions"><Gift size={21}/> Combo de demostración <Zap size={17}/></div>
    {components.map(item=><label className="zy-check" key={item}><input type="checkbox" checked={chosen.includes(item)} onChange={event=>setChosen(event.target.checked?[...chosen,item]:chosen.filter(value=>value!==item))}/>{item}</label>)}
    <Stepper labels={['Selección','Confirmación']} current={chosen.length===2?1:0}/>
    <Button disabled={chosen.length<2} onClick={()=>setOpen(true)}>Comprar ahora <ArrowRight size={17}/></Button>
    <Overlay open={open} onClose={()=>setOpen(false)} title="Compra directa de ejemplo"><p>Selección confirmada en el laboratorio.</p><ul>{chosen.map(item=><li key={item}>{item}</li>)}</ul></Overlay>
  </div>;
}
