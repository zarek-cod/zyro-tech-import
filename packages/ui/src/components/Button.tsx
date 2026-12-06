import type { ButtonHTMLAttributes } from 'react';
type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'liquid' | 'glow'; loading?: boolean };
export function Button({variant='solid', loading=false, disabled, children, className='', type='button', ...rest}: Props) {
  return <button {...rest} type={type} disabled={disabled || loading} aria-busy={loading} className={`zy-button zy-button--${variant} ${className}`}>
    {loading && <span className="zy-spinner" aria-hidden="true"/>}<span>{loading ? 'Cargando…' : children}</span>
  </button>;
}
