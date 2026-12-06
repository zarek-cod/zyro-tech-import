import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { changePasswordSchema, fieldErrors, limaDate, loginSchema } from '@zyro/domain';
import { ArrowRight, Brandmark, Check, Eye, EyeOff, LockKeyhole, Sparkles, api, ApiError, Button, Feedback, Field, FormErrors, messageOf, PasswordRules, ThemeToggle, useFormErrors } from '@zyro/ui';

export type Profile = { username:string; email:string|null; role:'owner'|'operator'; mustChange:boolean; expires:number; twoFactor:boolean; totpAvailable?:boolean };
type Activity = {event:string; created:number};
type Session = {id:string; created:number; expires:number; agent:string; current:number};
const events: Record<string,string> = {
  'login.succeeded':'Inicio de sesión', 'login.rejected':'Credenciales rechazadas', 'login.otp_rejected':'Código de segundo factor rechazado',
  'session.logout':'Cierre de sesión', 'session.revoked':'Revocación de sesiones', 'password.changed':'Contraseña modificada',
  'password.reset_local':'Contraseña recuperada localmente', 'totp.enabled':'Segundo factor activado',
};
export function AccessLayout({setup=false,children}:{setup?:boolean;children:ReactNode}) {
  return <main className="access-layout">
    <aside className="access-art on-night" aria-label="ZYRO TECH IMPORT">
      <img className="access-image" src="/editorial/hero-mobile.webp" alt="" width="900" height="900"/>
      <div className="access-grid" aria-hidden="true"/>
      <div className="access-art-content">
        <Brandmark/>
        <div className="access-message">
          <span><LockKeyhole size={16}/> Administración</span>
          <h1>{setup?<>Configura<br/> tu acceso.</>:<>Tu operación,<br/> en control.</>}</h1>
          <p>{setup?'Protege el acceso antes de entrar al panel.':'Catálogo, inventario y servicio técnico, desde un solo panel.'}</p>
        </div>
      </div>
    </aside>
    <div className="access-body">
      <header className="access-top"><span>ZYRO TECH IMPORT</span><ThemeToggle iconOnly/></header>
      <div className="access-content">{children}</div>
    </div>
  </main>;
}
export function Login({ onLogin }: {onLogin:(user:Profile)=>void}) {
  const [values,setValues] = useState({identity:'',password:'',remember:false,otp:''});
  const [visible,setVisible] = useState(false);
  const [otp,setOtp] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [connection,setConnection] = useState('Comprobando conexión');
  const form = useFormErrors();
  const [recovery,setRecovery] = useState(false);
  const [verified,setVerified]=useState(false);
  const check = () => {
    setConnection('Comprobando conexión');
    api<{status:string}>('/health').then(() => setConnection('Servidor disponible')).catch(() => setConnection('Servidor sin conexión'));
  };
  useEffect(check,[]);
  function change<K extends keyof typeof values>(key: K,value: typeof values[K]) {
    setValues(previous => ({...previous,[key]:value})); form.clear(key);
  }
  async function submit(event:FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) { form.show(fieldErrors(parsed.error)); return; }
    setBusy(true);setError('');
    try {
      const profile=await api<Profile>('/auth/login',{method:'POST',data:parsed.data});
      setValues({identity:'',password:'',remember:false,otp:''});setVerified(true);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise(resolve=>setTimeout(resolve,240));
      onLogin(profile);
    }
    catch (error) {
      if (error instanceof ApiError && error.code === 'OTP_REQUIRED') {
        setOtp(true);setError(error.message);requestAnimationFrame(() => document.getElementById('otp')?.focus());
      } else setError(messageOf(error));
    } finally { setBusy(false); }
  }
  return <AccessLayout>
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-connection"><span aria-hidden="true" data-up={connection === 'Servidor disponible'}/> <span role="status">{connection}</span>
        {connection === 'Servidor sin conexión' && <button className="zy-text-button" type="button" onClick={check}>Reintentar</button>}</div>
      <h2 id="login-title">Inicia sesión</h2>
      <p className="access-intro">Ingresa tus credenciales para acceder al panel administrativo.</p>
      <form className="zy-form" noValidate onSubmit={submit} aria-busy={busy}>
        <FormErrors errors={form.errors}/>{error && <Feedback kind="error">{error}</Feedback>}
        <Field name="identity" label="Usuario o correo" floating autoComplete="username" value={values.identity} error={form.errors.identity}
          onChange={event => change('identity',event.target.value)}/>
        <Field name="password" label="Contraseña" floating type={visible ? 'text' : 'password'} autoComplete="current-password" value={values.password}
          error={form.errors.password} onChange={event => change('password',event.target.value)}>
          <button className="zy-icon-button login-reveal" type="button" aria-label={visible?'Ocultar':'Mostrar'} title={visible?'Ocultar contraseña':'Mostrar contraseña'}
            aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
        </Field>
        {otp && <Field name="otp" label="Código de autenticación" autoComplete="one-time-code" inputMode="numeric" maxLength={6}
          value={values.otp} error={form.errors.otp} onChange={event => change('otp',event.target.value)}/>}
        <label className="zy-check"><input type="checkbox" checked={values.remember} onChange={event => change('remember',event.target.checked)}/>Recordar sesión en este equipo</label>
        <Button type="submit" className="access-submit" loading={busy&&!verified}>{verified?<><Check size={18}/>Acceso confirmado</>:<>Ingresar<ArrowRight size={18}/></>}</Button>
      </form>
      <button type="button" className="login-recover" aria-expanded={recovery} onClick={() => setRecovery(!recovery)}>Recuperar acceso <ArrowRight size={15}/></button>
      {recovery && <Feedback kind="info">El responsable del sistema puede verificar tu identidad y restablecer el acceso. En el entorno local, el propietario puede ejecutar <code>npm run admin:reset-password</code> en el equipo del proyecto.</Feedback>}
    </section>
  </AccessLayout>;
}

