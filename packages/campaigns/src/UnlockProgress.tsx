import type { Progress } from './model';

const pen=new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'});
export function UnlockProgress({progress}:{progress:Progress}) {
  const format=(value:number)=>progress.unit==='money'?pen.format(value/100):String(value);
  return <div className="checkout-progress">
    <strong>{progress.message}</strong><progress value={progress.current} max={progress.goal} aria-label={progress.message}/>
    <span>{format(progress.current)} de {format(progress.goal)}</span>
  </div>;
}
