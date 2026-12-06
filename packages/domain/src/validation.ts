import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { z } from 'zod';
z.config(z.locales.es());

export type FieldErrors = Record<string, string>;
export function fieldErrors(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path.join('.') || '_form';
    fields[field] ??= issue.message;
  }
  return fields;
}

export function normalizePhone(value: string) {
  if (!/^\+?[\d ().-]{7,30}$/.test(value.trim())) return null;
  const phone = parsePhoneNumberFromString(value, { defaultCountry: 'PE', extract: false });
  return phone?.isValid() ? phone.number : null;
}

export const phone = z.string().transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (normalized) return normalized;
  ctx.addIssue({ code: 'custom', message: 'Ingresa un número peruano válido o incluye el prefijo internacional, por ejemplo +51.' });
  return z.NEVER;
});

const required = (label: string, min: number, max: number) => z.string({ error: `${label} es obligatorio.` })
  .trim().min(min, `${label} debe tener al menos ${min} caracteres.`).max(max, `${label} admite hasta ${max} caracteres.`);
const optionalText = (max: number) => z.string().trim().max(max, `Usa hasta ${max} caracteres.`).default('');
export const email = z.email({ error: 'Ingresa un correo válido.' }).max(254);
export const passwordRequirements = [
  { label: 'De 15 a 128 caracteres', valid: (value: string) => value.length >= 15 && value.length <= 128 },
  { label: 'Al menos 5 caracteres diferentes', valid: (value: string) => new Set(value).size >= 5 },
  { label: 'Evita patrones y contraseñas comunes', valid: (value: string) => !/password|contrase(?:ñ|n)a|qwerty|123456|administrador/i.test(value) },
];
export const password = z.string().superRefine((value, ctx) => {
  for (const requirement of passwordRequirements) if (!requirement.valid(value)) ctx.addIssue({ code: 'custom', message: requirement.label + '.' });
});
export const loginSchema = z.object({
  identity: required('El usuario o correo', 3, 254),
  password: z.string().min(1, 'Ingresa tu contraseña.').max(128),
  remember: z.boolean().default(false),
  otp: z.union([z.literal(''), z.string().regex(/^\d{6}$/, 'Ingresa los seis dígitos de la aplicación.')]).default(''),
});
export const changePasswordSchema = z.object({
  current: z.string().min(1, 'Ingresa tu contraseña actual.').max(128),
  password,
  confirmation: z.string(),
}).refine(value => value.password === value.confirmation, { path: ['confirmation'], message: 'Las contraseñas deben coincidir.' })
  .refine(value => value.current !== value.password, { path: ['password'], message: 'Elige una contraseña diferente de la actual.' });

