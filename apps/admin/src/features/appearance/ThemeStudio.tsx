import { useEffect, useState, type CSSProperties } from 'react';
import { activeCampaigns, campaignImages, defaultStudio, limaDate, surfaceContrast, themePresets, type Campaign, type Studio } from '@zyro/domain';
import { ArrowDown, ArrowRight, ArrowUp, Brandmark, Button, Download, Feedback, Field, GripVertical, Monitor, Moon, Overlay, Plus, RotateCcw, Save, Smartphone, Sun, Trash2, api, messageOf } from '@zyro/ui';

type Versions = {id:string; created:number}[];
const fields = [['light','Acento claro'],['dark','Acento oscuro'],['surfaceLight','Fondo claro'],['surfaceDark','Fondo oscuro']] as const;
const dateInput = (time:number|null)=>time===null?'':new Date(time-5*3_600_000).toISOString().slice(0,16);
const dateValue = (input:string)=>input ? Date.parse(input+'-05:00') : null;
const images:Record<Campaign['image'],string>={hero:'Celulares',new:'Novedades',offers:'Ofertas',renewed:'Seminuevos',audio:'Audio',repair:'Servicio técnico',holiday:'Navidad'};
const targets:Campaign['href'][]=['/catalogo/','/celulares/','/seminuevos/','/accesorios/','/promociones/','/novedades/','/servicio-tecnico/','/contacto/'];

