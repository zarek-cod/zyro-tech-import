import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowDown, Brandmark, Button, Check, ChevronRight } from '@zyro/ui';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ScrollShowcase() {
  const stages = ['Explora la colección', 'Encuadra el detalle', 'Revisa la ficha'];
  return <div className="lab-scroll-demo" tabIndex={0} role="region" aria-label="Demostración de movimiento al desplazar">
    <div className="lab-scroll-lead on-night">
      <Brandmark variant="symbol" alt=""/>
      <span><ArrowDown size={15}/> Desplaza esta vista</span>
    </div>
    <ol className="lab-scroll-stages">
      {stages.map((stage,index)=><li key={stage}><span>{index+1}</span>{stage}</li>)}
    </ol>
  </div>;
}

const timeline = ['Recibido','En diagnóstico','Listo'];
export function MotionTimeline() {
  const [step,setStep]=useState(0);
  const [count,setCount]=useState(0);
  const frame=useRef(0);
  function advance() {
    const next=(step+1)%timeline.length;
    const target=next*50;
    cancelAnimationFrame(frame.current);
    setStep(next);
    if(reduceMotion()) {setCount(target);return;}
    const start=performance.now();
    function tick(now:number) {
      const progress=Math.min(1,(now-start)/420);
      setCount(Math.round(count+(target-count)*(1-(1-progress)**3)));
      if(progress<1)frame.current=requestAnimationFrame(tick);
    }
    frame.current=requestAnimationFrame(tick);
  }
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[]);
  return <>
    <ol className="lab-motion-timeline" aria-label="Etapas de ejemplo">
      {timeline.map((label,index)=><li key={label} aria-current={index===step?'step':undefined} data-complete={index<=step}>
        <span aria-hidden="true">{index<step?<Check size={13}/>:index+1}</span>{label}
      </li>)}
    </ol>
    <div className="lab-actions">
      <strong className="lab-count" aria-hidden="true">{count}%</strong>
      <span className="lab-sr-only" role="status">{timeline[step]} · {step*50}% completado</span>
      <Button variant="glow" onClick={advance}>{step===timeline.length-1?'Reiniciar':'Avanzar'} <ChevronRight size={15}/></Button>
    </div>
  </>;
}

export function LayoutShowcase() {
  const [screen,setScreen]=useState<'coleccion'|'detalle'>('coleccion');
  function open(next:typeof screen) {
    if(next===screen)return;
    if(!document.startViewTransition||reduceMotion()) {setScreen(next);return;}
    const transition=document.startViewTransition(()=>flushSync(()=>setScreen(next)));
    void transition.finished.catch(()=>{});
  }
  return <>
    <div className="lab-actions" aria-label="Vistas de ejemplo" role="group">
      <button className="lab-control" aria-pressed={screen==='coleccion'} onClick={()=>open('coleccion')}>Colección</button>
      <button className="lab-control" aria-pressed={screen==='detalle'} onClick={()=>open('detalle')}>Detalle</button>
    </div>
    <div className="lab-layout-demo" data-screen={screen}>
      <div className="lab-layout-brand"><Brandmark variant="symbol" alt=""/></div>
      <div key={screen} className="lab-layout-caption" aria-live="polite">
        <strong>{screen==='coleccion'?'Catálogo de ejemplo':'Detalle ampliado'}</strong>
        <small>{screen==='coleccion'?'Explora la colección':'Composición del producto'}</small>
      </div>
    </div>
  </>;
}
