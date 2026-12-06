import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Brandmark({variant='horizontal', className='', alt='ZYRO TECH IMPORT'}: {
  variant?:'horizontal'|'symbol'|'vertical'; className?:string; alt?:string;
}) {
  return <span className={'zy-brandmark '+className} data-variant={variant}>
    <img className="zy-brand-day" src={'/brand/'+variant+'.webp'} alt={alt}/>
    <img className="zy-brand-night" src={'/brand/'+variant+'-light.webp'} alt={alt}/>
  </span>;
}

export function Overlay({open,onClose,title,children,placement='modal',className=''}:{
  open:boolean; onClose:()=>void; title:string; children:ReactNode; placement?:'modal'|'right'|'left'; className?:string;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const dialog = element.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  },[open]);
  return <dialog ref={element} className={'zy-overlay '+className} data-placement={placement} aria-labelledby={label}
    onCancel={onClose} onClick={event => {if (event.currentTarget===event.target) onClose();}}>
    <div className="zy-overlay-inner">
      <header className="zy-overlay-title"><h2 id={label}>{title}</h2><button className="zy-icon-button" type="button" aria-label="Cerrar" onClick={onClose}><X size={21}/></button></header>
      {open && children}
    </div>
  </dialog>;
}

export function LoadingTiles({count=4}:{count?:number}) {
  return <div className="zy-loading-grid" role="status" aria-label="Cargando">
    {Array.from({length:count},(_,index)=><span className="zy-skeleton" key={index}/>)}
  </div>;
}