export function ThemeStudio() {
  const [draft,setDraft]=useState<Studio>(defaultStudio);
  const [versions,setVersions]=useState<Versions>([]);
  const [selected,setSelected]=useState('');
  const [style,setStyle]=useState<'light'|'dark'>('light');
  const [screen,setScreen]=useState<'wide'|'mobile'>('wide');
  const [tab,setTab]=useState<'identity'|'campaigns'|'versions'>('identity');
  const [preview,setPreview]=useState('');
  const [picked,setPicked]=useState('');
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [publishing,setPublishing]=useState(false);
  async function load() {
    try {
      const result=await api<{draft:Studio;versions:Versions}>('/admin/studio');
      setDraft(result.draft);setVersions(result.versions);
    } catch(error){setError(messageOf(error));}
  }
  useEffect(()=>{void load();},[]);
  const ratio=surfaceContrast(style==='dark'?draft.dark:draft.light,style==='dark'?draft.surfaceDark:draft.surfaceLight);
  const active=activeCampaigns(draft);
  const sample=draft.campaigns.find(item=>item.id===preview)??active[0]??draft.campaigns[0]??defaultStudio.campaigns[0];
  const current=draft.campaigns.find(item=>item.id===selected);
  const set=<K extends keyof Studio>(key:K,value:Studio[K])=>setDraft(previous=>({...previous,[key]:value}));
  function campaign<K extends keyof Campaign>(key:K,value:Campaign[K]) {
    setDraft(previous=>({...previous,campaigns:previous.campaigns.map(item=>item.id===selected?{...item,[key]:value}:item)}));
  }
  function order(item:string,index:number) {
    const entry=draft.campaigns.find(candidate=>candidate.id===item);
    if(!entry)return;
    const collection=draft.campaigns.filter(candidate=>candidate.id!==item);
    collection.splice(index,0,entry);
    set('campaigns',collection);
  }
  async function save(publish=false) {
    setLoading(true);setNotice('');setError('');
    try {
      await api('/admin/studio/'+(publish?'publish':'draft'),{method:publish?'POST':'PUT',data:draft});
      setPublishing(false);
      if(publish) await load();
      setNotice(publish?'Tema y campañas publicados en este entorno.':'Borrador guardado.');
    } catch(error){setError(messageOf(error));}
    finally{setLoading(false);}
  }
  const previewTokens={
    '--preview-action':style==='dark'?draft.dark:draft.light,
    '--preview-bg':style==='dark'?draft.surfaceDark:draft.surfaceLight,
    '--preview-text':style==='dark'?'var(--night-text)':'var(--preview-ink)',
    '--preview-radius':draft.radius+'px',
    '--preview-veil':draft.gradient/150,
    '--preview-motion':draft.motion*3+'ms',
    '--preview-heading':draft.font==='space'?"'Space Grotesk Variable',system-ui":draft.font==='manrope'?'var(--font-body)':'system-ui',
  } as CSSProperties;
  return <div className="studio admin-stack">
    <div className="studio-toolbar admin-card">
      <div><h2>Apariencia de la tienda</h2><p>Prueba los cambios y publica cuando el tema esté listo.</p></div>
      <div className="admin-actions">
        <button className="admin-link-button" type="button" onClick={()=>{
          const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}));
          const link=document.createElement('a');link.href=url;link.download='zyro-theme-v2.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        }}><Download size={17}/>Exportar</button>
        <Button variant="glow" loading={loading} onClick={()=>void save()}><Save size={16}/>Guardar borrador</Button>
        <Button onClick={()=>setPublishing(true)}>Publicar tema <ArrowRight size={16}/></Button>
      </div>
    </div>
    {notice&&<Feedback kind="success">{notice}</Feedback>}{error&&<Feedback kind="error">{error}</Feedback>}
    <div className="studio-layout">
      <div className="admin-card studio-controls">
        <div className="admin-segmented" aria-label="Ajustes del tema">{([['identity','Identidad'],['campaigns','Campañas'],['versions','Versiones']] as const).map(([value,label])=>
          <button key={value} type="button" aria-pressed={tab===value} onClick={()=>setTab(value)}>{label}</button>)}</div>
        {tab==='identity'&&<div className="zy-form">
          <section><h3>Presets</h3><div className="studio-presets">{Object.entries(themePresets).map(([name,value])=><button key={name} type="button"
            aria-pressed={draft.light===value.light&&draft.dark===value.dark} onClick={()=>setDraft(previous=>({...previous,...value}))}><i style={{background:value.light}}/>{name}</button>)}</div></section>
          <section><h3>Paleta clara y oscura</h3><div className="studio-colors">{fields.map(([key,label])=><label key={key}>
            <span>{label}</span><input type="color" value={draft[key]} onChange={event=>set(key,event.target.value)}/><code>{draft[key]}</code>
          </label>)}</div><small role="status">Contraste del acento en vista previa · {ratio.toFixed(2)}:1</small></section>
          <section className="zy-form">
            <label className="zy-field">Tipografía<select className="zy-select" value={draft.font} onChange={event=>set('font',event.target.value as Studio['font'])}><option value="space">Space Grotesk</option><option value="manrope">Manrope</option><option value="system">Sistema</option></select></label>
            <label className="zy-field">Logotipo para la cabecera<select className="zy-select" value={draft.logo} onChange={event=>set('logo',event.target.value as Studio['logo'])}>
              <option value="horizontal">Logotipo horizontal</option><option value="symbol">Isotipo Z</option></select></label>
            <label className="zy-field">Profundidad de superficies<select className="zy-select" value={draft.effect} onChange={event=>set('effect',event.target.value as Studio['effect'])}>
              <option value="soft">Suave</option><option value="strong">Marcada</option><option value="flat">Plana</option></select></label>
            {([['radius','Radio de tarjetas',4,30],['gradient','Intensidad del degradado',0,100],['motion','Duración de transiciones',0,100]] as const).map(([key,label,min,max])=>
              <label key={key} className="studio-range"><span>{label}<output>{draft[key]}{key==='radius'?' px':'%'}</output></span>
                <input type="range" min={min} max={max} value={draft[key]} onChange={event=>set(key,Number(event.target.value))}/></label>)}
            <label className="zy-check"><input type="checkbox" checked={draft.compact} onChange={event=>set('compact',event.target.checked)}/>Espaciado compacto entre secciones</label>
            <Field name="studio-top" label="Mensaje superior" value={draft.announcement} maxLength={105} onChange={event=>set('announcement',event.target.value)}/>
            <Field name="studio-footer" label="Texto de pie de página" value={draft.footer} maxLength={110} onChange={event=>set('footer',event.target.value)}/>
          </section>
        </div>}
        {tab==='campaigns'&&<div className="zy-form">
          <p>Gestiona la escena y los beneficios de Navidad en <a href="/campanas">Campaign Studio</a>. Aquí puedes editar los banners editoriales de la portada.</p>
          <div className="admin-heading"><h3>Banners</h3><Button variant="glow" disabled={draft.campaigns.length>=8} onClick={()=>{
            const id='banner-'+Date.now().toString(36);
            set('campaigns',[...draft.campaigns,{id,title:'Nueva campaña',subtitle:'',image:'hero',href:'/catalogo/',cta:'Ver catálogo',enabled:false,start:null,end:null}]);
            setSelected(id);setPreview(id);
          }}><Plus size={16}/>Agregar</Button></div>
          <ul className="studio-campaign-list">{draft.campaigns.map((item,index)=>
            <li key={item.id} draggable onDragStart={()=>setPicked(item.id)} onDragOver={event=>event.preventDefault()}
              onDrop={()=>{if(picked&&picked!==item.id)order(picked,index);setPicked('');}}>
              <GripVertical size={16}/><button className="admin-link-button" title={item.title} aria-pressed={selected===item.id}
                onClick={()=>{setSelected(item.id);setPreview(item.id);}}>{item.title}</button>
              <button className="zy-icon-button" type="button" disabled={index===0} aria-label={'Subir '+item.title} onClick={()=>order(item.id,index-1)}><ArrowUp size={15}/></button>
              <button className="zy-icon-button" type="button" disabled={index===draft.campaigns.length-1} aria-label={'Bajar '+item.title} onClick={()=>order(item.id,index+1)}><ArrowDown size={15}/></button>
            </li>)}</ul>
          {current&&<section className="zy-form">
            <Field name="campaign-title" maxLength={64} label="Título" value={current.title} onChange={event=>campaign('title',event.target.value)}/>
            <Field name="campaign-subtitle" maxLength={125} label="Texto comercial" value={current.subtitle} onChange={event=>campaign('subtitle',event.target.value)}/>
            <Field name="campaign-action" maxLength={30} label="Texto del botón" value={current.cta} onChange={event=>campaign('cta',event.target.value)}/>
            <label className="zy-field">Imagen editorial<select className="zy-select" value={current.image} onChange={event=>campaign('image',event.target.value as Campaign['image'])}>
              {Object.entries(images).filter(([key])=>key!=='holiday'||current.image==='holiday').map(([key,name])=><option key={key} value={key}>{key==='holiday'?name+' (histórico)':name}</option>)}</select></label>
            <label className="zy-field">Destino<select className="zy-select" value={current.href} onChange={event=>campaign('href',event.target.value as Campaign['href'])}>
              {targets.map(value=><option key={value}>{value}</option>)}</select></label>
            <Field name="campaign-start" label="Inicio (Lima)" type="datetime-local" value={dateInput(current.start)} onChange={event=>campaign('start',dateValue(event.target.value))}/>
            <Field name="campaign-end" label="Fin (Lima)" type="datetime-local" value={dateInput(current.end)} onChange={event=>campaign('end',dateValue(event.target.value))}/>
            <label className="zy-check"><input type="checkbox" checked={current.enabled} onChange={event=>campaign('enabled',event.target.checked)}/>Habilitar campaña</label>
            <button className="admin-link-button" onClick={()=>{set('campaigns',draft.campaigns.filter(item=>item.id!==current.id));setSelected('');setPreview('');}}><Trash2 size={16}/>Retirar del borrador</button>
          </section>}
        </div>}
        {tab==='versions'&&<section><h3>Temas publicados</h3>{!versions.length?<p>Todavía no se ha publicado una versión.</p>:
          <ul className="admin-list">{versions.map(item=><li key={item.id}>{limaDate(item.created)}<button className="admin-link-button" onClick={async()=>{
            try {setDraft(await api('/admin/studio/restore/'+item.id,{method:'POST'}));setNotice('Versión recuperada como borrador.');setTab('identity');}
            catch(error){setError(messageOf(error));}
          }}><RotateCcw size={15}/>Restaurar</button></li>)}</ul>}</section>}
      </div>
      <div className="admin-card studio-preview">
        <div className="admin-heading"><h2>Vista previa</h2>
          <div className="admin-actions"><div className="admin-segmented" aria-label="Tamaño de la vista previa">
            <button aria-label="Escritorio" aria-pressed={screen==='wide'} onClick={()=>setScreen('wide')}><Monitor size={18}/></button>
            <button aria-label="Móvil" aria-pressed={screen==='mobile'} onClick={()=>setScreen('mobile')}><Smartphone size={18}/></button>
          </div><div className="admin-segmented" aria-label="Tema de la vista previa">
            <button aria-label="Claro" aria-pressed={style==='light'} onClick={()=>setStyle('light')}><Sun size={18}/></button>
            <button aria-label="Oscuro" aria-pressed={style==='dark'} onClick={()=>setStyle('dark')}><Moon size={18}/></button>
          </div></div>
        </div>
        <div className="studio-canvas" data-screen={screen} data-style={style} data-theme={style} data-depth={draft.effect} style={previewTokens}>
          <div className="studio-announcement">{draft.announcement||'ZYRO TECH IMPORT'}</div>
          <div className="studio-canvas-header"><Brandmark variant={draft.logo}/><span>Catálogo</span><span>Atención</span></div>
          <div className="studio-canvas-hero">
            <img src={campaignImages[sample.image]} alt=""/>
            <div><h3>{sample.title}</h3><p>{sample.subtitle}</p><span>{sample.cta} <ArrowRight size={14}/></span></div>
          </div>
          <div className="studio-sample-grid">
            {(['celulares','audio','accesorios'] as const).map((item,index)=><div key={item}><img src={'/editorial/'+item+'.webp'} alt=""/><strong>{['Celulares','Audio','Accesorios'][index]}</strong></div>)}
          </div>
          <div className="studio-canvas-footer">{draft.footer||'ZYRO TECH IMPORT'}</div>
        </div>
        {draft.campaigns.length>0&&<label className="zy-field studio-preview-select">Campaña en previsualización<select className="zy-select" value={sample.id} onChange={event=>setPreview(event.target.value)}>
          {draft.campaigns.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      </div>
    </div>
    <Overlay open={publishing} onClose={()=>setPublishing(false)} title="Publicar tema y campañas">
      <p>Se aplicarán los tokens y banners de este borrador a la tienda de este entorno.</p>
      <div className="admin-actions"><Button variant="glow" onClick={()=>setPublishing(false)}>Cancelar</Button>
        <Button loading={loading} onClick={()=>void save(true)}>Confirmar publicación</Button></div>
    </Overlay>
  </div>;
}
