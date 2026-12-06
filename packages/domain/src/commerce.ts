import { z } from 'zod';

export type Variant = {
  id: string; sku: string; capacity: string; color: string; condition: 'new' | 'used' | 'refurbished';
  priceCents: number; regularPrice: number; salePriceCents: number | null; saleUntil: string | null; stock: number; battery: number | null;
  offerPriceCents?:number;offerExpires?:number|null;offerServerNow?:number;
  notes?:{aesthetic:string;functional:string;included:string;history:string};
};
export type CommerceProduct = {
  id: string; name: string; category: string | null; categoryName: string | null; brandName: string | null; modelName: string | null;
  description: string; warranty: string; specifications: string; compatibility: string; photos: string[];
  variants: Variant[]; updated: number; published: number;
  seoTitle?:string;seoDescription?:string;
};
export type Page<T> = { items: T[]; total: number; page: number; size: number; pages: number };
export type Facets = { categories: { id: string; name: string }[]; brands: string[]; colors: string[]; capacities: string[] };
export const productPhoto = (id: string) => '/api/v1/catalog/photo/' + id;
export const productPath = (id: string) => '/producto/?id=' + encodeURIComponent(id);

export const campaignImages = {
  hero: '/editorial/hero.webp', new: '/editorial/hero.webp', offers: '/editorial/hero.webp',
  renewed: '/editorial/renovados.webp', audio: '/editorial/audio.webp', repair: '/editorial/repair.webp', holiday: '/editorial/navidad.webp',
};
export const themePresets = {
  'ZYRO Classic': { light: '#1747cf', dark: '#8cb3ff' },
  'Azul Ártico': { light: '#1647ae', dark: '#9be4ff' },
  'Medianoche': { light: '#302dd0', dark: '#b1aaff' },
  'Titanio': { light: '#334e75', dark: '#b3cced' },
  'Navidad': { light: '#075e53', dark: '#90e5d6' },
};
const color = z.string().regex(/^#[a-f\d]{6}$/i,'Selecciona un color hexadecimal.');
const relative = z.enum(['/catalogo/','/celulares/','/seminuevos/','/accesorios/','/promociones/','/novedades/','/servicio-tecnico/','/contacto/']);
const campaign = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,24}$/), title: z.string().trim().min(2).max(64), subtitle: z.string().trim().max(125),
  image: z.enum(['hero','new','offers','renewed','audio','repair','holiday']), href: relative, cta: z.string().trim().min(2).max(30),
  enabled: z.boolean(), start: z.number().int().nonnegative().nullable(), end: z.number().int().positive().nullable(),
}).refine(value => value.start === null || value.end === null || value.end > value.start,'La campaña debe terminar después de su inicio.');
export const studioSchema = z.object({
  light: color, dark: color, surfaceLight: color, surfaceDark: color,
  font: z.enum(['space','manrope','system']),
  radius: z.number().int().min(4).max(30), motion: z.number().int().min(0).max(100), gradient: z.number().int().min(0).max(100),
  compact: z.boolean(), logo: z.enum(['horizontal','symbol']), effect: z.enum(['soft','strong','flat']),
  announcement: z.string().trim().max(105), footer: z.string().trim().max(110),
  campaigns: z.array(campaign).max(8),
}).refine(value => new Set(value.campaigns.map(item => item.id)).size === value.campaigns.length,'Cada campaña necesita un identificador único.');
export type Campaign = z.infer<typeof campaign>;
export type Studio = z.infer<typeof studioSchema>;
export function activeCampaigns(studio: Studio, now = Date.now()) {
  return studio.campaigns.filter(item => item.enabled && (item.start === null || item.start <= now) && (item.end === null || item.end > now));
}
export const defaultStudio: Studio = {
  ...themePresets['ZYRO Classic'],surfaceLight:'#f4f6fa',surfaceDark:'#0b1423',font:'space',radius:16,motion:65,gradient:65,
  compact:false,logo:'horizontal',effect:'soft',announcement:'Tecnología y servicio técnico en Perú',footer:'',
  campaigns:[
    {id:'principal',title:'Tecnología a otro nivel.',subtitle:'Celulares, accesorios y atención técnica. Encuentra el equipo adecuado para ti.',image:'hero',href:'/catalogo/',cta:'Explorar catálogo',enabled:true,start:null,end:null},
    {id:'renovados',title:'Estrena un seminuevo.',subtitle:'Compara condiciones y revisa la salud de batería de cada variante.',image:'renewed',href:'/seminuevos/',cta:'Ver seminuevos',enabled:true,start:null,end:null},
    {id:'audio',title:'Dale espacio a tu sonido.',subtitle:'Explora audio y accesorios para acompañar tu día.',image:'audio',href:'/accesorios/',cta:'Ver accesorios',enabled:true,start:null,end:null},
    {id:'soporte',title:'Tu equipo merece un diagnóstico.',subtitle:'Registra la consulta y sigue el avance de la atención.',image:'repair',href:'/servicio-tecnico/',cta:'Ir a servicio técnico',enabled:true,start:null,end:null},
  ],
};
export function surfaceContrast(accent: string, surface: string) {
  const luminance = (color: string) => [0.2126,0.7152,0.0722].reduce((sum,weight,index) => {
    const value = parseInt(color.slice(1 + index * 2,3 + index * 2),16) / 255;
    return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  },0);
  const first = luminance(accent);
  const second = luminance(surface);
  return (Math.max(first,second)+0.05)/(Math.min(first,second)+0.05);
}
