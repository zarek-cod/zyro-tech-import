import { useEffect, useId, useState, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { imageFileError, imageRules, passwordRequirements } from '@zyro/domain';

type Shared = { label: string; name: string; id?: string; error?: string; hint?: string; valid?: boolean; floating?:boolean; children?: ReactNode };
type Props = Shared & ((InputHTMLAttributes<HTMLInputElement> & { multiline?: false }) | (TextareaHTMLAttributes<HTMLTextAreaElement> & { multiline: true }));
export function Field({ label, name, id = name, error, hint, valid, floating, children, ...props }: Props) {
  const shared = { id, name, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? id + '-notice' : undefined };
  return <div className="zy-field" data-floating={floating||undefined} data-state={error ? 'error' : valid ? 'success' : undefined}>
    <label htmlFor={id}>{label}</label>
    <div className="zy-field-control">
      {props.multiline === true ? <textarea {...(({ multiline: _, ...rest }) => rest)(props)} {...shared}/> :
        <input {...props} placeholder={floating?' ':props.placeholder} {...shared}/>}
      {valid && !error && <span className="zy-field-check" aria-label="Válido">✓</span>}{children}
    </div>
    {(error || hint) && <small id={id + '-notice'} className={error ? 'zy-field-error' : ''}>{error ?? hint}</small>}
  </div>;
}
export function useFormErrors(idPrefix = '') {
  const [errors, setErrors] = useState<Record<string,string>>({});
  function show(next: Record<string,string>) {
    setErrors(next);
    const key = Object.keys(next)[0];
    requestAnimationFrame(() => (document.getElementById(idPrefix + key) ?? document.getElementById(idPrefix + 'form-errors'))?.focus());
  }
  function clear(name: string) {
    if (Object.hasOwn(errors,name)) setErrors(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== name)));
  }
  return { errors, setErrors, show, clear };
}
export function FormErrors({ errors, idPrefix = '' }: {errors: Record<string,string>; idPrefix?: string}) {
  if (!Object.keys(errors).length) return null;
  return <div id={idPrefix + 'form-errors'} className="zy-feedback zy-form-errors" data-kind="error" tabIndex={-1} aria-live="polite">
    <strong>Revisa los campos señalados</strong>
    <ul>{Object.entries(errors).map(([field,error]) => <li key={field}>
      {field === '_form' ? error : <a href={'#' + encodeURIComponent(idPrefix + field)} onClick={event => {
        const input = document.getElementById(idPrefix + field);
        if (input) { event.preventDefault(); input.focus(); }
      }}>{error}</a>}
    </li>)}</ul>
  </div>;
}
export function Feedback({ kind, children }: {kind: 'success' | 'error' | 'info'; children: ReactNode}) {
  return <div className="zy-feedback" data-kind={kind} role={kind === 'error' ? 'alert' : 'status'}>
    <span aria-hidden="true">{kind === 'success' ? '✓' : kind === 'error' ? '!' : 'ⓘ'}</span><div>{children}</div>
  </div>;
}
export function PasswordRules({ value }: {value: string}) {
  const score = passwordRequirements.filter(rule => rule.valid(value)).length;
  return <div className="zy-password-rules">
    <label>Requisitos de contraseña <progress max={passwordRequirements.length} value={value ? score : 0}/></label>
    <ul>{passwordRequirements.map(rule => <li key={rule.label}>
      <span aria-label={value && rule.valid(value) ? 'Cumplido' : 'Pendiente'}>{value && rule.valid(value) ? '✓' : '○'}</span> {rule.label}
    </li>)}</ul>
  </div>;
}
export function Stepper({ labels, current }: {labels: string[]; current: number}) {
  return <ol className="zy-stepper" aria-label="Progreso del formulario">{labels.map((label,index) =>
    <li key={label} aria-current={current === index ? 'step' : undefined}><span aria-hidden="true">{index < current ? '✓' : index + 1}</span>{label}</li>)}</ol>;
}
export function PhotoInput({ files, onChange, error, id = 'photos', max = 3 }: {
  files: File[]; onChange: (files: File[], error: string) => void; error?: string; id?: string; max?: number;
}) {
  const [urls,setUrls] = useState<string[]>([]);
  const [dragging,setDragging] = useState(false);
  const hintId = useId();
  useEffect(() => {
    const previews = files.map(file => URL.createObjectURL(file));
    setUrls(previews);
    return () => previews.forEach(url => URL.revokeObjectURL(url));
  },[files]);
  function select(items: File[]) {
    const issue = items.length > max ? 'Selecciona hasta ' + max + (max === 1 ? ' foto.' : ' fotos.') : imageFileError(items);
    onChange(issue ? files : items, issue);
  }
  return <div className="zy-dropzone" data-dragging={dragging} onDragOver={event => {event.preventDefault(); setDragging(true);}}
    onDragLeave={() => setDragging(false)} onDrop={event => {event.preventDefault(); setDragging(false); select(Array.from(event.dataTransfer.files));}}>
    <label htmlFor={id}>Fotos {max > 1 ? 'opcionales' : 'del producto'}</label>
    <div className="zy-file-picker">
      <span aria-hidden="true">{max === 1 ? 'Elegir foto' : 'Elegir fotos'}</span>
      <input id={id} type="file" accept={imageRules.formats.join(',')} multiple={max > 1} aria-describedby={hintId} aria-invalid={!!error}
        onChange={event => {select(Array.from(event.target.files ?? [])); event.target.value = '';}}/>
      <small aria-live="polite">{files.length ? files.length + (files.length === 1 ? ' foto elegida' : ' fotos elegidas') : 'Sin archivos seleccionados'}</small>
    </div>
    <small id={hintId} className={error ? 'zy-field-error' : undefined}>{error || 'Arrastra o elige imágenes JPG, PNG o WebP de hasta 3 MB.'}</small>
    {!!files.length && <ul className="zy-previews">{files.map((file,index) => <li key={index}>
      {urls[index] && <img src={urls[index]} alt="" width="52" height="52"/>}<span>{file.name}</span>
      <button type="button" aria-label={'Quitar ' + file.name} onClick={() => onChange(files.filter((_,position) => position !== index),'')}>Quitar</button>
    </li>)}</ul>}
  </div>;
}
