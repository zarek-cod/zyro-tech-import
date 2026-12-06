import { useEffect, useRef } from 'react';

type Widget = {
  render(element: HTMLElement, options: Record<string,unknown>): string;
  remove(id: string): void;
  reset(id: string): void;
};
let widgetScript: Promise<Widget> | undefined;
function loadWidget() {
  return widgetScript ??= new Promise<Widget>((resolve,reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      const widget = (window as Window & {turnstile?: Widget}).turnstile;
      if (widget) resolve(widget);
      else reject(new Error('Turnstile'));
    };
    script.onerror = () => { widgetScript = undefined; script.remove(); reject(new Error('Turnstile')); };
    document.head.append(script);
  });
}
export function Turnstile({ id, siteKey, attempt, onToken }: {id: string; siteKey: string; attempt: number; onToken: (token: string) => void}) {
  const element = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  useEffect(() => {
    if (!siteKey) return;
    let remove = () => {};
    let active = true;
    loadWidget().then(widget => {
      if (!active || !element.current) return;
      const id = widget.render(element.current, { sitekey: siteKey, action:'request', callback: (token: string) => callback.current(token),
        'expired-callback': () => callback.current(''), 'error-callback': () => callback.current('') });
      remove = () => widget.remove(id);
    }).catch(() => { if (active) callback.current(''); });
    return () => { active = false; remove(); };
  },[siteKey,attempt]);
  return <div ref={element} id={id} tabIndex={-1}/>;
}
