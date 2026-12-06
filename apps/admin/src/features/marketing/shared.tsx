import { useEffect, useState } from 'react';
import { toLimaInput, fromLimaInput } from '@zyro/campaigns/clock';
import type { Campaign, Offer, Usage } from '@zyro/campaigns';
import { api, ApiError, Field, Feedback, messageOf } from '@zyro/ui';

export type Market={serverNow:number;demo:boolean;holdMinutes:number;campaigns:Campaign[];offers:Offer[];usage:Record<string,Usage>;legacy:{code:string;percent:number;starts:number;ends:number;active:number}[]};
export function useMarket() {
  const [data,setData]=useState<Market>();
  const [error,setError]=useState('');
  const refresh=()=>api<Market>('/admin/marketing').then(data=>{setData(data);setError('');}).catch(reason=>setError(messageOf(reason)));
  useEffect(()=>{void refresh();},[]);
  return {data,error,refresh};
}
export function LimaField({name,label,value,onChange,required=false}:{name:string;label:string;value:number|null;onChange:(value:number|null)=>void;required?:boolean}) {
  return <Field name={name} label={label} type="datetime-local" step={1} value={toLimaInput(value)} required={required} onChange={event=>onChange(fromLimaInput(event.target.value))}/>;
}
export function StudioErrors({error}:{error:unknown}) {
  if(!error)return null;
  return <Feedback kind="error">{messageOf(error)}{error instanceof ApiError&&Object.keys(error.fields).length>0&&<ul>{Object.entries(error.fields).map(([name,value])=><li key={name}>{value}</li>)}</ul>}</Feedback>;
}
export function exportCsv(name:string,rows:(string|number)[][]) {
  const cells=(values:(string|number)[])=>values.map(value=>{
    const text=String(value),safe=/^[\s]*[=+\-@\t\r]/.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  }).join(',');
  const url=URL.createObjectURL(new Blob(['\ufeff',rows.map(cells).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