export function Security({profile,onProfile}: {profile:Profile;onProfile:(profile:Profile|null)=>void}) {
  const [values,setValues] = useState({current:'',password:'',confirmation:''});
  const [show,setShow] = useState(false);
  const [showCurrent,setShowCurrent]=useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [sessions,setSessions] = useState<Session[]>([]);
  const [activity,setActivity] = useState<Activity[]>([]);
  const [pending,setPending] = useState<{secret:string;uri:string}>();
  const [otp,setOtp] = useState('');
  const [totpPassword,setTotpPassword] = useState('');
  const [revoking,setRevoking] = useState('');
  const form = useFormErrors();
  async function load() {
    try {
      const [sessions,activity] = await Promise.all([api<Session[]>('/auth/sessions'),api<Activity[]>('/auth/activity')]);
      setSessions(sessions);setActivity(activity);
    } catch (error) { setError(messageOf(error)); }
  }
  useEffect(() => {if (!profile.mustChange) void load();},[profile.mustChange, profile.expires]);
  async function submit(event:FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {form.show(fieldErrors(parsed.error));return;}
    setBusy(true);setError('');setNotice('');
    try {
      await api('/auth/password',{method:'POST',data:parsed.data});
      setValues({current:'',password:'',confirmation:''});setShow(false);
      onProfile(await api<Profile>('/auth/session'));
      setNotice('Contraseña actualizada. Las sesiones anteriores se revocaron.');
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) form.show(error.fields);
      else setError(messageOf(error));
    } finally {setBusy(false);}
  }
  return <div className="admin-stack">
    {notice && <Feedback kind="success">{notice}</Feedback>}{error && <Feedback kind="error">{error}</Feedback>}
    <article className={profile.mustChange?'security-first':'admin-card security-card'}>
      {profile.mustChange&&<div className="access-step"><span><LockKeyhole size={16}/></span> Configuración inicial</div>}
      <h2>{profile.mustChange ? 'Cambia tu contraseña temporal' : 'Cambiar contraseña'}</h2>
      {profile.mustChange && <p className="access-intro">Elige una contraseña nueva para activar tu cuenta en este panel.</p>}
      <form className="zy-form" noValidate onSubmit={submit}>
        <FormErrors errors={form.errors}/>
        <Field name="current" label="Contraseña actual" floating type={showCurrent?'text':'password'} autoComplete="current-password" value={values.current}
          error={form.errors.current} onChange={event => {setValues({...values,current:event.target.value});form.clear('current');}}>
          <button type="button" className="zy-icon-button login-reveal" aria-label={showCurrent?'Ocultar contraseña actual':'Mostrar contraseña actual'} onClick={()=>setShowCurrent(!showCurrent)}>{showCurrent?<EyeOff size={18}/>:<Eye size={18}/>}</button>
        </Field>
        <Field name="password" label="Nueva contraseña" floating type={show ? 'text' : 'password'} autoComplete="new-password" value={values.password}
          error={form.errors.password} onChange={event => {setValues({...values,password:event.target.value});form.clear('password');}}>
          <button type="button" className="zy-icon-button login-reveal" aria-label={show?'Ocultar contraseña nueva':'Mostrar contraseña nueva'} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button>
        </Field>
        <PasswordRules value={values.password}/>
        <Field name="confirmation" label="Confirma la nueva contraseña" floating type={show ? 'text' : 'password'} autoComplete="new-password" value={values.confirmation}
          valid={!!values.confirmation&&values.confirmation===values.password} error={form.errors.confirmation}
          onChange={event => {setValues({...values,confirmation:event.target.value});form.clear('confirmation');}}/>
        <div className="admin-actions"><button className="login-recover" type="button" onClick={() => {
          const generated = 'Zy!' + Array.from(crypto.getRandomValues(new Uint8Array(24)),byte => byte.toString(16).padStart(2,'0')).join('');
          setValues({...values,password:generated,confirmation:generated});setShow(true);form.setErrors({});
        }}><Sparkles size={16}/>Generar contraseña</button><Button type="submit" loading={busy}>Actualizar contraseña<ArrowRight size={16}/></Button></div>
      </form>
    </article>
    {!profile.mustChange && <>
      <article className="admin-card"><h2>Segundo factor</h2>
        {profile.twoFactor ? <p>Activo. Se pedirá un código nuevo al iniciar sesión.</p> : !profile.totpAvailable ? <p>Pendiente de configuración en el servidor.</p> :
          <form className="zy-form" onSubmit={async event => {
            event.preventDefault();if (busy) return;
            setBusy(true);setError('');
            try {
              if (pending) {
                await api('/auth/totp/confirm',{method:'POST',data:{ current:totpPassword,otp }});
                onProfile(await api<Profile>('/auth/session'));setPending(undefined);setTotpPassword('');setOtp('');setNotice('Segundo factor activado.');
              } else setPending(await api('/auth/totp/start',{method:'POST',data:{current:totpPassword}}));
            } catch (error) {setError(messageOf(error));} finally {setBusy(false);}
          }}>
            <Field name="totp-password" label="Contraseña para configurar el segundo factor" type="password" value={totpPassword}
              autoComplete="current-password" onChange={event => setTotpPassword(event.target.value)} required/>
            {pending && <><p>Agrega esta clave en tu aplicación de autenticación y escribe el código de seis dígitos.</p>
              <code className="admin-secret">{pending.secret}</code><a href={pending.uri}>Abrir aplicación de autenticación</a>
              <Field name="otp-setup" label="Código de autenticación" inputMode="numeric" pattern="[0-9]{6}" value={otp} onChange={event => setOtp(event.target.value)} required/></>}
            <div><Button loading={busy} type="submit">{pending ? 'Confirmar activación' : 'Configurar'}</Button></div>
          </form>}
      </article>
      <article className="admin-card"><h2>Sesiones y dispositivos</h2>
        <ul className="admin-list">{sessions.map(item => <li key={item.id}><div><strong>{item.current ? 'Sesión actual' : 'Sesión activa'}</strong>
          <p>{item.agent}</p><small>Inició {limaDate(item.created)} · vence {limaDate(item.expires)}</small></div>
          <button className="zy-text-button" onClick={() => setRevoking(item.id)}>Cerrar sesión</button></li>)}</ul>
        <Button variant="glow" onClick={() => setRevoking('all')}>Cerrar todas las sesiones</Button>
        {revoking && <div className="admin-confirm" role="group" aria-label="Confirmar cierre">
          <p>{revoking === 'all' ? 'Se cerrarán todas tus sesiones, incluida esta.' : 'Confirma que quieres cerrar esta sesión.'}</p>
          <Button loading={busy} onClick={async () => {
            setBusy(true);setError('');
            try {
              const result = await api<{loggedOut:boolean}>('/auth/sessions/' + revoking,{method:'DELETE'});
              setRevoking('');if (result.loggedOut) onProfile(null);else await load();
            } catch(error) {setError(messageOf(error));} finally {setBusy(false);}
          }}>Confirmar cierre</Button> <button className="zy-text-button" onClick={() => setRevoking('')}>Cancelar</button>
        </div>}
      </article>
      <article className="admin-card"><h2>Actividad de seguridad</h2><ul className="admin-list">{activity.map((item,index) => <li key={index}>
        <span>{events[item.event] ?? item.event}</span><time>{limaDate(item.created)}</time></li>)}</ul></article>
    </>}
  </div>;
}
