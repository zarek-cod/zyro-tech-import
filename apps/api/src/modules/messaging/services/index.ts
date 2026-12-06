import { initialWhatsApp, limaDate, normalizePhone } from '@zyro/domain';
import { type Bindings, local } from '../../../core/http';
import { cloudProvider, mockProvider, type Outcome } from '../providers/whatsapp-cloud';

const labels: Record<string, string> = {
  repair: 'Nueva solicitud de servicio técnico', order: 'Nuevo pedido', quote: 'Nueva solicitud de cotización',
  availability: 'Nueva consulta de disponibilidad', seller: 'Nueva consulta comercial', warranty: 'Nueva solicitud de garantía',
  tradeIn: 'Nueva renovación de celular', low_stock: 'Producto con stock bajo', no_stock: 'Producto agotado',
  pending: 'Solicitud pendiente', system_error: 'Error del sistema',
  received: 'Confirmación de solicitud', order_received: 'Confirmación de pedido', diagnosis: 'Diagnóstico disponible',
  quoted: 'Cotización preparada', approved: 'Reparación aprobada', repairing: 'En reparación', testing: 'Equipo en pruebas',
  ready: 'Equipo listo para recoger', delivered: 'Solicitud completada', cancelled: 'Solicitud cancelada',
  available: 'Producto disponible', warranty_ready: 'Actualización de garantía',
};
export async function destination(env: Bindings, key = 'whatsapp') {
  const saved = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<string>('value');
  return saved ?? initialWhatsApp;
}
export function mode(env: Bindings) {
  if (local(env) && (env.WA_MODE === 'mock' || !env.WA_MODE)) return 'mock';
  const valid = env.WA_TOKEN && /^\d+$/.test(env.WA_PHONE_NUMBER_ID ?? '') && /^v\d+\.\d+$/.test(env.WA_GRAPH_VERSION ?? '')
    && env.WA_APP_SECRET && env.WA_VERIFY_TOKEN && env.WA_TEMPLATES && validUrl(env.ADMIN_URL) && validUrl(env.STORE_URL);
  if (valid && env.WA_MODE === 'cloud' && !local(env)) return 'cloud';
  if (valid && env.WA_MODE === 'cloud-test' && local(env)) return 'cloud-test';
  return 'disabled';
}
function validUrl(value?: string) {
  try { return new URL(value ?? '').protocol === 'https:'; } catch { return false; }
}
export const enqueue = (env: Bindings, key: string, event: string, audience: 'admin' | 'customer', requestId: string | null, reference: string) => {
  const now = Date.now();
  return env.DB.prepare('INSERT OR IGNORE INTO outbox(key,event,audience,request_id,reference,created,next_at) VALUES (?,?,?,?,?,?,?)')
    .bind(key, event, audience, requestId, reference, now, now);
};

