import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { activeCampaigns, defaultStudio, type CommerceProduct, type Studio, type Variant } from '@zyro/domain';
import { api } from '@zyro/ui';

export type CartLine = { product: CommerceProduct; variant: Variant; quantity: number };
type Settings = {whatsapp:string;turnstileSiteKey:string};
type Content = {studio:Studio;demo:boolean;demoTracking:string|null};
type Saved = {cart:CartLine[];favorites:string[];comparison:string[]};
const empty:Saved = {cart:[],favorites:[],comparison:[]};

function read(key:string) {
  try {return {...empty,...JSON.parse(localStorage.getItem(key) ?? '{}')} as Saved;}
  catch {return empty;}
}
const ShopContext = createContext<ReturnType<typeof useCommerce>|null>(null);
function useCommerce() {
  const [settings,setSettings] = useState<Settings>();
  const [content,setContent] = useState<Content>({studio:defaultStudio,demo:false,demoTracking:null});
  const [key,setKey] = useState('');
  const [saved,setSaved] = useState<Saved>(empty);
  const [drawer,setDrawer] = useState(false);
  const [notice,setNotice] = useState('');
  useEffect(() => {
    api<Settings>('/settings').then(setSettings).catch(()=>{});
    api<Content>('/storefront').then(value=>{
      const namespace = 'zyro-commerce-v2:'+(value.demo?'demo':'normal');
      setContent(value);setSaved(read(namespace));setKey(namespace);
    }).catch(()=>{});
  },[]);
  useEffect(()=>{
    if (!key) return;
    try {localStorage.setItem(key,JSON.stringify(saved));} catch { /* The cart remains available for this tab. */ }
  },[key,saved]);
  useEffect(()=>{
    if (!notice) return;
    const timeout=window.setTimeout(()=>setNotice(''),3800);
    return ()=>clearTimeout(timeout);
  },[notice]);
  const {studio} = content;
  useEffect(()=>{
    const style=document.documentElement.style;
    style.setProperty('--studio-light',studio.light);
    style.setProperty('--studio-dark',studio.dark);
    style.setProperty('--studio-surface-light',studio.surfaceLight);
    style.setProperty('--studio-surface-dark',studio.surfaceDark);
    style.setProperty('--studio-radius',studio.radius+'px');
    style.setProperty('--studio-motion',Math.round(studio.motion*3.4)+'ms');
    style.setProperty('--studio-space',studio.compact?'clamp(2rem,4vw,3.6rem)':'clamp(2.8rem,6vw,5.8rem)');
    style.setProperty('--studio-font',studio.font==='space'?"'Space Grotesk Variable',var(--font-body)":studio.font==='manrope'?'var(--font-body)':'system-ui,sans-serif');
    style.setProperty('--campaign-opacity',String(studio.gradient/190));
    document.documentElement.dataset.depth=studio.effect;
  },[studio]);
  function add(product:CommerceProduct,variant:Variant) {
    if (variant.stock<1) return;
    const current=saved.cart.find(item=>item.variant.id===variant.id);
    if ((current && current.quantity>=Math.min(variant.stock,20)) || (!current && saved.cart.length>=10)) {
      setNotice('Alcanzaste el máximo disponible para este carrito.');return;
    }
    setSaved(previous=>({...previous,cart:current ? previous.cart.map(item=>item.variant.id===variant.id?{product,variant,quantity:item.quantity+1}:item)
      : [...previous.cart,{product,variant,quantity:1}]}));
    setNotice(product.name+' en tu carrito');
    setDrawer(true);
  }
  function quantity(id:string,quantity:number) {
    setSaved(previous=>({...previous,cart:previous.cart.flatMap(item=>item.variant.id!==id ? [item] : quantity<1 ? [] :
      [{...item,quantity:Math.min(quantity,Math.max(1,item.variant.stock),20)}])}));
  }
  function toggle(group:'favorites'|'comparison',id:string) {
    const values=saved[group];
    if (group==='comparison' && values.length>=3 && !values.includes(id)) {
      setNotice('Puedes comparar hasta tres equipos a la vez.');return;
    }
    setSaved(previous=>({...previous,[group]:previous[group].includes(id)?previous[group].filter(value=>value!==id):[...previous[group],id]}));
  }
  return {settings,content,studio,featured:activeCampaigns(studio),saved,drawer,setDrawer,notice,setNotice,add,quantity,toggle,
    clearCart:()=>setSaved(previous=>({...previous,cart:[]}))};
}
export function ShopProvider({children}:{children:ReactNode}) {
  const shop=useCommerce();
  return <ShopContext.Provider value={shop}>{children}</ShopContext.Provider>;
}
export function useShop() {
  const value=useContext(ShopContext);
  if (!value) throw new Error('Falta el contexto comercial.');
  return value;
}
export const stockLabel=(stock:number)=>stock===0?'Agotado':stock<=2?'Últimas unidades':'Disponible';
