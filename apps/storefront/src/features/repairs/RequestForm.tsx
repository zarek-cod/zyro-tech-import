import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { fieldErrors, normalizePhone, repairIssues, requestKinds, requestSchema, topics, type Facets } from '@zyro/domain';
import { ArrowLeft, ArrowRight, Check, api, ApiError, Button, Feedback, Field, FormErrors, messageOf, PhotoInput, Stepper, useFormErrors } from '@zyro/ui';
import { Turnstile } from './Turnstile';

export type LineInput = {variantId: string; quantity: number; priceCents: number};
export type Receipt = {id: string; code: string; preferenceToken: string; total: number | null};
type Details = {kind: typeof requestKinds[number]; name:string; phone:string; email:string; deviceBrand:string; deviceModel:string; issue:string; description:string; privacy:boolean; whatsapp:boolean; turnstile:string};
export function RequestForm({ siteKey, order, onComplete, initial='repair', suggestedIssue='',blocked=false }: {
  siteKey: string; order?: { items: LineInput[]; coupon: string; coupons?:string[]; expectedTotal: number }; onComplete: (receipt: Receipt) => void;
  initial?:Details['kind']; suggestedIssue?:string;blocked?:boolean;
}) {
  const [data,setData] = useState<Details>({ kind:order ? 'order' : initial, name:'', phone:'', email:'', deviceBrand:'', deviceModel:'',
    issue:suggestedIssue, description:'', privacy:false, whatsapp:false, turnstile:'' });
  const [step,setStep]=useState(0);
  const [brands,setBrands]=useState<string[]>([]);
  const [models,setModels]=useState<string[]>([]);
  const [photos,setPhotos] = useState<File[]>([]);
  const [attempt,setAttempt] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [receipt,setReceipt] = useState<Receipt>();
  const [validPhone,setValidPhone] = useState(false);
  const prefix = order ? 'pedido-' : 'solicitud-';
  const form = useFormErrors(prefix);
  const key = useRef({ value:'', previous:'' });
  const sending = useRef(false);
  const filesVersion = useRef(0);
  const isOrder=!!order;
  useEffect(()=>{if(!isOrder)api<Facets>('/catalog/facets').then(result=>setBrands(result.brands.filter(name=>name!=='ZYRO'))).catch(()=>{});},[isOrder]);
  useEffect(()=>{
    if(!data.deviceBrand.trim()){setModels([]);return;}
    const controller=new AbortController();
    api<string[]>('/catalog/models?brand='+encodeURIComponent(data.deviceBrand.trim()),{signal:controller.signal}).then(setModels).catch(()=>{});
    return ()=>controller.abort();
  },[data.deviceBrand]);
  useEffect(()=>{
    if(suggestedIssue && repairIssues.some(issue=>issue===suggestedIssue)) {
      setData(current=>({...current,kind:'repair',issue:suggestedIssue}));setStep(0);
    }
  },[suggestedIssue]);
  const steps=['Equipo','Inconveniente','Fotos','Contacto','Confirmación'];
  const includesDevice=['repair','tradeIn'].includes(data.kind);
  const includesPhotos=['repair','warranty'].includes(data.kind);
  function change<K extends keyof Details>(key: K,value: Details[K]) {
    setData(previous => ({ ...previous,[key]:value }));
    form.clear(key);
  }
  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current||blocked) return;
    const value = { ...data, description: !data.description && order ? 'Pedido desde el catálogo' : data.description };
    const parsed = requestSchema.safeParse(value);
    const groups=[['kind','deviceBrand','deviceModel'],['issue','description'],['photos'],['name','phone','email'],['privacy','turnstile']];
    const all=parsed.success ? {} : fieldErrors(parsed.error);
    if (!order && step<4) {
      const issues=Object.fromEntries(Object.entries(all).filter(([key])=>groups[step].includes(key)));
      if(form.errors.photos&&step===2)issues.photos=form.errors.photos;
      if (Object.keys(issues).length) {form.show(issues);return;}
      const next=step===1&&!includesPhotos?3:step+1;
      setStep(next);form.setErrors({});
      requestAnimationFrame(()=>document.getElementById(prefix+'step')?.focus());
      return;
    }
    if (!parsed.success) {
      if (!order) {
        const invalid=groups.findIndex(keys=>keys.some(key=>all[key]));
        if(invalid>=0)setStep(invalid);
      }
      form.show(all); return;
    }
    if (form.errors.photos) { form.show({photos:form.errors.photos}); return; }
    const input = { ...parsed.data, ...order };
    const previous = JSON.stringify([input,filesVersion.current],(field,value) => field === 'turnstile' ? undefined : value);
    if (key.current.previous !== previous) key.current = { value:crypto.randomUUID(), previous };
    let body: unknown = input;
    if (photos.length) {
      const formData = new FormData();
      formData.append('data',JSON.stringify(input));
      photos.forEach(photo => formData.append('photos',photo));
      body = formData;
    }
    sending.current = true;
    setBusy(true); setError(''); form.setErrors({});
    try {
      const result = await api<Receipt>('/requests',{ method:'POST',data:body,key:key.current.value });
      setReceipt(result); onComplete(result);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) {
        const invalid=groups.findIndex(keys=>keys.some(key=>error.fields[key]));
        if(!order&&invalid>=0)setStep(invalid);
        form.show(error.fields);
      }
      else setError(messageOf(error));
      if (siteKey) { change('turnstile',''); setAttempt(value => value + 1); }
    } finally { sending.current = false; setBusy(false); }
  }
  if (receipt) return <div className="repair-success" role="status"><span><Check size={28}/></span><h3>Solicitud registrada · {receipt.code}</h3>
    {!order&&<a className="shop-action primary" href={'/seguimiento/#'+receipt.preferenceToken}>Ver seguimiento <ArrowRight size={17}/></a>}
    {data.whatsapp&&<p><a href={'/?preferencias=1#'+receipt.preferenceToken}>Administrar avisos de esta solicitud</a></p>}
  </div>;
  return <form className="zy-form repair-form" noValidate onSubmit={submit}>
    {!order&&<><Stepper labels={steps} current={step}/><progress aria-label="Avance de la solicitud" value={step+1} max={steps.length}/><h3 id={prefix+'step'} tabIndex={-1}>{steps[step]}</h3></>}
    <FormErrors errors={form.errors} idPrefix={prefix}/>{error && <Feedback kind="error">{error}</Feedback>}
    {!order && step===0 && <label className="zy-field zy-label">Tipo de solicitud<select name="kind" id={prefix+'kind'} className="zy-select" value={data.kind}
      onChange={event => {change('kind',event.target.value as Details['kind']); setPhotos([]); filesVersion.current++; form.setErrors({});}}>
      {requestKinds.filter(kind => kind !== 'order').map(kind => <option key={kind} value={kind}>{topics[kind]}</option>)}
    </select></label>}
    {(order||step===3)&&<div className="zy-form-grid">
      <Field name="name" id={prefix+'name'} label="Nombre" floating autoComplete="name" maxLength={100} value={data.name} onChange={event => change('name',event.target.value)} error={form.errors.name}/>
      <Field name="phone" id={prefix+'phone'} label="WhatsApp de contacto" floating autoComplete="tel" type="tel" maxLength={30} value={data.phone} valid={validPhone}
        onChange={event => {setValidPhone(false); change('phone',event.target.value);}} error={form.errors.phone}
        onBlur={() => {if (data.phone) {const valid = !!normalizePhone(data.phone); setValidPhone(valid); if (!valid) form.setErrors({...form.errors,phone:'Revisa el número y el prefijo internacional.'});}}}/>
      <Field name="email" id={prefix+'email'} label="Correo opcional" floating autoComplete="email" type="email" maxLength={254} value={data.email} onChange={event => change('email',event.target.value)} error={form.errors.email}/>
    </div>}
    {!order&&step===0&&includesDevice&&<>
      {!!brands.length&&<div className="repair-brand-chips" aria-label="Marcas sugeridas">{brands.slice(0,7).map(brand=><button key={brand} type="button" className="variant-button" aria-pressed={data.deviceBrand===brand}
        onClick={()=>{change('deviceBrand',brand);change('deviceModel','');}}>{brand}</button>)}</div>}
      <div className="zy-form-grid">
        <Field name="deviceBrand" id={prefix+'deviceBrand'} label="Marca del equipo" value={data.deviceBrand} onChange={event => change('deviceBrand',event.target.value)} error={form.errors.deviceBrand}/>
        <Field name="deviceModel" id={prefix+'deviceModel'} label="Modelo" list={prefix+'models'} value={data.deviceModel} onChange={event => change('deviceModel',event.target.value)} error={form.errors.deviceModel}/>
        <datalist id={prefix+'models'}>{models.map(name=><option key={name} value={name}/>)}</datalist>
      </div>
    </>}
    {!order&&step===1&&data.kind === 'repair' && <label className="zy-field zy-label">Tipo de inconveniente<select id={prefix+'issue'} className="zy-select" value={data.issue}
      aria-invalid={!!form.errors.issue} aria-describedby={form.errors.issue ? prefix+'issue-error' : undefined} onChange={event => change('issue',event.target.value)}>
      <option value="">Selecciona una opción</option>{repairIssues.map(issue => <option key={issue}>{issue}</option>)}
    </select>{form.errors.issue && <small id={prefix+'issue-error'} className="zy-field-error">{form.errors.issue}</small>}</label>}
    {(order||step===1)&&<Field multiline name="description" id={prefix+'description'} label={order ? 'Indicaciones opcionales' : 'Cuéntanos qué necesitas'}
      value={data.description} maxLength={1200} hint={data.description.length + ' / 1200 caracteres. Evita IMEI, claves y datos de pago.'}
      onChange={event => change('description',event.target.value)} error={form.errors.description}/>}
    {!order&&step===2&&includesPhotos && <PhotoInput id={prefix+'photos'} files={photos} error={form.errors.photos} onChange={(files,issue) => {
      if (!issue) {setPhotos(files); filesVersion.current++; form.clear('photos');}
      else form.setErrors({...form.errors,photos:issue});
    }}/>}
    {(order||step===4)&&<>
    {!order&&<div className="repair-review"><strong>{topics[data.kind]}</strong><span>{[data.deviceBrand,data.deviceModel,data.issue].filter(Boolean).join(' · ')}</span><small>{data.name} · {photos.length} {photos.length===1?'foto':'fotos'}</small></div>}
    <label className="zy-check"><input id={prefix+'privacy'} type="checkbox" checked={data.privacy} aria-invalid={!!form.errors.privacy}
      onChange={event => change('privacy',event.target.checked)}/>Autorizo el uso de mis datos para atender esta solicitud.</label>
    <label className="zy-check"><input type="checkbox" checked={data.whatsapp} onChange={event => change('whatsapp',event.target.checked)}/>
      Quiero recibir por WhatsApp avisos sobre esta solicitud. Puedo desactivarlos desde el enlace de confirmación.</label>
    <p className="store-note">Usamos los datos para atender tu solicitud. Consulta el <a href="/privacidad/">aviso de privacidad</a>.</p>
    {siteKey && <Turnstile id={prefix+'turnstile'} siteKey={siteKey} attempt={attempt} onToken={token => change('turnstile',token)}/>}</>}
    <div className="repair-actions">
      {!order&&step>0&&<button className="shop-action secondary" type="button" onClick={()=>{setStep(step===3&&!includesPhotos?1:step-1);form.setErrors({});}}><ArrowLeft size={16}/> Anterior</button>}
      <Button loading={busy} disabled={blocked} type="submit">{busy ? 'Registrando…' : order ? 'Registrar pedido' : step===4 ? 'Enviar solicitud' : <>Continuar <ArrowRight size={17}/></>}</Button>
    </div>
  </form>;
}
