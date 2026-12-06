import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowRight, Bell, Boxes, Brandmark, Button, ChevronDown, ClipboardList, Command, Feedback, History, LayoutDashboard, LoadingTiles, LogOut, Menu, MessageCircle, Overlay, PanelLeftClose, Search, Settings2, ShieldCheck, Tags, ThemeToggle, api, ApiError, messageOf } from '@zyro/ui';
import { AccessLayout, Login, Security, type Profile } from '../features/users/Auth';
import { limaDate, topics, type CommerceProduct, type Page } from '@zyro/domain';
const Audit = lazy(()=>import('../features/settings/Operations').then(module=>({default:module.Audit})));
const Promotions = lazy(()=>import('../features/settings/Operations').then(module=>({default:module.Promotions})));
const Requests = lazy(()=>import('../features/settings/Operations').then(module=>({default:module.Requests})));
const WhatsAppSettings = lazy(()=>import('../features/settings/Operations').then(module=>({default:module.WhatsAppSettings})));
const Products = lazy(()=>import('../features/products/Products').then(module=>({default:module.Products})));
const Dashboard = lazy(()=>import('../features/dashboard/Dashboard').then(module=>({default:module.Dashboard})));
const ThemeStudio = lazy(()=>import('../features/appearance/ThemeStudio').then(module=>({default:module.ThemeStudio})));

