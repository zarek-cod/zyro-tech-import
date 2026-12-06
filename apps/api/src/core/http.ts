import type { Context } from 'hono';
import type { z } from 'zod';
import { fieldErrors, type FieldErrors } from '@zyro/domain';

export interface Bindings {
  DB: D1Database; MEDIA: R2Bucket; APP_ENV?: string; ALLOWED_ORIGINS?: string;
  ADMIN_URL?: string; STORE_URL?: string; AUTH_TOTP_KEY?: string; TURNSTILE_SITE_KEY?: string; TURNSTILE_SECRET?: string;
  WA_MODE?: string; WA_GRAPH_VERSION?: string; WA_PHONE_NUMBER_ID?: string; WA_TOKEN?: string; WA_APP_SECRET?: string;
  WA_VERIFY_TOKEN?: string; WA_TEMPLATES?: string; WA_ADMIN_OPT_IN?: string;
  ZYRO_DEMO?: string;
}
export interface Identity {
  id: string; username: string; email: string | null; role: 'owner' | 'operator'; mustChange: boolean;
  token: string; expires: number; twoFactor: boolean;
}
export type Env = { Bindings: Bindings; Variables: { identity: Identity } };
export type ApiContext = Context<Env>;
export const local = (env: Bindings) => env.APP_ENV === 'development' || env.APP_ENV === 'test';

export class Problem extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503, public code: string, message: string, public fields?: FieldErrors) {
    super(message);
  }
}
export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Problem(400, 'VALIDATION', 'Revisa los campos señalados.', fieldErrors(result.error));
  return result.data;
}
export async function bytes(c: ApiContext, limit: number) {
  if (Number(c.req.header('content-length')) > limit) throw new Problem(413, 'TOO_LARGE', 'El contenido supera el tamaño permitido.');
  const reader = c.req.raw.body?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  if (reader) try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        void reader.cancel();
        throw new Problem(413, 'TOO_LARGE', 'El contenido supera el tamaño permitido.');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  return body;
}
export async function json(c: ApiContext) {
  if (!c.req.header('content-type')?.startsWith('application/json')) throw new Problem(415, 'CONTENT_TYPE', 'Usa un cuerpo JSON.');
  const body = await bytes(c, 128 * 1024);
  try { return JSON.parse(new TextDecoder().decode(body)) as unknown; }
  catch { throw new Problem(400, 'BAD_JSON', 'El contenido enviado no es JSON válido.'); }
}
export const ip = (c: ApiContext) => c.req.header('cf-connecting-ip') ?? 'local';
export async function rate(c: ApiContext, key: string, limit: number, seconds: number) {
  const window = Math.floor(Date.now() / (seconds * 1000)) * seconds;
  const row = await c.env.DB.prepare(`INSERT INTO rate_limits VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window = excluded.window THEN count + 1 ELSE 1 END, window = excluded.window
    RETURNING count`).bind(key, window).first<{count: number}>();
  if (!row || row.count > limit) {
    c.header('Retry-After', String(seconds - (Math.floor(Date.now() / 1000) - window)));
    throw new Problem(429, 'RATE_LIMIT', 'Demasiados intentos. Espera unos minutos y vuelve a intentar.');
  }
}
export const audit = (db: D1Database, actor: string | null, event: string, target: string | null = null) =>
  db.prepare('INSERT INTO audit(actor,event,target,created) VALUES (?,?,?,?)').bind(actor, event, target, Date.now());
