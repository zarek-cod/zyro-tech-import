import { Hono, type MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { changePasswordSchema, loginSchema } from '@zyro/domain';
import { digest, dummyHash, hashPassword, token, verifyPassword } from '../../../core/crypto';
import { type ApiContext, type Env, type Identity, Problem, audit, ip, json, local, rate, validate } from '../../../core/http';
import { startTotp, totpConfigured, totpStep } from '../services/totp';

interface User {
  id: string; username: string; email: string | null; role: Identity['role']; must_change: number;
  password_hash: string; auth_version: number; totp: string | null; totp_pending: string | null; totp_until: number | null;
}
const sessionCookie = (c: ApiContext) => local(c.env) ? 'zyro_session' : '__Host-zyro_session';
const writeCookie = (c: ApiContext, value: string, maxAge?: number) => setCookie(c, sessionCookie(c), value, {
  path: '/', sameSite: 'Strict', httpOnly: true, secure: !local(c.env), maxAge,
});
const userById = (c: ApiContext) => c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(c.get('identity').id).first<User>();
const unauthenticated = () => new Problem(401, 'AUTH_REQUIRED', 'Inicia sesión para continuar.');
const invalid = () => new Problem(401, 'INVALID_CREDENTIALS', 'Revisa el usuario, la contraseña y el código de seguridad.');
const profile = ({ username, email, role, mustChange, expires, twoFactor }: Identity) => ({ username, email, role, mustChange, expires, twoFactor });

async function newSession(c: ApiContext, user: User, remember = false) {
  const value = token();
  const hashed = await digest(value);
  const now = Date.now();
  const duration = user.must_change ? 900 : remember ? 604800 : 28800;
  const expires = now + duration * 1000;
  await c.env.DB.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?)')
    .bind(hashed, user.id, user.auth_version, expires, now, (c.req.header('user-agent') ?? 'Dispositivo sin identificar').slice(0, 180)).run();
  writeCookie(c, value, remember && !user.must_change ? duration : undefined);
  return profile({ id: user.id, username: user.username, email: user.email, role: user.role,
    mustChange: !!user.must_change, token: hashed, expires, twoFactor: !!user.totp });
}

export const session: MiddlewareHandler<Env> = async (c, next) => {
  const value = getCookie(c, sessionCookie(c));
  if (!value || !/^[a-f\d]{64}$/.test(value)) throw unauthenticated();
  const hashed = await digest(value);
  const row = await c.env.DB.prepare(`SELECT u.id,u.username,u.email,u.role,u.must_change,u.totp,s.expires FROM sessions s
    JOIN users u ON u.id=s.user_id AND u.auth_version=s.version WHERE s.token=? AND s.expires>?`)
    .bind(hashed, Date.now()).first<User & {expires: number}>();
  if (!row) throw unauthenticated();
  c.set('identity', { id: row.id, username: row.username, email: row.email, role: row.role, token: hashed, expires: row.expires,
    mustChange: !!row.must_change, twoFactor: !!row.totp });
  c.header('Cache-Control', 'no-store');
  await next();
};
export const changed: MiddlewareHandler<Env> = async (c, next) => {
  if (c.get('identity').mustChange) throw new Problem(403, 'PASSWORD_CHANGE_REQUIRED', 'Cambia la contraseña temporal para continuar.');
  await next();
};
export const owner: MiddlewareHandler<Env> = async (c, next) => {
  if (c.get('identity').role !== 'owner') throw new Problem(403, 'FORBIDDEN', 'Tu rol no tiene permiso para realizar esta acción.');
  await next();
};