const security='/configuracion/mi-cuenta/seguridad';
const groups=[
  {name:'General',items:[{path:'/',label:'Resumen',icon:LayoutDashboard,owner:false}]},
  {name:'Comercio',items:[{path:'/productos',label:'Catálogo e inventario',icon:Boxes,owner:true},{path:'/promociones',label:'Promociones',icon:Tags,owner:true}]},
  {name:'Atención',items:[{path:'/solicitudes',label:'Solicitudes y pedidos',icon:ClipboardList,owner:false}]},
  {name:'Contenido',items:[{path:'/theme-studio',label:'Theme Studio',icon:Settings2,owner:true}]},
  {name:'Sistema',items:[{path:'/configuracion/whatsapp',label:'WhatsApp',icon:MessageCircle,owner:true},{path:'/auditoria',label:'Auditoría',icon:History,owner:true},
    {path:security,label:'Mi cuenta y seguridad',icon:ShieldCheck,owner:false}]},
];
export function App() {
  const [profile,setProfile]=useState<Profile|null>();
  const [url,setUrl]=useState(location.pathname+location.search);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [collapsed,setCollapsed]=useState(false);
  const [mobile,setMobile]=useState(false);
  const [command,setCommand]=useState(false);
  const [query,setQuery]=useState('');
  const [notifications,setNotifications]=useState(false);
  const [notificationRows,setNotificationRows]=useState<{id:string;code:string;kind:keyof typeof topics;created:number}[]>();
  const [notificationError,setNotificationError]=useState('');
  const [matches,setMatches]=useState<CommerceProduct[]>([]);
  const [setupNotice,setSetupNotice]=useState(false);
  const [demo,setDemo]=useState(false);
  async function load() {
    try {setProfile(await api<Profile>('/auth/session'));}
    catch(error) {
      if(!(error instanceof ApiError&&error.status===401))setError(messageOf(error));
      setProfile(null);
    }
  }
  useEffect(()=>{
    void load();
    api<{demo:boolean}>('/storefront').then(value=>setDemo(value.demo)).catch(()=>{});
    const update=()=>setUrl(location.pathname+location.search);
    const expire=()=>setProfile(null);
    addEventListener('popstate',update);addEventListener('zyro-session-expired',expire);
    return ()=>{removeEventListener('popstate',update);removeEventListener('zyro-session-expired',expire);};
  },[]);
  useEffect(()=>{
    if(!profile)return;
    const timer=setTimeout(()=>setProfile(null),Math.max(0,profile.expires-Date.now()));
    const shortcut=(event:KeyboardEvent)=>{
      if(!profile.mustChange&&(event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setCommand(value=>!value);}
    };
    addEventListener('keydown',shortcut);
    return()=>{clearTimeout(timer);removeEventListener('keydown',shortcut);};
  },[profile]);
  useEffect(()=>{
    if(!notifications||!profile||profile.mustChange)return;
    const controller=new AbortController();
    setNotificationError('');
    api<Page<{id:string;code:string;kind:keyof typeof topics;created:number}>>('/admin/requests/browse',{signal:controller.signal})
      .then(value=>setNotificationRows(value.items.slice(0,6))).catch(error=>{if(!controller.signal.aborted)setNotificationError(messageOf(error));});
    return()=>controller.abort();
  },[notifications,profile]);
  useEffect(()=>{
    if(!command||query.trim().length<2||profile?.role!=='owner'){setMatches([]);return;}
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      api<Page<CommerceProduct>>('/admin/catalog/browse?size=5&q='+encodeURIComponent(query.trim()),{signal:controller.signal})
        .then(result=>setMatches(result.items)).catch(()=>{});
    },180);
    return()=>{clearTimeout(timer);controller.abort();};
  },[command,query,profile?.role]);
  function navigate(path:string) {
    history.pushState(null,'',path);setUrl(path);setMobile(false);setCommand(false);setQuery('');
    requestAnimationFrame(()=>{window.scrollTo(0,0);document.getElementById('admin-title')?.focus();});
  }
  async function logout() {
    setBusy(true);setError('');
    try {await api('/auth/logout',{method:'POST'});setProfile(null);setSetupNotice(false);}
    catch(error){if(error instanceof ApiError&&error.status===401)setProfile(null);else setError(messageOf(error));}
    finally{setBusy(false);}
  }
  if(profile===undefined)return <main className="admin-loading"><Brandmark variant="symbol"/><p role="status">Verificando sesión…</p></main>;
  if(!profile)return <Login onLogin={current=>{setError('');setProfile(current);if(location.pathname==='/login')navigate('/');void load();}}/>;
  if(profile.mustChange)return <AccessLayout setup>
    <Security profile={profile} onProfile={updated=>{setProfile(updated);if(updated&&!updated.mustChange)setSetupNotice(true);}}/>
    <Button variant="glow" className="setup-logout" loading={busy} onClick={logout}><LogOut size={16}/>Cerrar sesión</Button>
    {error&&<Feedback kind="error">{error}</Feedback>}
  </AccessLayout>;
  const path=url.split('?')[0];
  const search=new URLSearchParams(url.split('?')[1]??'');
  const available=groups.flatMap(group=>group.items).filter(item=>!item.owner||profile.role==='owner');
  const active=available.find(item=>item.path===path)??available[0];
  const group=groups.find(entry=>entry.items.some(item=>item.path===active.path));
  const nav=<nav aria-label="Administración">{groups.map(group=>{
    const items=group.items.filter(item=>available.some(value=>value.path===item.path));
    return items.length?<div className="admin-nav-group" key={group.name}><span>{group.name}</span>
      {items.map(item=><a key={item.path} href={item.path} className="admin-nav-item" aria-current={item.path===active.path?'page':undefined}
        title={item.label} onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();navigate(item.path);}}>
        <item.icon size={19} aria-hidden="true"/><span>{item.label}</span>
      </a>)}</div>:null;
  })}</nav>;
  return <div className="admin-shell" data-collapsed={collapsed}>
    <aside className="admin-sidebar">
      <div className="admin-identity"><Brandmark variant={collapsed?'symbol':'horizontal'}/><button className="zy-icon-button admin-collapse"
        aria-label={collapsed?'Expandir menú':'Colapsar menú'} onClick={()=>setCollapsed(!collapsed)}><PanelLeftClose size={18}/></button></div>
      {nav}
      <div className="admin-sidebar-footer"><div className="admin-avatar" aria-hidden="true">{profile.username[0].toUpperCase()}</div><div className="admin-sidebar-person">
        <strong>{profile.username}</strong><small>{profile.role==='owner'?'Propietario':'Operador'}</small></div></div>
    </aside>
    <div className="admin-main">
      <header className="admin-top">
        <div className="admin-top-start"><button className="zy-icon-button admin-mobile" aria-label="Abrir menú" onClick={()=>setMobile(true)}><Menu size={22}/></button>
          <span>{group?.name}</span><span>/</span><strong>{active.label}</strong>{demo&&<small className="admin-chip">DEMO</small>}</div>
        <div className="admin-top-actions">
          <button type="button" className="admin-command" onClick={()=>setCommand(true)} aria-label="Buscar o ir a un módulo"><Search size={17}/><span>Buscar módulo</span><kbd><Command size={12}/> K</kbd></button>
          <button className="zy-icon-button" aria-label="Notificaciones" onClick={()=>setNotifications(true)}><Bell size={20}/></button>
          <ThemeToggle iconOnly/>
          <details className="admin-profile"><summary aria-label="Menú de perfil"><span className="admin-avatar">{profile.username[0].toUpperCase()}</span><ChevronDown size={15}/></summary>
            <div><strong>{profile.username}</strong><button className="admin-link-button" onClick={()=>navigate(security)}>Mi cuenta</button><button className="admin-link-button" disabled={busy} onClick={logout}><LogOut size={16}/> Cerrar sesión</button></div>
          </details>
        </div>
      </header>
      <main className="admin-workspace">
        <div className="admin-page-title"><div><h1 id="admin-title" tabIndex={-1}>{active.label}</h1>
          {active.path==='/'&&<p>Actividad comercial, inventario y atención.</p>}</div>
          {active.path==='/'&&profile.role==='owner'&&<Button variant="glow" onClick={()=>navigate('/productos?crear=1')}><Boxes size={17}/> Nuevo producto</Button>}</div>
        {setupNotice&&<Feedback kind="success">Contraseña actualizada. Tu cuenta está lista. <button className="admin-link-button" onClick={()=>setSetupNotice(false)}>Cerrar aviso</button></Feedback>}
        {error&&<Feedback kind="error">{error}</Feedback>}
        <Suspense fallback={<LoadingTiles count={3}/>}>{active.path==='/productos'?<Products key={url} create={search.has('crear')} initialId={search.get('editar')??undefined}/>:
          active.path==='/solicitudes'?<Requests initial={search.get('solicitud')??''}/>:
          active.path==='/promociones'?<Promotions/>:active.path==='/configuracion/whatsapp'?<WhatsAppSettings/>:
          active.path==='/auditoria'?<Audit/>:active.path==='/theme-studio'?<ThemeStudio/>:
          active.path===security?<Security profile={profile} onProfile={setProfile}/>:<Dashboard owner={profile.role==='owner'} navigate={navigate}/>}</Suspense>
      </main>
    </div>
    <Overlay open={mobile} onClose={()=>setMobile(false)} title="Administración" placement="left"><div className="admin-mobile-nav">{nav}</div></Overlay>
    <Overlay open={command} onClose={()=>setCommand(false)} title="Ir a un módulo">
      <label className="zy-field">Buscar módulo o producto<input autoFocus type="search" value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{
        const result=available.find(item=>item.label.toLowerCase().includes(query.toLowerCase()));
        if(event.key==='Enter'&&result)navigate(result.path);
        else if(event.key==='Enter'&&matches[0])navigate('/productos?editar='+matches[0].id);
      }}/></label>
      <div className="admin-command-results">{available.filter(item=>item.label.toLowerCase().includes(query.toLowerCase())).map(item=>
        <button key={item.path} type="button" onClick={()=>navigate(item.path)}><item.icon size={18}/>{item.label}<ArrowRight size={17}/></button>)}
        {matches.map(item=><button key={item.id} type="button" onClick={()=>navigate('/productos?editar='+item.id)}><Boxes size={18}/>{item.name||'Borrador sin nombre'}<ArrowRight size={17}/></button>)}</div>
    </Overlay>
    <Overlay open={notifications} onClose={()=>setNotifications(false)} title="Centro de atención" placement="right">
      {notificationError?<Feedback kind="error">{notificationError}</Feedback>:notificationRows?.length?<ul className="admin-list">{notificationRows.map(item=><li key={item.id}>
        <div><strong>{topics[item.kind]} · {item.code}</strong><p>{limaDate(item.created)}</p></div>
        <button className="admin-link-button" type="button" onClick={()=>{setNotifications(false);navigate('/solicitudes?solicitud='+item.id);}}>Abrir <ArrowRight size={15}/></button></li>)}</ul>:
        notificationRows?<p>No hay solicitudes recientes.</p>:<p role="status">Cargando actividad reciente…</p>}
      <div className="admin-command-results">
        <button onClick={()=>{setNotifications(false);navigate('/solicitudes');}}><ClipboardList size={19}/>Revisar solicitudes y pedidos<ArrowRight size={17}/></button>
        {profile.role==='owner'&&<button onClick={()=>{setNotifications(false);navigate('/configuracion/whatsapp');}}><MessageCircle size={19}/>Consultar avisos de WhatsApp<ArrowRight size={17}/></button>}
      </div>
    </Overlay>
  </div>;
}
