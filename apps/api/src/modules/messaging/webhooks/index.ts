import { Hono } from 'hono';
import { z } from 'zod';
import { normalizePhone } from '@zyro/domain';
import { hmac, match } from '../../../core/crypto';
import { type Env, Problem, bytes } from '../../../core/http';

const eventSchema = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(z.object({ changes: z.array(z.object({ field: z.string(), value: z.object({
    metadata: z.object({ phone_number_id: z.string() }).optional(),
    messages: z.array(z.object({ from: z.string().max(22), type: z.string(),
      text: z.object({ body: z.string().max(4096) }).optional() })).optional(),
    statuses: z.array(z.object({
      id: z.string().max(250).startsWith('wamid.'), status: z.string(), timestamp: z.string().regex(/^\d{9,11}$/),
      biz_opaque_callback_data: z.string().max(200).optional(),
    })).optional(),
  }) })) })),
});
const rank: Record<string, number> = { sent: 1, failed: 2, delivered: 3, read: 4 };
export const webhook = new Hono<Env>()
  .get('/', c => {
    const secret = c.env.WA_VERIFY_TOKEN;
    const challenge = c.req.query('hub.challenge');
    if (!secret || c.req.query('hub.mode') !== 'subscribe' || !challenge ||
      !match(c.req.query('hub.verify_token') ?? '', secret)) throw new Problem(403, 'WEBHOOK_VERIFY', 'Verificación rechazada.');
    return c.text(challenge);
  })
  .post('/', async c => {
    const secret = c.env.WA_APP_SECRET;
    const body = await bytes(c, 512 * 1024);
    if (!secret || !match(c.req.header('x-hub-signature-256') ?? '', `sha256=${await hmac(secret, body)}`)) {
      throw new Problem(403, 'WEBHOOK_SIGNATURE', 'Firma inválida.');
    }
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder().decode(body)); }
    catch { throw new Problem(400, 'BAD_JSON', 'Webhook inválido.'); }
    const result = eventSchema.safeParse(payload);
    if (!result.success) return c.json({ ok: true });
    for (const entry of result.data.entry) for (const change of entry.changes) {
      if (change.field !== 'messages' || change.value.metadata?.phone_number_id !== c.env.WA_PHONE_NUMBER_ID) continue;
      for (const incoming of change.value.messages ?? []) {
        if (incoming.type !== 'text' || !/^(stop|baja|salir|cancelar avisos)$/i.test(incoming.text?.body.trim() ?? '')) continue;
        const number = normalizePhone('+' + incoming.from);
        if (number) await c.env.DB.prepare('UPDATE requests SET opted_in=0 WHERE phone=? AND opted_in=1').bind(number).run();
      }
      for (const event of change.value.statuses ?? []) {
        if (!Object.hasOwn(rank, event.status)) continue;
        const time = Number(event.timestamp) * 1000;
        if (time > Date.now() + 300_000) continue;
        const { DB: db } = c.env;
        await db.batch([
          db.prepare('INSERT OR IGNORE INTO delivery_receipts VALUES (?,?,?)').bind(event.id, event.status, time),
          db.prepare(`UPDATE outbox SET status=?,status_at=?,provider_id=?,error=CASE WHEN ?='failed' THEN 'DELIVERY_FAILED' ELSE NULL END
            WHERE (provider_id=? OR (provider_id IS NULL AND key=? AND status IN ('sending','uncertain')))
            AND ? > CASE status WHEN 'sent' THEN 1 WHEN 'failed' THEN 2 WHEN 'delivered' THEN 3 WHEN 'read' THEN 4 ELSE 0 END`)
            .bind(event.status, time, event.id, event.status, event.id, event.biz_opaque_callback_data ?? '', rank[event.status]),
        ]);
      }
    }
    return c.json({ ok: true });
  });
