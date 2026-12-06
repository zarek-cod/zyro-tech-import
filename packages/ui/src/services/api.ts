export class ApiError extends Error {
  constructor(message: string, public code: string, public status: number, public fields: Record<string,string> = {}) {
    super(message);
  }
}
export function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : 'No se pudo conectar. Conservamos los datos para que puedas reintentar.';
}
export async function api<T>(path: string, options: { method?: string; data?: unknown; key?: string; signal?: AbortSignal } = {}): Promise<T> {
  const form = options.data instanceof FormData;
  const headers = new Headers({ 'X-Zyro-Request': '1' });
  if (!form && options.data !== undefined) headers.set('Content-Type','application/json');
  if (options.key) headers.set('Idempotency-Key',options.key);
  const body = form ? options.data as FormData : options.data === undefined ? undefined : JSON.stringify(options.data);
  const response = await fetch('/api/v1' + path,{ method: options.method ?? 'GET', body, headers, cache:'no-store',
    credentials:'same-origin', signal: options.signal ?? AbortSignal.timeout(20_000) });
  const data = await response.json().catch(() => null);
  if (data?.error === 'AUTH_REQUIRED' && path !== '/auth/session') window.dispatchEvent(new Event('zyro-session-expired'));
  if (!response.ok || data === null) throw new ApiError(data?.message ?? 'No se pudo conectar con el servidor.',data?.error ?? 'CONNECTION',response.status,data?.fields);
  return data as T;
}