const credentials = z.object({ current: z.string().min(1).max(128), otp: z.string().regex(/^\d{6}$/) });
export const auth = new Hono<Env>()
  .post('/login', async c => {
    await rate(c, `login-ip:${ip(c)}`, 25, 900);
    const input = validate(loginSchema, await json(c));
    const identity = input.identity.toLowerCase();
    const user = await c.env.DB.prepare('SELECT * FROM users WHERE username=? OR email=?').bind(identity, identity).first<User>();
    await rate(c, `login-user:${user?.id ?? await digest(identity)}`, 8, 900);
    if (!(await verifyPassword(input.password, user?.password_hash ?? dummyHash)) || !user) {
      await audit(c.env.DB, user?.id ?? null, 'login.rejected').run();
      throw invalid();
    }
    if (user.totp) {
      if (!input.otp) throw new Problem(401, 'OTP_REQUIRED', 'Ingresa el código de tu aplicación de autenticación.');
      const step = await totpStep(c.env.AUTH_TOTP_KEY, user.username, user.totp, input.otp);
      const consumed = step === null ? null : await c.env.DB.prepare('UPDATE users SET totp_step=? WHERE id=? AND totp_step < ? AND auth_version=?')
        .bind(step, user.id, step, user.auth_version).run();
      if (!consumed?.meta.changes) {
        await audit(c.env.DB, user.id, 'login.otp_rejected').run();
        throw invalid();
      }
    }
    const result = await newSession(c, user, input.remember);
    await audit(c.env.DB, user.id, 'login.succeeded').run();
    return c.json(result);
  })
  .get('/session', session, c => c.json({ ...profile(c.get('identity')), totpAvailable: totpConfigured(c.env.AUTH_TOTP_KEY) }))
  .post('/logout', session, async c => {
    const { id, token: hashed } = c.get('identity');
    await c.env.DB.batch([c.env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(hashed), audit(c.env.DB, id, 'session.logout')]);
    writeCookie(c, '', 0);
    return c.json({ ok: true });
  })
  .post('/password', session, async c => {
    const identity = c.get('identity');
    await rate(c, `password:${identity.id}`, 8, 900);
    const input = validate(changePasswordSchema, await json(c));
    const user = await userById(c);
    if (!user || !(await verifyPassword(input.current, user.password_hash))) throw new Problem(400, 'PASSWORD_INCORRECT', 'Revisa la contraseña actual.', { current: 'La contraseña actual no coincide.' });
    const updated = await c.env.DB.prepare(`UPDATE users SET password_hash=?,must_change=0,auth_version=auth_version+1
      WHERE id=? AND auth_version=? RETURNING *`).bind(await hashPassword(input.password), user.id, user.auth_version).first<User>();
    if (!updated) throw new Problem(409, 'SESSION_CHANGED', 'Tu sesión cambió. Vuelve a iniciar sesión.');
    await audit(c.env.DB, user.id, 'password.changed').run();
    return c.json(await newSession(c, updated));
  })
  .get('/sessions', session, changed, async c => {
    const identity = c.get('identity');
    const results = (await c.env.DB.prepare(`SELECT substr(s.token,1,24) AS id,s.created,s.expires,s.agent,s.token=? AS current FROM sessions s
      JOIN users u ON u.id=s.user_id AND u.auth_version=s.version WHERE s.user_id=? AND s.expires>? ORDER BY s.created DESC LIMIT 50`)
      .bind(identity.token, identity.id, Date.now()).all()).results;
    return c.json(results);
  })
  .delete('/sessions/:id', session, changed, async c => {
    const { id, token: current } = c.get('identity');
    const selection = c.req.param('id');
    if (selection !== 'all' && !/^[a-f\d]{24}$/.test(selection)) throw new Problem(404, 'SESSION', 'Sesión no encontrada.');
    const statement = selection === 'all'
      ? c.env.DB.prepare('UPDATE users SET auth_version=auth_version+1 WHERE id=?').bind(id)
      : c.env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND substr(token,1,24)=?').bind(id, selection);
    await c.env.DB.batch([statement, audit(c.env.DB, id, 'session.revoked', selection === 'all' ? 'all' : null)]);
    const loggedOut = selection === 'all' || current.startsWith(selection);
    if (loggedOut) writeCookie(c, '', 0);
    return c.json({ loggedOut });
  })
  .get('/activity', session, changed, async c => c.json((await c.env.DB.prepare(`SELECT event,created FROM audit WHERE actor = ?
    AND (event LIKE 'login.%' OR event LIKE 'password.%' OR event LIKE 'session.%' OR event LIKE 'totp.%') ORDER BY id DESC LIMIT 30`)
    .bind(c.get('identity').id).all()).results))
  .post('/totp/start', session, changed, async c => {
    const user = await userById(c);
    const input = validate(credentials.pick({ current: true }), await json(c));
    await rate(c, `totp:${c.get('identity').id}`, 12, 900);
    if (!user || !(await verifyPassword(input.current, user.password_hash))) throw invalid();
    if (user.totp) throw new Problem(409, 'TOTP_ACTIVE', 'El segundo factor ya está activo.');
    const setup = await startTotp(c.env.AUTH_TOTP_KEY, user.username);
    const started = await c.env.DB.prepare('UPDATE users SET totp_pending=?,totp_until=? WHERE id=? AND auth_version=? AND totp IS NULL')
      .bind(setup.encrypted, Date.now() + 600_000, user.id, user.auth_version).run();
    if (!started.meta.changes) throw unauthenticated();
    return c.json({ secret: setup.secret, uri: setup.uri });
  })
  .post('/totp/confirm', session, changed, async c => {
    const user = await userById(c);
    const input = validate(credentials, await json(c));
    await rate(c, `totp:${c.get('identity').id}`, 12, 900);
    if (!user?.totp_pending || (user.totp_until ?? 0) < Date.now() || !(await verifyPassword(input.current, user.password_hash))) throw invalid();
    const step = await totpStep(c.env.AUTH_TOTP_KEY, user.username, user.totp_pending, input.otp);
    if (step === null) throw invalid();
    const updated = await c.env.DB.prepare(`UPDATE users SET totp=totp_pending,totp_pending=NULL,totp_until=NULL,totp_step=?,auth_version=auth_version+1
      WHERE id=? AND totp_pending=? AND totp IS NULL AND auth_version=? RETURNING *`).bind(step, user.id, user.totp_pending, user.auth_version).first<User>();
    if (!updated) throw unauthenticated();
    await audit(c.env.DB, user.id, 'totp.enabled').run();
    return c.json(await newSession(c, updated));
  });
