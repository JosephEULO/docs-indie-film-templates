// Small shared helpers for the Worker: answers, errors, ids, hashing, rate limits.

export class HttpError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

export async function readJson(request, limit = 512 * 1024) {
  const text = await request.text();
  if (text.length > limit) throw new HttpError(413, 'too_large', 'That is too much to send at once.');
  if (!text) return {};
  try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : {}; } catch { throw new HttpError(400, 'bad_json', 'That request could not be read.'); }
}

export const nowIso = (msFromNow = 0) => new Date(Date.now() + msFromNow).toISOString();
export const today = () => new Date().toISOString().slice(0, 10);
export const newId = () => crypto.randomUUID();

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(text) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(String(text)))); }

export async function keyedHash(secret, ...parts) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(parts.map(String).join('\u0000'))));
}

export function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function sixDigitCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, '0');
}

export function authSecret(env) {
  if (!env.AUTH_SECRET || String(env.AUTH_SECRET).length < 32) throw new HttpError(503, 'not_set_up', 'Sign-in is not set up yet (AUTH_SECRET is missing).');
  return env.AUTH_SECRET;
}

export const clientIp = (request) => request.headers.get('cf-connecting-ip') || '0.0.0.0';

/** Counts a request and says whether it's still under its hourly (and optional daily) limit. */
export async function underLimit(env, kind, keyHash, perHour, perDay) {
  const hourAgo = nowIso(-3600e3), dayAgo = nowIso(-86400e3);
  const row = await env.DB.prepare(
    `select sum(created_at > ?3) as hour, count(*) as day from rate_hits where kind = ?1 and key_hash = ?2 and created_at > ?4`,
  ).bind(kind, keyHash, hourAgo, dayAgo).first();
  if ((row?.hour ?? 0) >= perHour || (perDay && (row?.day ?? 0) >= perDay)) return false;
  await env.DB.prepare('insert into rate_hits (kind, key_hash) values (?1, ?2)').bind(kind, keyHash).run();
  return true;
}

export const EMAIL_RE = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
export const cleanEmail = (e) => String(e ?? '').trim().toLowerCase();
export const cleanText = (s, max = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const parseJson = (s, fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
export const bool = (v) => (v ? 1 : 0);
