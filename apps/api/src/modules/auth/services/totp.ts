import { Secret, TOTP } from 'otpauth';
import { hex, unhex } from '../../../core/crypto';
import { Problem } from '../../../core/http';

export const totpConfigured = (key?: string) => !!key && /^[a-f\d]{64}$/i.test(key);
const cipherKey = (key: string | undefined) => {
  if (!key || !totpConfigured(key)) throw new Problem(503, 'TOTP_CONFIG', 'El segundo factor requiere configuración del servidor.');
  return crypto.subtle.importKey('raw', unhex(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
};
const authenticator = (secret: Secret, label: string) => new TOTP({ issuer: 'ZYRO TECH IMPORT', label, secret });
export async function startTotp(key: string | undefined, label: string) {
  const secret = new Secret({ size: 20 });
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(label) }, await cipherKey(key), new TextEncoder().encode(secret.base32));
  return { encrypted: hex(iv) + hex(new Uint8Array(encrypted)), secret: secret.base32, uri: authenticator(secret, label).toString() };
}
export async function totpStep(key: string | undefined, label: string, encrypted: string, otp: string) {
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(encrypted.slice(0, 24)), additionalData: new TextEncoder().encode(label) }, await cipherKey(key), unhex(encrypted.slice(24)));
  const engine = authenticator(Secret.fromBase32(new TextDecoder().decode(clear)), label);
  const now = Date.now();
  const delta = engine.validate({ token: otp, timestamp: now, window: 1 });
  return delta === null ? null : Math.floor(now / 30_000) + delta;
}
