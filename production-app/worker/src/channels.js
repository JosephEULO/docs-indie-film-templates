// Talking to YouTube and Vimeo for a person who connected their own account. The app's own sign-up with each is set by the Super Admin in
// Cloudflare as secrets, never in the code. A film goes up in pieces, each one straight from the store to them without being held here, and
// both services say how much has arrived, so a broken connection carries on where it stopped.
import { SERVICES } from '../../web/src/lib/sendOut.js';

const KEYS = { youtube: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'], vimeo: ['VIMEO_CLIENT_ID', 'VIMEO_CLIENT_SECRET'] };
export const setUp = (env, id) => Boolean(KEYS[id]?.every((k) => env[k])); const own = (env, id) => ({ id: env[KEYS[id][0]], secret: env[KEYS[id][1]] });
export const returnUrl = (env, id) => `${String(env.APP_URL || '').replace(/\/$/, '')}/api/channels/return/${id}`;
/** What went wrong, as one of a few words the app knows how to explain: access, room, busy, gone or refused. */
export class Trouble extends Error { constructor(word, say = '') { super(say || word); this.word = word; } }
const wordFor = (status, text) => (status === 401 ? 'access' : /quota|uploadLimitExceeded|limit/i.test(text) || status === 429 ? 'room' : status === 403 ? 'access' : status === 404 || status === 410 ? 'gone' : status >= 500 ? 'busy' : 'refused');
async function ask(url, init = {}, okay = []) {
  let r; try { r = await fetch(url, { redirect: 'manual', ...init, ...(init.body && typeof init.body !== 'string' && { duplex: 'half' }) }); } catch { throw new Trouble('busy'); }
  if (r.ok || okay.includes(r.status)) return r; throw new Trouble(wordFor(r.status, (await r.text().catch(() => '')).slice(0, 4000)));
}
const form = (o) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });

export function signInUrl(env, id, state) {
  const back = returnUrl(env, id); const k = own(env, id);
  return id === 'youtube'
    ? `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: k.id, redirect_uri: back, response_type: 'code', scope: 'https://www.googleapis.com/auth/youtube.upload', access_type: 'offline', prompt: 'consent', state })}`
    : `https://api.vimeo.com/oauth/authorize?${new URLSearchParams({ client_id: k.id, redirect_uri: back, response_type: 'code', scope: 'public private upload edit', state })}`;
}
/** Swaps the code from the sign-in page for what opens the account later: { secret, name }. */
export async function swap(env, id, code) {
  const k = own(env, id); const back = returnUrl(env, id);
  if (id === 'youtube') { const r = await (await ask('https://oauth2.googleapis.com/token', form({ code, client_id: k.id, client_secret: k.secret, redirect_uri: back, grant_type: 'authorization_code' }))).json(); if (!r.refresh_token || !String(r.scope ?? '').includes('youtube.upload')) throw new Trouble('access'); return { secret: r.refresh_token, name: '' }; }
  const r = await (await ask('https://api.vimeo.com/oauth/access_token', { method: 'POST', headers: { Authorization: `basic ${btoa(`${k.id}:${k.secret}`)}`, 'Content-Type': 'application/json', Accept: 'application/vnd.vimeo.*+json;version=3.4' }, body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri: back }) })).json();
  if (!r.access_token || !String(r.scope ?? '').split(' ').includes('upload')) throw new Trouble('access'); return { secret: r.access_token, name: String(r.user?.name ?? '').slice(0, 120) };
}
/** Google gives an hour at a time; Vimeo's opens it as it is. */
async function pass(env, id, secret) {
  if (id === 'vimeo') return secret; const k = own(env, id); let r; try { r = await (await ask('https://oauth2.googleapis.com/token', form({ refresh_token: secret, client_id: k.id, client_secret: k.secret, grant_type: 'refresh_token' }))).json(); } catch (e) { throw e.word === 'busy' ? e : new Trouble('access'); }
  if (!r.access_token) throw new Trouble('access'); return r.access_token;
}
/** Takes the app's access away again on their side, as far as they allow. */
export async function letGo(id, secret) { try { if (id === 'youtube') await fetch('https://oauth2.googleapis.com/revoke', form({ token: secret })); else await fetch('https://api.vimeo.com/tokens', { method: 'DELETE', headers: { Authorization: `bearer ${secret}` } }); } catch { /* it's still gone from here */ } }

