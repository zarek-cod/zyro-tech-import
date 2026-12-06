import type { Bindings } from '../../../core/http';

export type Outcome = {
  status: 'simulated' | 'accepted' | 'failed' | 'retry' | 'uncertain';
  providerId?: string; error?: string; delay?: number;
};
export type Outbound = { key: string; recipient: string; template: string; language: string; parameters: string[] };
export interface MessagingProvider { send(message: Outbound): Promise<Outcome> }
export const mockProvider: MessagingProvider = { async send() { return { status: 'simulated' }; } };

export function cloudProvider(env: Bindings, transport: typeof fetch = fetch): MessagingProvider {
  return {
    async send(message) {
      const endpoint = `https://graph.facebook.com/${env.WA_GRAPH_VERSION}/${env.WA_PHONE_NUMBER_ID}/messages`;
      try {
        const response = await transport(endpoint, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
          headers: { Authorization: `Bearer ${env.WA_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_product: 'whatsapp', recipient_type: 'individual', to: message.recipient.slice(1),
            biz_opaque_callback_data: message.key, type: 'template',
            template: { name: message.template, language: { code: message.language },
              components: [{ type: 'body', parameters: message.parameters.map(text => ({ type: 'text', text })) }] },
          }),
        });
        if (response.status === 429) {
          const header = response.headers.get('Retry-After');
          const delay = header && /^\d+$/.test(header) ? Number(header) * 1000 : 60_000;
          return { status: 'retry', error: 'GRAPH_RATE_LIMIT', delay: Math.max(60_000, Math.min(delay, 86_400_000)) };
        }
        if (response.status >= 500 || response.status === 408) return { status: 'uncertain', error: `GRAPH_${response.status}` };
        if (!response.ok) return { status: 'failed', error: `GRAPH_${response.status}` };
        const payload = await response.json() as { messages?: { id?: string }[] };
        const providerId = payload.messages?.[0]?.id;
        return typeof providerId === 'string' && providerId.startsWith('wamid.')
          ? { status: 'accepted', providerId } : { status: 'uncertain', error: 'GRAPH_RESPONSE' };
      } catch { return { status: 'uncertain', error: 'GRAPH_CONNECTION' }; }
    },
  };
}
