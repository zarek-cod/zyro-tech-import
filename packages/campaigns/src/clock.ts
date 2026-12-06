import { useEffect, useState } from 'react';

const offset=18_000_000;
export const toLimaInput=(instant:number|null)=>instant===null?'':new Date(instant-offset).toISOString().slice(0,19);
export function fromLimaInput(value:string) {
  if(!value)return null;
  const parsed=Date.parse(value+'-05:00');
  return Number.isFinite(parsed)?parsed:null;
}
export const limaInstant=(instant:number)=>new Intl.DateTimeFormat('es-PE',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Lima'}).format(instant);
export function useServerClock(serverNow:number|undefined,fixed=false) {
  const [now,setNow]=useState(serverNow??0);
  useEffect(()=>{
    if(serverNow===undefined)return;
    const anchor=performance.now();
    const current=()=>setNow(serverNow+(fixed?0:performance.now()-anchor));
    current();
    if(fixed)return;
    const timer=window.setInterval(current,1000);
    document.addEventListener('visibilitychange',current);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',current);};
  },[serverNow,fixed]);
  return now;
}
