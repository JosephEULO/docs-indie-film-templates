// The same API the web app uses. On the web the app is served by that server, so addresses are relative; a phone needs the full one.
import { Platform } from 'react-native';
import { readKept, writeKept } from './keep';
import { writeToken } from './store';

export const SITE = process.env.EXPO_PUBLIC_SITE_URL || 'https://studio.theindiefilmcollective.org';
export const PREVIEW = process.env.EXPO_PUBLIC_PREVIEW === '1';
const BASE = Platform.OS === 'web' ? '' : SITE;
let token = null; let onSignedOut = () => {}; let onTerms = () => {};
export const useTokenFor = (t, signedOut) => { token = t; if (signedOut) onSignedOut = signedOut; };
/** Called when something wasn't saved because the terms haven't been accepted. */
export const askForTerms = (fn) => { onTerms = fn; };

export class ApiError extends Error {
  constructor(status, data) { super(data?.error || data?.message || 'Something went wrong. Please try again.'); this.status = status; this.data = data; }
}
async function send(url, method, body, auth, asFile) {
  let res;
  try {
    res = await fetch(url, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(auth && token ? { Authorization: `Bearer ${token}` } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch { throw new ApiError(0, { error: 'Can\'t reach the app right now. Check your connection and try again.' }); }
  if (asFile === 'bytes' && res.ok) return new Uint8Array(await res.arrayBuffer());
  if (asFile && res.ok) return { name: /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1], text: await res.text() };
  let data = await res.json().catch(() => null); let { status, ok } = res;
  // An answer that took its time carries its own status inside, and one cut off halfway isn't an answer.
  if (data?.slow) { status = data.slow; ok = status < 400; data = data.data; } else if (!data && ok && auth) { status = 0; ok = false; data = { error: 'The connection dropped before the answer came. Try again.' }; }
  data ??= {};
  if (!ok) { if (auth && status === 401 && token) { token = null; await writeToken(null); onSignedOut(); } if (data?.code === 'terms_needed') onTerms(); throw new ApiError(status, data); }
  return data;
}
/** What a day on set needs with no signal: who you are, the film, its slate, and your own call sheet. The last answer to each is kept on
 *  the device and read back, with when it's from in `keptAt`, only when the server can't be reached at all. */
const KEEP = [/^\/api\/me$/, /^\/api\/me\/(home|calls\/[^/]+)$/, /^\/api\/studios$/, /^\/api\/projects\/[^/]+(\/slate)?$/, /^\/api\/c\/[^/]+$/];
export async function get(p) {
  if (!KEEP.some((re) => re.test(p))) return send(BASE + p, 'GET', undefined, true);
  try { const data = await send(BASE + p, 'GET', undefined, true); writeKept(p, { at: new Date().toISOString(), data }); return data; } catch (e) {
    if (e.status === 0) { const was = await readKept(p); if (was?.data) return { ...was.data, keptAt: was.at }; }
    else if ([401, 403, 404].includes(e.status)) writeKept(p, null);   // it isn't theirs to read any more
    throw e;
  }
}
/** A file the server makes, like a spreadsheet: its name and what's in it. */
export const getFile = (p) => send(BASE + p, 'GET', undefined, true, true);
/** A file that comes with the app, like an approved agreement, byte for byte. */
export const getBytes = (p) => send(BASE + p, 'GET', undefined, false, 'bytes');
/** A file of theirs, byte for byte, like a registered script or its proof. */
export const getOwnBytes = (p) => send(BASE + p, 'GET', undefined, true, 'bytes');
export const post = (p, b = {}) => send(BASE + p, 'POST', b, true);
export const put = (p, b) => send(BASE + p, 'PUT', b, true);
/** One piece of a big file, as it is. `sent` hears how much of it has gone. XMLHttpRequest is used because fetch can't say. */
export function putBytes(p, piece, { sent = () => {}, stop } = {}) {
  if (PREVIEW) return fetch(BASE + p, { method: 'PUT', body: piece }).then(() => sent(piece.size));
  return new Promise((done, fail) => {
    const r = new XMLHttpRequest(); r.open('PUT', BASE + p); if (token) r.setRequestHeader('Authorization', `Bearer ${token}`); r.setRequestHeader('Content-Type', 'application/octet-stream'); const lost = () => fail(new ApiError(0, { error: 'The connection dropped.' }));
    r.upload.onprogress = (e) => sent(e.loaded); r.onload = () => { let data = {}; try { data = JSON.parse(r.responseText); } catch { /* not an answer from the app */ } if (r.status >= 200 && r.status < 300) done(data); else fail(new ApiError(r.status, data)); };
    r.onerror = lost; r.ontimeout = lost; r.onabort = lost; r.timeout = 15 * 60e3; stop?.addEventListener('abort', () => r.abort()); r.send(piece);
  });
}
export const patch = (p, b) => send(BASE + p, 'PATCH', b, true);
export const del = (p) => send(BASE + p, 'DELETE', undefined, true);
/** The community site's own sign-in. The app's token never goes there; the community's token is handed to our server once. */
export const community = (base, path, body) => send(base.replace(/\/$/, '') + path, 'POST', body, false);
export const communityToken = (d) => d.token || d.accessToken || d.sessionToken || d.session?.token || null;
