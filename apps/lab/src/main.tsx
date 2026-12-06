import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { normalizePhone } from '@zyro/domain';
import { ArrowRight, ArrowUpRight, Beaker, Brandmark, Button, Check, ChevronLeft, ChevronRight, ClipboardList, Eye, Feedback, Field, FormErrors, Gauge, Heart, Layers3, LoadingTiles, Menu, Monitor, Overlay, Package, PasswordRules, PhotoInput, Search, ShoppingBag, Sparkles, Stepper, Tags, ThemeToggle, X, useFormErrors } from '@zyro/ui';
import '@zyro/config/fonts';
import '@zyro/config/theme.css';
import '@zyro/ui/styles.css';
import { LayoutShowcase, MotionTimeline, ScrollShowcase } from './MotionExamples';
import { BundleExample, CouponExample, ScheduleExample, WinterExample } from './MarketingExamples';
import './lab.css';

type Example={id:string;title:string;description:string;content:ReactNode;code?:string;access?:string};
function ExampleCard({item}:{item:Example}) {
  return <article className="lab-example" id={item.id}>
    <div className="lab-example-head"><h3>{item.title}</h3><p>{item.description}</p></div>
    <div className="lab-stage">{item.content}</div>
    <details><summary>Uso y accesibilidad</summary><p>{item.access??'Se puede recorrer con Tab. Las transiciones respetan la preferencia de movimiento reducido.'}</p>
      {item.code&&<pre><code>{item.code}</code></pre>}
    </details>
  </article>;
}

function FormDemo() {
  const [phone,setPhone]=useState('');
  const [notes,setNotes]=useState('');
  const form=useFormErrors('demo-');
  const [mode,setMode]=useState<'idle'|'working'|'success'|'offline'>('idle');
  const [offline,setOffline]=useState(false);
  const timer=useRef<number|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  function validate() {
    if(mode==='working')return;
    if(!normalizePhone(phone)){form.show({phone:'Ingresa un teléfono válido con su prefijo internacional.'});return;}
    form.setErrors({});setMode('working');
    timer.current=window.setTimeout(()=>setMode(offline?'offline':'success'),450);
  }
  return <form className="zy-form" noValidate onSubmit={event=>{event.preventDefault();validate();}}>
    <FormErrors errors={form.errors} idPrefix="demo-"/>
    <Stepper labels={['Contacto','Validación','Confirmación']} current={mode==='success'?2:mode==='working'?1:0}/>
    <Field name="phone" id="demo-phone" type="tel" label="Teléfono" value={phone} error={form.errors.phone} valid={!!normalizePhone(phone)}
      onChange={event=>{setPhone(event.target.value);form.clear('phone');}}/>
    <Field multiline name="notes" id="demo-notes" label="Notas" value={notes} maxLength={120} hint={notes.length+' / 120'} onChange={event=>setNotes(event.target.value)}/>
    <label className="zy-check"><input type="checkbox" checked={offline} onChange={event=>setOffline(event.target.checked)}/>Simular pérdida de conexión</label>
    <div className="lab-actions"><Button loading={mode==='working'} type="submit">Validar</Button>
      {mode==='working'&&<button type="button" className="zy-text-button" onClick={()=>{clearTimeout(timer.current);setMode('idle');}}>Cancelar</button>}</div>
    {mode==='working'&&<LoadingTiles count={1}/>}
    {mode==='success'&&<Feedback kind="success">Datos válidos.</Feedback>}
    {mode==='offline'&&<Feedback kind="error">Sin conexión. Los datos siguen en el formulario. <button type="button" className="zy-text-button" onClick={validate}>Reintentar</button></Feedback>}
  </form>;
}

