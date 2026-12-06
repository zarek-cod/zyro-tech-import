import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
export function ThemeToggle({iconOnly=false}:{iconOnly?:boolean}={}) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem('zyro-theme') === 'dark'; } catch { /* The theme still works with storage disabled. */ }
    setDark(saved);
    document.documentElement.dataset.theme = saved ? 'dark' : 'light';
  }, []);
  function toggle() {
    const next = !dark;
    const theme = next ? 'dark' : 'light';
    setDark(next);
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('zyro-theme',theme); } catch { /* This session can still switch theme. */ }
  }
  const caption=dark ? 'Modo claro' : 'Modo oscuro';
  return <button type="button" className={iconOnly?'zy-icon-button':'zy-button zy-button--glow'} disabled={dark === null} onClick={toggle}
    aria-pressed={!!dark} aria-label={caption} title={caption}>
    {dark ? <Sun size={18} aria-hidden="true"/> : <Moon size={18} aria-hidden="true"/>}{!iconOnly&&caption}
  </button>;
}
