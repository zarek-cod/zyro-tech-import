import type { ReactNode } from 'react';
import type { Campaign } from '../../model';
import { Snow } from './Snow';
import { christmasTheme } from './manifest';
import './christmas.css';
export function FestivalClock({end,now}:{end:number;now:number}) {
  const seconds=Math.max(0,Math.ceil((end-now)/1000));
  const values=[[Math.floor(seconds/86400),'días'],[Math.floor(seconds/3600)%24,'horas'],[Math.floor(seconds/60)%60,'min'],[seconds%60,'seg']] as const;
  return <div className="festival-clock" role="timer" aria-label="Tiempo restante de campaña">
    {values.map(([value,label])=><span key={label}><strong key={value}>{String(value).padStart(2,'0')}</strong><small>{label}</small></span>)}
  </div>;
}
export default function ChristmasScene({campaign,now,children,compact=false}:{campaign:Campaign;now:number;children?:ReactNode;compact?:boolean}) {
  return <section className="christmas-scene on-night" data-compact={compact} aria-labelledby="christmas-title">
    <img className="christmas-image" src={christmasTheme.image} alt="" width="1600" height="680" fetchPriority={compact?'low':'high'}/>
    {campaign.visual.lights&&<div className="christmas-lights" aria-hidden="true"/>}
    {campaign.visual.enabled&&<Snow config={campaign.visual}/>}
    <div className="christmas-copy">
      <p className="christmas-kicker"><span aria-hidden="true">✦</span> ZYRO TECH IMPORT <span aria-hidden="true">/</span> Christmas Edition</p>
      {compact?<h2 id="christmas-title">{campaign.name}</h2>:<h1 id="christmas-title">{campaign.name}</h1>}
      <p>{campaign.description}</p>
      {campaign.end>now&&<FestivalClock end={campaign.end} now={now}/>}
      {children}
    </div>
  </section>;
}