interface Job { key: string; event: string; audience: 'admin' | 'customer'; request_id: string | null; reference: string; created: number; attempts: number }
export async function drain(env: Bindings) {
  const active = mode(env);
  if (active === 'disabled') return;
  const db = env.DB;
  const now = Date.now();
  await db.prepare("UPDATE outbox SET status='uncertain',error='INTERRUPTED' WHERE status='sending' AND last_attempt<?").bind(now - 120_000).run();
  const jobs = (await db.prepare("SELECT * FROM outbox WHERE status IN ('queued','retry') AND next_at<=? ORDER BY created LIMIT 12").bind(now).all<Job>()).results;
  for (const job of jobs) {
    const customer = job.audience === 'customer';
    const request = customer && job.request_id ? await db.prepare('SELECT phone,opted_in FROM requests WHERE id=?').bind(job.request_id).first<{phone: string; opted_in: number}>() : null;
    const recipient = normalizePhone(customer ? request?.phone ?? '' : await destination(env, 'whatsapp_admin'));
    const config = recipient && (active === 'mock' || (active === 'cloud-test' ? recipient === initialWhatsApp : (customer || env.WA_ADMIN_OPT_IN === recipient)));
    if (!recipient || (customer && !request?.opted_in)) {
      await db.prepare("UPDATE outbox SET status='skipped',error='NO_CONSENT' WHERE key=? AND status IN ('queued','retry')").bind(job.key).run();
      continue;
    }
    if (!config) continue;
    const claim = await db.prepare(`UPDATE outbox SET status='sending',attempts=attempts+1,last_attempt=?,recipient=?
      WHERE key=? AND status IN ('queued','retry') AND next_at<=?
      AND (SELECT count(*) FROM outbox WHERE recipient=? AND last_attempt>?)<12
      AND (audience='admin' OR EXISTS(SELECT 1 FROM requests WHERE id=outbox.request_id AND opted_in=1))`)
      .bind(now, recipient, job.key, now, recipient, now - 3_600_000).run();
    if (!claim.meta.changes) continue;
    let result: Outcome;
    if (active === 'mock') result = await mockProvider.send({ key: job.key, recipient, template: 'mock', language: 'es', parameters: [] });
    else {
      let template: { name?: string; language?: string } | undefined;
      try {
        const templates = JSON.parse(env.WA_TEMPLATES ?? '{}');
        template = templates[`${job.audience}.${job.event}`] ?? templates[job.audience];
      } catch { /* An invalid configuration is recorded on the job. */ }
      if (!template?.name || !/^[a-z\d_]+$/.test(template.name) || !template.language || !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(template.language)) {
        result = { status: 'failed', error: 'TEMPLATE_CONFIG' };
      } else {
        const link = customer ? new URL('/', env.STORE_URL) : new URL('/solicitudes', env.ADMIN_URL);
        if (!customer && job.request_id) link.searchParams.set('solicitud', job.request_id);
        const title = (active === 'cloud-test' ? '[ZYRO TECH IMPORT — PRUEBA DE DESARROLLO] ' : '') + (labels[job.event] ?? 'Actualización');
        result = await cloudProvider(env).send({ key: job.key, recipient, template: template.name, language: template.language,
          parameters: [title, job.reference, limaDate(job.created), link.toString()] });
      }
    }
    const state = result.status === 'retry' && job.attempts >= 3 ? 'failed' : result.status;
    await db.prepare(`UPDATE outbox SET status=?,provider_id=coalesce(provider_id,?),error=?,next_at=? WHERE key=? AND status IN ('sending','uncertain')`)
      .bind(state, result.providerId ?? null, result.error ?? null, now + (result.delay ?? 0) * 2 ** job.attempts, job.key).run();
  }
}

export async function maintenance(env: Bindings) {
  const now = Date.now();
  const day = 86_400_000;
  const db = env.DB;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now),
    db.prepare('DELETE FROM rate_limits WHERE window < ?').bind(Math.floor((now - day) / 1000)),
    db.prepare('DELETE FROM submission_keys WHERE created < ?').bind(now - day),
    db.prepare('DELETE FROM duplicate_submissions WHERE window < ?').bind(Math.floor((now - day) / 600_000)),
    db.prepare('DELETE FROM delivery_receipts WHERE time < ?').bind(now - 30 * day),
    db.prepare("DELETE FROM outbox WHERE created < ? AND status IN ('queued','retry')").bind(now - 3 * day),
    db.prepare("DELETE FROM outbox WHERE created < ?").bind(now - 30 * day),
  ]);
  const unused = (await db.prepare('SELECT id FROM media WHERE request_id IS NULL AND product_id IS NULL AND created < ? LIMIT 50')
    .bind(now - day).all<{id: string}>()).results;
  for (const { id } of unused) {
    const removed = await db.prepare('DELETE FROM media WHERE id=? AND product_id IS NULL AND request_id IS NULL').bind(id).run();
    if (removed.meta.changes) await env.MEDIA.delete(id);
  }
  const oldRequests = (await db.prepare("SELECT id FROM requests WHERE kind<>'order' AND status IN ('delivered','cancelled') AND updated < ? LIMIT 30")
    .bind(now - 180 * day).all<{id: string}>()).results;
  for (const { id } of oldRequests) {
    const attachments = (await db.prepare('SELECT id FROM media WHERE request_id=?').bind(id).all<{id: string}>()).results;
    if (attachments.length) await env.MEDIA.delete(attachments.map(item => item.id));
    await db.prepare('DELETE FROM requests WHERE id=?').bind(id).run();
  }
  await db.prepare(`UPDATE requests SET name='',phone='',email='',description='',opted_in=0 WHERE id IN
    (SELECT id FROM requests WHERE kind='order' AND status IN ('delivered','cancelled') AND name<>'' AND updated<? LIMIT 100)`).bind(now-180*day).run();
  const pending = (await db.prepare("SELECT id FROM requests WHERE status IN ('received','quoted') AND updated < ? ORDER BY updated DESC LIMIT 25")
    .bind(now - 2 * day).all<{id: string}>()).results;
  if (pending.length && mode(env) !== 'disabled') await db.batch(pending.map(({ id }) => enqueue(env, `pending:${id}:${Math.floor(now / (7 * day))}`, 'pending', 'admin', id, id)));
  await drain(env);
}