const sections=[
  {id:'acciones',label:'Botones y feedback',icon:Sparkles},
  {id:'formularios',label:'Formularios',icon:ClipboardList},
  {id:'navegacion',label:'Navegación y modales',icon:Layers3},
  {id:'comercio',label:'Comercio',icon:ShoppingBag},
  {id:'datos',label:'Datos y progreso',icon:Gauge},
  {id:'movimiento',label:'Animaciones',icon:Eye},
  {id:'marketing',label:'Campañas y cupones',icon:Tags},
];
function Lab() {
  const [active,setActive]=useState(sections[0].id);
  const [search,setSearch]=useState('');
  const [mobile,setMobile]=useState(false);
  const [password,setPassword]=useState('');
  const [files,setFiles]=useState<File[]>([]);
  const [photoError,setPhotoError]=useState('');
  const [dialog,setDialog]=useState(false);
  const [drawer,setDrawer]=useState(false);
  const [toast,setToast]=useState(false);
  const [favorite,setFavorite]=useState(false);
  const [cart,setCart]=useState(0);
  const [change,setChange]=useState<'idle'|'loading'|'done'>('idle');
  const [tab,setTab]=useState('Resumen');
  const [progress,setProgress]=useState(66);
  const [hover,setHover]=useState(false);
  const [slide,setSlide]=useState(0);
  const [strength,setStrength]=useState(55);
  const [motion,setMotion]=useState(true);
  const [selectedDay,setSelectedDay]=useState(2);
  const [login,setLogin]=useState(false);
  const [show,setShow]=useState(false);
  const [field,setField]=useState('');
  const [contrast,setContrast]=useState(false);
  const [count,setCount]=useState(0);
  const switcher=useRef<number|undefined>(undefined);
  const presets=['Acero','Ultramarino','Titanio'];
  const chart=[22,52,38,80,63,43,72];
  useEffect(()=>()=>clearTimeout(switcher.current),[]);
  useEffect(()=>{
    if(!toast)return;
    const timer=setTimeout(()=>setToast(false),4500);
    return()=>clearTimeout(timer);
  },[toast]);
  const categories:Record<string,Example[]>={
    marketing:[
      {id:'winter-preview',title:'Christmas Edition',description:'Nieve con intensidad ajustable, destellos, contador y finalización.',content:<WinterExample/>},
      {id:'coupon-progress',title:'Cupón y progreso de compra',description:'Prueba códigos, cantidades y descuentos con las reglas del motor comercial.',content:<CouponExample/>},
      {id:'commercial-range',title:'Rango de fecha y hora',description:'Edita la vigencia en hora de Lima.',content:<ScheduleExample/>},
      {id:'bundle-flow',title:'Combo y compra directa',description:'Selecciona las variantes y prueba la confirmación.',content:<BundleExample/>},
    ],
    acciones:[
      {id:'liquid',title:'Liquid fill y Glow border',description:'Variantes de acción con relleno y foco visible.',content:<div className="lab-actions">
        <Button variant="liquid" onClick={()=>setToast(true)}>Liquid fill <ArrowRight size={17}/></Button><Button variant="glow" onClick={()=>setToast(true)}>Glow border</Button><Button disabled>Desactivado</Button></div>,
        code:'<Button variant="liquid">Explorar catálogo</Button>'},
      {id:'morph',title:'Carga y confirmación',description:'Un botón registra la carga y cambia de contenido al terminar.',content:<button className="lab-morph" data-state={change}
        disabled={change==='loading'} onClick={()=>{if(change==='done'){setChange('idle');return;}setChange('loading');switcher.current=window.setTimeout(()=>setChange('done'),700);}}>
        {change==='loading'?<span className="zy-spinner" role="status" aria-label="Cargando"/>:change==='done'?<><Check size={18}/>Completado</>:<>Guardar<ArrowRight size={17}/></>}</button>,
        access:'El estado de carga se anuncia y el control bloquea envíos repetidos.'},
      {id:'toasts',title:'Avisos y estados',description:'Alerta persistente y aviso temporal que se puede cerrar.',content:<div className="zy-form">
        <Button variant="glow" onClick={()=>setToast(true)}>Mostrar aviso</Button><Feedback kind="success">Cambios guardados en el ejemplo.</Feedback><Feedback kind="error">Revisa los datos ingresados.</Feedback>
      </div>},
      {id:'ripple',title:'Ripple y magnetismo visual',description:'El control mantiene su área táctil mientras anima su superficie.',content:<div className="lab-actions">
        <button className="lab-ripple" onClick={()=>setCount(value=>value+1)}><span key={count}/>Accionar {count||''}</button>
        <button className="lab-magnet" onPointerMove={event=>{const o=event.currentTarget.getBoundingClientRect();event.currentTarget.style.setProperty('--target-x',(event.clientX-o.x-o.width/2)/8+'px');}}
          onPointerLeave={event=>event.currentTarget.style.setProperty('--target-x','0px')} onClick={()=>setToast(true)}>Acercar cursor <Sparkles size={17}/></button></div>},
    ],
    formularios:[
      {id:'validation',title:'Validación, pasos y reintento',description:'Un formulario interactivo que conserva los datos al fallar.',content:<FormDemo/>,code:'<Field label="Teléfono" error={error} valid={valid} />'},
      {id:'password',title:'Fortaleza de contraseña',description:'Indicador y requisitos que se actualizan al escribir.',content:<div className="zy-form"><Field name="lab-password" type="password" label="Contraseña de demostración" value={password} onChange={event=>setPassword(event.target.value)}/>
        <PasswordRules value={password}/></div>},
      {id:'uploads',title:'Dropzone y fotos',description:'Validación de formato y vista previa local.',content:<PhotoInput files={files} error={photoError} onChange={(next,error)=>{setFiles(next);setPhotoError(error);}}/>},
      {id:'floating',title:'Etiqueta flotante',description:'La etiqueta permanece visible cuando tiene contenido o foco.',content:<label className="lab-floating"><input value={field} placeholder=" " onChange={event=>setField(event.target.value)}/><span>Nombre de ejemplo</span></label>},
    ],
    navegacion:[
      {id:'tabs',title:'Selector animado',description:'Estados seleccionados para cambiar el contenido visible.',content:<><div className="lab-tabs" role="group" aria-label="Sección">{['Resumen','Variantes','Fotos'].map(value=>
        <button key={value} type="button" aria-pressed={tab===value} onClick={()=>setTab(value)}>{value}</button>)}</div><p key={tab} className="lab-reveal">{tab} del producto</p></>},
      {id:'dialog',title:'Modal y drawer',description:'Primitivas nativas con cierre por teclado y control de foco.',content:<div className="lab-actions">
        <Button onClick={()=>setDialog(true)}>Confirmar limpieza</Button><Button variant="glow" onClick={()=>setDrawer(true)}>Abrir drawer</Button></div>,
        access:'Escape cierra el diálogo y devuelve el foco al control que lo abrió.'},
      {id:'tooltip',title:'Tooltip y badges',description:'Ayuda contextual accesible con cursor y teclado.',content:<div className="lab-actions">
        <span className="lab-tooltip"><button className="zy-icon-button" aria-describedby="lab-tip" title="Información"><Eye size={20}/></button><span id="lab-tip" role="tooltip">Ver detalles de la ficha.</span></span>
        <span className="lab-badge">Disponible</span><span className="lab-badge warning">Últimas unidades</span>
      </div>},
      {id:'auth',title:'Acceso y configuración',description:'Patrón visual de la pantalla de acceso.',content:<Button variant="glow" onClick={()=>setLogin(true)}><Monitor size={17}/>Abrir vista previa</Button>},
    ],
    comercio:[
      {id:'product',title:'Tarjeta, zoom y favorito',description:'La imagen cambia de escala al pasar el cursor o al activar zoom.',content:<div className="lab-product">
        <div className="lab-product-media" data-zoom={hover}><Brandmark variant="symbol" alt="Isotipo de muestra"/>
          <button className="zy-icon-button" aria-pressed={favorite} aria-label={favorite?'Quitar favorito':'Guardar favorito'} onClick={()=>setFavorite(!favorite)}><Heart size={19} fill={favorite?'currentColor':'none'}/></button>
          <button className="zy-icon-button" aria-pressed={hover} aria-label="Alternar zoom" onClick={()=>setHover(!hover)}><Search size={19}/></button></div>
        <div><strong>Ficha de muestra</strong><span>Ejemplo de ZYRO UI</span></div></div>},
      {id:'cart',title:'Mini cart y contador',description:'El contador anima la incorporación de una unidad.',content:<div className="lab-actions">
        <Button onClick={()=>{setCart(value=>value+1);setToast(true);}}><ShoppingBag size={18}/>Agregar</Button>
        <button className="zy-icon-button lab-cart-icon" aria-label={'Abrir carrito de '+cart+' unidades'} onClick={()=>setDrawer(true)}><ShoppingBag size={21}/><span key={cart}>{cart}</span></button></div>},
      {id:'slider',title:'Carrusel y showcase',description:'Navegación circular con entrada de imagen por máscara.',content:<div className="lab-carousel">
        <div key={slide} data-index={slide} className="lab-mask"><Brandmark variant="symbol"/><strong>{presets[slide]}</strong></div>
        <div className="lab-actions"><button className="zy-icon-button" aria-label="Anterior" onClick={()=>setSlide((slide+2)%3)}><ChevronLeft size={19}/></button>
          <span>{slide+1} / 3</span><button className="zy-icon-button" aria-label="Siguiente" onClick={()=>setSlide((slide+1)%3)}><ChevronRight size={19}/></button></div></div>},
      {id:'bento',title:'Bento interactivo',description:'Superficies de tamaño distinto que conservan una lectura común.',content:<div className="lab-bento">
        {['Equipos','Audio','Servicio'].map(value=><button className="lab-beam" key={value} onClick={()=>setToast(true)}>{value}<ArrowUpRight size={16}/></button>)}</div>},
    ],
    datos:[
      {id:'progress',title:'Progreso lineal y circular',description:'El control ajusta la barra y el anillo con el mismo valor.',content:<div className="lab-progress">
        <div className="lab-ring" role="img" aria-label={'Avance '+progress+'%'} style={{background:'conic-gradient(var(--brand-primary) '+progress+'%,var(--surface-alt) 0)'}}><strong>{progress}%</strong></div>
        <label>Avance<input type="range" value={progress} onChange={event=>setProgress(Number(event.target.value))}/><progress max={100} value={progress}/></label></div>},
      {id:'skeleton',title:'Skeleton y brillo',description:'Marcador de carga con animación reducida cuando el sistema lo solicita.',content:<LoadingTiles count={2}/>},
      {id:'chart',title:'Barras explorables',description:'Serie de ejemplo para evaluar estados activos y etiquetas.',content:<><div className="lab-chart">{chart.map((value,index)=>
        <button key={index} aria-pressed={index===selectedDay} aria-label={'Día '+(index+1)+' · '+value} onClick={()=>setSelectedDay(index)}><span style={{height:value+'%'}}/><small>{index+1}</small></button>)}</div>
        <p role="status">Día {selectedDay+1} · {chart[selectedDay]} en la serie de ejemplo</p></>},
      {id:'table',title:'Tabla y estados',description:'Tabla pequeña con encabezados, estados y acciones.',content:<table className="lab-table">
        <thead><tr><th>Registro</th><th>Estado</th></tr></thead><tbody><tr><td>Ejemplo A</td><td><span className="lab-badge">Listo</span></td></tr>
          <tr><td>Ejemplo B</td><td><span className="lab-badge warning">En revisión</span></td></tr></tbody></table>},
    ],
    movimiento:[
      {id:'aurora',title:'Aurora, malla y rejilla',description:'Fondo animado con degradado y superficies superpuestas.',content:<div className={'lab-aurora'+(motion?' moving':'')}><Brandmark variant="symbol"/>
        <button className="lab-control" aria-pressed={motion} onClick={()=>setMotion(!motion)}>{motion?'Pausar':'Animar'}</button></div>},
      {id:'beams',title:'Border Beam y Shine Sweep',description:'Un barrido suave resalta la tarjeta activa.',content:<button className={'lab-beam lab-shine'+(contrast?' shine-on':'')} aria-pressed={contrast} onClick={()=>setContrast(!contrast)}>
        <Sparkles size={19}/> {contrast?'Brillo activo':'Activar brillo'}</button>},
      {id:'text',title:'Texto revelado y degradado',description:'Prueba una transición de entrada y una etiqueta de alto contraste.',content:<>
        <div key={count} className="lab-reveal lab-gradient-text">ZYRO TECH IMPORT</div>
        <button className="zy-text-button" onClick={()=>setCount(value=>value+1)}>Repetir entrada</button></>},
      {id:'tilt',title:'Inclinación 3D y profundidad',description:'La intensidad de la transformación se ajusta con el deslizador.',content:<div className="lab-tilt-demo">
        <div className="lab-tilt" style={{transform:`perspective(180px) rotateY(${(strength-50)*.65}deg) rotateX(${(50-strength)*.32}deg)`}}><Brandmark variant="symbol"/></div>
        <label className="zy-field">Intensidad<input type="range" value={strength} onChange={event=>setStrength(Number(event.target.value))}/></label>
      </div>},
      {id:'scroll',title:'Animación al desplazar',description:'Parallax y entrada escalonada en una vista desplazable.',content:<ScrollShowcase/>,
        access:'Enfoca la vista con Tab y desplázate con las flechas. Los elementos quedan visibles sin animación con movimiento reducido.'},
      {id:'timeline',title:'Línea de tiempo y contador',description:'Avanza entre etapas y observa la actualización del porcentaje.',content:<MotionTimeline/>,
        access:'El anuncio de estado usa el porcentaje final. Con movimiento reducido se actualiza de inmediato.'},
      {id:'shared-layout',title:'Transición entre vistas',description:'El isotipo conserva su continuidad entre la colección y el detalle.',content:<LayoutShowcase/>,
        code:'document.startViewTransition(() => flushSync(actualizarVista))'},
    ],
  };
  const items=search?sections.flatMap(group=>categories[group.id]).filter(item=>(item.title+' '+item.description).toLowerCase().includes(search.toLowerCase())):categories[active];
  const current=sections.find(item=>item.id===active)??sections[0];
  const nav=<nav aria-label="Categorías del laboratorio">{sections.map(item=><button key={item.id} type="button" aria-current={active===item.id?'page':undefined}
    onClick={()=>{setActive(item.id);setSearch('');setMobile(false);}}><item.icon size={18}/>{item.label}</button>)}</nav>;
  return <div className="lab-shell">
    <aside className="lab-sidebar on-night"><Brandmark/><div className="lab-sidebar-title"><Beaker size={17}/> ZYRO UI LAB</div>{nav}
      <a href="http://127.0.0.1:4321/">Ver tienda local <ArrowUpRight size={15}/></a></aside>
    <main className="lab-main">
      <header className="lab-header"><button className="zy-icon-button lab-menu" aria-label="Abrir categorías" onClick={()=>setMobile(true)}><Menu size={22}/></button>
        <label className="lab-search"><Search size={18}/><input type="search" placeholder="Buscar un componente" aria-label="Buscar un componente" value={search} onChange={event=>setSearch(event.target.value)}/></label>
        <ThemeToggle iconOnly/></header>
      <div className="lab-content">
        <section className="lab-hero on-night"><div><p><Beaker size={16}/> Documentación visual</p><h1>ZYRO UI LAB</h1><span>Prueba los componentes de la tienda y del panel en un entorno interactivo.</span></div>
          <div className="lab-hero-art" aria-hidden="true"><Brandmark variant="symbol" alt=""/></div></section>
        <div className="lab-section-heading"><div><h2>{search?'Resultados de búsqueda':current.label}</h2><p>{items.length} ejemplos interactivos</p></div>
          <span><Eye size={17}/> Vista en vivo</span></div>
        {items.length?<div className="lab-grid">{items.map(item=><ExampleCard key={item.id} item={item}/>)}</div>:<p>No encontramos componentes con ese término.</p>}
        <footer className="lab-footer"><span>Tokens y componentes compartidos de ZYRO.</span><a href="https://lucide.dev/license" target="_blank" rel="noreferrer">Iconos Lucide · ISC</a>
          <a href="https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/" target="_blank" rel="noreferrer">Patrón de diálogo · WAI</a></footer>
      </div>
    </main>
    <Overlay open={mobile} onClose={()=>setMobile(false)} title="Categorías del laboratorio" placement="left"><div className="lab-mobile-nav">{nav}</div></Overlay>
    <Overlay open={dialog} onClose={()=>setDialog(false)} title="¿Limpiar campos de demostración?">
      <p>Se borrarán los datos de este laboratorio.</p><div className="lab-actions"><Button autoFocus variant="glow" onClick={()=>setDialog(false)}>Cancelar</Button>
        <Button onClick={()=>{setFiles([]);setPassword('');setField('');setPhotoError('');setCart(0);setDialog(false);setToast(true);}}>Limpiar campos</Button></div>
    </Overlay>
    <Overlay open={drawer} onClose={()=>setDrawer(false)} title="Carrito de demostración" placement="right">
      <div className="lab-actions"><Package size={30}/><p>{cart ? cart+' unidades en el carrito.' : 'Tu carrito de ejemplo está vacío.'}</p></div>
      <Button variant="glow" disabled={!cart} onClick={()=>setCart(value=>Math.max(0,value-1))}>Retirar una unidad</Button>
    </Overlay>
    <Overlay open={login} onClose={()=>setLogin(false)} title="Vista previa de acceso">
      <div className="zy-form"><Field name="preview-user" label="Usuario de ejemplo"/><Field name="preview-password" label="Contraseña de ejemplo" type={show?'text':'password'}>
        <button className="zy-icon-button" aria-label={show?'Ocultar contraseña':'Mostrar contraseña'} onClick={()=>setShow(!show)}><Eye size={19}/></button></Field>
        <Feedback kind="info">Esta vista previa no autentica usuarios.</Feedback></div>
    </Overlay>
    {toast&&<div className="lab-toast"><Feedback kind="success">Interacción completada en el laboratorio. <button className="zy-icon-button" aria-label="Cerrar aviso" onClick={()=>setToast(false)}><X size={16}/></button></Feedback></div>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<Lab/>);