const VIEW = { private: 'nobody', link: 'unlisted', all: 'anybody' };
/** Opens a place for the film on their side: { to, link }. Nobody but the owner sees it unless the person said otherwise. */
export async function open(env, id, secret, { title, about, seen, at, kids, ai, size, type }) {
  const token = await pass(env, id, secret);
  if (id === 'youtube') {
    const r = await ask('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(size), 'X-Upload-Content-Type': type },
      body: JSON.stringify({ snippet: { title, description: about, categoryId: '1' }, status: { privacyStatus: { link: 'unlisted', all: 'public' }[seen] ?? 'private', selfDeclaredMadeForKids: kids === 'yes', containsSyntheticMedia: ai === 'yes', ...(seen === 'day' && { publishAt: at }) } }),
    });
    const to = r.headers.get('location'); if (!to || new URL(to).protocol !== 'https:' || !/(^|\.)googleapis\.com$/.test(new URL(to).hostname)) throw new Trouble('refused'); return { to, link: '' };
  }
  const r = await (await ask('https://api.vimeo.com/me/videos', { method: 'POST', headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/vnd.vimeo.*+json;version=3.4' }, body: JSON.stringify({ upload: { approach: 'tus', size: String(size) }, name: title, description: about, privacy: { view: VIEW[seen] ?? 'nobody' } }) })).json();
  const to = String(r.upload?.upload_link ?? ''); if (r.upload?.approach !== 'tus' || !/^https:\/\/([\w-]+\.)*vimeo\.com\//.test(to)) throw new Trouble('refused'); return { to, link: /^https:\/\/vimeo\.com\//.test(r.link ?? '') ? r.link : '' };
}
const upTo = (r) => { const m = /bytes=0-(\d+)/.exec(r.headers.get('range') ?? ''); return m ? Number(m[1]) + 1 : 0; };
const arrived = async (r) => { const v = await r.json().catch(() => ({})); return { done: true, link: /^[\w-]{6,20}$/.test(v.id ?? '') ? `https://youtu.be/${v.id}` : '', name: String(v.snippet?.channelTitle ?? '').slice(0, 120) }; };
/** How much has arrived, asked of them rather than remembered. */
export async function where(id, to, size) {
  if (id === 'youtube') { const r = await ask(to, { method: 'PUT', headers: { 'Content-Range': `bytes */${size}` } }, [308]); return r.status === 308 ? { sent: upTo(r) } : { sent: size, ...(await arrived(r)) }; }
  const r = await ask(to, { method: 'HEAD', headers: { 'Tus-Resumable': '1.0.0', Accept: 'application/vnd.vimeo.*+json;version=3.4' } }); const sent = Number(r.headers.get('upload-offset')) || 0; return { sent, done: sent >= size };
}
/** Sends one piece. `body` is the piece as it comes out of the store. */
export async function piece(id, to, { body, from, length, size, type }) {
  if (id === 'youtube') { const r = await ask(to, { method: 'PUT', headers: { 'Content-Type': type, 'Content-Length': String(length), 'Content-Range': `bytes ${from}-${from + length - 1}/${size}` }, body }, [308]); return r.status === 308 ? { sent: upTo(r) } : { sent: size, ...(await arrived(r)) }; }
  const r = await ask(to, { method: 'PATCH', headers: { 'Tus-Resumable': '1.0.0', 'Upload-Offset': String(from), 'Content-Type': 'application/offset+octet-stream', 'Content-Length': String(length) }, body }); const sent = Number(r.headers.get('upload-offset')) || from; return { sent, done: sent >= size };
}
export const sayTrouble = (id, word) => { const n = SERVICES[id].name; return { access: `${n} stopped letting the app in. Connect it again, then carry on.`, room: `${n} isn't taking more from this account today. Try again tomorrow, or look at your account there.`, busy: `${n} isn't answering. It will try again by itself.`, gone: `${n} let go of the upload, so it has to start again.`, refused: `${n} wouldn't take it. Check the title and the file, then try again.`, file: 'The film isn\'t kept here any more.' }[word] ?? `${n} wouldn't take it.`; };