export const topics = {
  availability: 'Disponibilidad', phone: 'Información sobre celulares', accessories: 'Accesorios', order: 'Pedido',
  repair: 'Servicio técnico', warranty: 'Garantía', quote: 'Cotización', promotions: 'Promociones',
  repairInfo: 'Información sobre una reparación', tradeIn: 'Celular como parte de pago', seller: 'Contacto con un vendedor',
} as const;
export const requestKinds = ['repair', 'warranty', 'quote', 'tradeIn', 'availability', 'seller', 'order'] as const;
export const repairIssues = ['Pantalla','Batería','Cámaras','Carga','No enciende','Software','Daño por líquidos','Diagnóstico general','Otro'] as const;
export const requestSchema = z.object({
  kind: z.enum(requestKinds), name: required('El nombre', 2, 100).regex(/^[\p{L}\p{M} .’'-]+$/u, 'Usa letras, espacios o guiones.'),
  phone, email: z.union([z.literal(''), email]).default(''),
  deviceBrand: optionalText(50), deviceModel: optionalText(80), issue: optionalText(30),
  description: required('La descripción', 12, 1200),
  privacy: z.literal(true, { error: 'Acepta el tratamiento de tus datos para enviar la solicitud.' }),
  whatsapp: z.boolean().default(false),
  turnstile: optionalText(2048),
}).superRefine((value, ctx) => {
  if (value.kind !== 'repair' && value.kind !== 'tradeIn') return;
  for (const [field, label] of [['deviceBrand', 'la marca'], ['deviceModel', 'el modelo']] as const) {
    if (value[field].length < 2) ctx.addIssue({ code: 'custom', path: [field], message: `Indica ${label} del equipo.` });
  }
  if (value.kind === 'repair' && !repairIssues.some(issue => issue === value.issue)) {
    ctx.addIssue({ code: 'custom', path: ['issue'], message: 'Selecciona el tipo de inconveniente.' });
  }
});

export const cartItemsSchema = z.array(z.object({
  variantId: z.uuid(), quantity: z.number().int().min(1).max(20), priceCents: z.number().int().min(0).max(100_000_000),
})).max(10).refine(items => new Set(items.map(item => item.variantId)).size === items.length, 'Agrupa las unidades de cada variante.');
export const couponSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{0,24}$/, 'Usa letras, números o guiones.').default('');

const money = z.number().int().min(0, 'El importe debe ser mayor o igual a cero.').max(100_000_000, 'Supera el importe permitido.');
export const unitNotesSchema = z.object({ aesthetic:optionalText(240), functional:optionalText(240), included:optionalText(240), history:optionalText(420) });
const variant = z.object({
  id: z.uuid().optional(), sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/, 'El SKU requiere de 2 a 40 caracteres.'),
  capacity: optionalText(40), color: optionalText(40), condition: z.enum(['new', 'used', 'refurbished']),
  priceCents: money, salePriceCents: money.nullable().default(null), saleUntil: z.iso.datetime().nullable().default(null),
  stock: z.number().int().min(0).max(100_000), battery: z.number().int().min(0).max(100).nullable().default(null),
  notes:unitNotesSchema.prefault({}),
}).superRefine((value, ctx) => {
  if ((value.salePriceCents !== null && (value.salePriceCents >= value.priceCents || !value.saleUntil)) ||
      (value.salePriceCents === null && value.saleUntil)) {
    ctx.addIssue({ code: 'custom', path: ['salePriceCents'], message: 'Indica un descuento inferior al precio regular y con fecha de vencimiento.' });
  }
  if (value.condition === 'new' && value.battery !== null) ctx.addIssue({ code: 'custom', path: ['battery'], message: 'La salud de batería solo corresponde a equipos usados o reacondicionados.' });
});
export const productSchema = z.object({
  name: optionalText(120), category: optionalText(50), brand: z.uuid().nullable().default(null), model: z.uuid().nullable().default(null),
  description: optionalText(3000), warranty: optionalText(500), specifications: optionalText(1500), compatibility: optionalText(500),
  seoTitle:optionalText(70),seoDescription:optionalText(160),
  photoIds: z.array(z.uuid()).max(6).default([]), variants: z.array(variant).max(12).default([]), publish: z.boolean().default(false),
}).superRefine((value, ctx) => {
  const error = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const keys = value.variants.map(item => [item.capacity, item.color, item.condition].join('|').toLocaleLowerCase('es-PE'));
  if (new Set(keys).size !== keys.length) error(['variants'], 'Cada combinación de capacidad, color y condición debe ser única.');
  if (new Set(value.variants.map(item => item.sku)).size !== value.variants.length) error(['variants'], 'Cada SKU debe ser único.');
  if (new Set(value.variants.flatMap(item => item.id ? [item.id] : [])).size !== value.variants.filter(item => item.id).length) error(['variants'], 'Cada ID de variante debe ser único.');
  if (new Set(value.photoIds).size !== value.photoIds.length) error(['photoIds'], 'Retira las fotografías duplicadas.');
  if (!value.publish) return;
  for (const [field, label] of [['name', 'el nombre'], ['category', 'la categoría'], ['brand', 'la marca'], ['model', 'el modelo'], ['description', 'la descripción'], ['warranty', 'la garantía'], ['specifications', 'las especificaciones']] as const) {
    if (!value[field]) error([field], `Completa ${label} antes de publicar.`);
  }
  if (!value.variants.length) error(['variants'], 'Agrega al menos una variante.');
  if (!value.photoIds.length) error(['photoIds'], 'Agrega al menos una fotografía.');
  value.variants.forEach((item,index) => {
    if (!item.priceCents) error(['variants',index,'priceCents'], 'Indica un precio regular mayor que cero para publicar.');
  });
  if (value.category === 'accesorios' && !value.compatibility) error(['compatibility'], 'Indica con qué equipos es compatible.');
  if (value.category === 'celulares') value.variants.forEach((item, index) => {
    if (!item.capacity) error(['variants', index, 'capacity'], 'Indica la capacidad del celular.');
    if (!item.color) error(['variants', index, 'color'], 'Indica el color del celular.');
    if (item.condition !== 'new' && item.battery === null) error(['variants', index, 'battery'], 'Indica la salud de la batería.');
  });
});
export type ProductInput = z.output<typeof productSchema>;

export const imageRules = { maxCount: 3, maxBytes: 3 * 1024 * 1024, formats: ['image/jpeg', 'image/png', 'image/webp'] };
export function imageFileError(files: File[]) {
  if (files.length > imageRules.maxCount) return 'Adjunta hasta tres fotos.';
  if (files.some(file => !imageRules.formats.includes(file.type))) return 'Usa imágenes JPG, PNG o WebP.';
  if (files.some(file => file.size < 16 || file.size > imageRules.maxBytes)) return 'Cada imagen debe tener contenido y pesar como máximo 3 MB.';
  return '';
}
