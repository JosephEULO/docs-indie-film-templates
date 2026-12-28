// Uploading the finished film and sending it out (module 'send_out'). The film goes into the store piece by piece, so a closed laptop
// carries on where it stopped. Then a producer sends it to their own YouTube or Vimeo, and the server moves it there a piece at a time.
// The store (the FILMS binding) and the app's sign-up with each service are set up outside the code. Until they are, the app says so and
// everything else still works: checking a file, getting the words ready, and keeping track.
import { json, readJson, HttpError, authSecret, keyedHash, newId, nowIso, parseJson, seal, sha256Hex, sixDigitCode, today, underLimit, unseal } from '../lib.js';
import { logStatement, moduleOn, needModule, needProject, requireUser, ROLE_RANK } from '../access.js';
import { rowOf, save, viewOf } from '../together.js';
import * as C from '../channels.js';
import { allOf, pageUrl } from './marketing.js';
import * as F from '../../../web/src/lib/festivals.js';
import { linkOf } from '../../../web/src/lib/casting.js';
import * as S from '../../../web/src/lib/sendOut.js';

const SENDS = { table: 'film_sends', rules: S, part: 'out', clean: S.cleanSends, said: 'send_changed' }; const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action); const PRODUCER = ({ role, asAdmin }) => asAdmin || ROLE_RANK[role] >= ROLE_RANK.producer;
const ctxFor = async (env, actor, id, need = 'editor') => { const ctx = await needProject(env, actor, id, need); await needModule(env, 'send_out', ctx.project.id); return ctx; }; const said = (fn) => { try { return fn(); } catch (e) { throw new HttpError(400, 'bad_answer', e.message); } };
const most = (env) => (Number(env.FILM_MAX_GB) > 0 ? Number(env.FILM_MAX_GB) : S.LIMITS.gb) * 1e9; const store = (env) => { if (!env.FILMS) throw new HttpError(409, 'no_store', 'The app has nowhere to keep films yet. You can still check a file and say where it is.'); return env.FILMS; };
const secret = (what, row) => [`film-${what}`, row];

const fileView = (r) => ({ id: r.id, kind: r.kind, name: r.name, size: r.size, facts: parseJson(r.facts, {}), print: r.print, state: r.state, place: r.place, link: r.link, by: r.by_name ?? '', addedAt: r.added_at, readyAt: r.ready_at, parts: r.state === 'loading' ? r.parts ?? 0 : 0 });
const FILES = 'select f.*, coalesce(nullif(u.name, \'\'), u.email) as by_name, (select count(*) from film_parts p where p.file_id = f.id) as parts from film_files f left join users u on u.id = f.added_by';
const filesOf = async (env, id) => (await env.DB.prepare(`${FILES} where f.project_id = ?1 order by f.added_at desc`).bind(id).all()).results.map(fileView);
const jobView = (r, actor) => { const a = parseJson(r.ask, {}); return { id: r.id, service: r.service, fileId: r.file_id, state: r.state, sent: r.sent, size: r.size, link: r.link, trouble: r.trouble ? C.sayTrouble(r.service, r.trouble) : '', seen: a.seen, on: a.on ?? '', title: a.title, mine: r.user_id === actor.id, by: r.by_name ?? '', startedAt: r.started_at, movedAt: r.moved_at }; };
const JOBS = 'select j.*, coalesce(nullif(u.name, \'\'), u.email) as by_name from film_jobs j left join users u on u.id = j.user_id'; const jobsOf = async (env, id, actor) => (await env.DB.prepare(`${JOBS} where j.project_id = ?1 order by j.started_at desc limit 60`).bind(id).all()).results.map((r) => jobView(r, actor));
const channelsOf = async (env, actor) => (await env.DB.prepare('select service, name, state, trouble, added_at from film_channels where user_id = ?1 and state = \'on\'').bind(actor.id).all()).results.map((r) => ({ service: r.service, name: r.name, trouble: r.trouble !== '', addedAt: r.added_at }));

async function getOut({ env, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id); const { project } = ctx; const id = project.id; const [kitOn, distOn, pageOn, footOn, festOn] = await Promise.all(['marketing', 'distribution', 'film_page', 'footage', 'festivals'].map((m) => moduleOn(env, m, id)));
  const one = (sql) => env.DB.prepare(sql).bind(id).first(); const [row, files, jobs, channels, all, dist, foot, page, run] = await Promise.all([rowOf(env, 'film_sends', id), filesOf(env, id), jobsOf(env, id, actor), channelsOf(env, actor), kitOn ? allOf(env, project) : null, distOn ? one('select places, fps from film_delivery where project_id = ?1') : null, footOn ? one('select fps from footage_setups where project_id = ?1') : null, kitOn && pageOn ? one('select slug, address, live_at from film_pages where project_id = ?1') : null, kitOn && festOn ? rowOf(env, 'film_festivals', id) : null]);
  const view = run ? viewOf(F, run) : null;
  return json({
    out: viewOf(S, row), files, jobs, channels, store: Boolean(env.FILMS), most: most(env), ready: Object.fromEntries(Object.keys(S.SERVICES).map((k) => [k, C.setUp(env, k)])), picked: parseJson(dist?.places, []), fps: String(dist?.fps || foot?.fps || ''),
    film: { title: project.title }, kit: all?.kit ?? null, from: all?.from ?? null, people: (all?.people ?? []).map((p) => ({ id: p.id, name: p.name, credit: p.credit, role: p.role, kind: p.kind, minor: p.minor, signed: p.signed, face: p.face ? { guardianOk: p.face.guardianOk } : null })), site: page?.live_at ? pageUrl(env, page) : '', ahead: S.aheadOf(view, today()), festivals: view ? { all: view.list.length, sent: view.list.filter((f) => f.state).length } : null,
  });
}
async function saveOut({ env, request, actor, params }) { const ctx = await ctxFor(env, actor, params.id); const b = await readJson(request, 1024 * 1024); said(() => S.cleanSends(b)); return save(env, SENDS, ctx, actor, b); }

// --- the files ----------------------------------------------------------------------------------------------------------------------------
async function fileFor(env, actor, params, need) { const ctx = await ctxFor(env, actor, params.id, need); const file = await env.DB.prepare(`${FILES} where f.id = ?1 and f.project_id = ?2`).bind(params.file, ctx.project.id).first(); if (!file) throw new HttpError(404, 'not_found', 'That file isn\'t on the list any more.'); return { ...ctx, file }; }
const oneFile = async (env, id) => json({ file: fileView(await env.DB.prepare(`${FILES} where f.id = ?1`).bind(id).first()) });
async function addFile({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id); const b = await readJson(request, 64 * 1024); const f = said(() => S.cleanFile(b)); const here = b.upload === true; const id = newId(); let key = ''; let up = '';
  if ((await env.DB.prepare('select count(*) as n from film_files where project_id = ?1').bind(project.id).first()).n >= S.LIMITS.files) throw new HttpError(409, 'full', `There's room for ${S.LIMITS.files} files. Take one off first.`);
  if (here) {
    if (f.size > most(env)) throw new HttpError(413, 'too_big', `The app keeps files up to ${most(env) / 1e9} GB. Upload the small copy, and keep the master on your drive.`);
    key = `${project.id}/${id}`; up = (await store(env).createMultipartUpload(key, { httpMetadata: { contentType: S.typeOf(f.name) } })).uploadId;
  }
  await env.DB.batch([
    env.DB.prepare('insert into film_files (id, project_id, kind, name, size, facts, print, state, place, link, store_key, upload_id, added_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)').bind(id, project.id, f.kind, f.name, f.size, JSON.stringify(f.facts), f.print, here ? 'loading' : 'drive', f.place, f.link, key, up, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'film_file_added'), detail: { name: f.name } }),
  ]);
  return oneFile(env, id);
}
/** One piece, straight from the request into the store. */
async function putPart({ env, request, actor, params }) {
  const { file } = await fileFor(env, actor, params); const n = Number(params.n); if (file.state !== 'loading') throw new HttpError(409, 'not_loading', 'That file is already here.'); if (!Number.isInteger(n) || n < 1 || n > S.partsOf(file.size)) throw new HttpError(400, 'bad_part', 'That piece isn\'t part of the file.');
  if (Number(request.headers.get('content-length')) !== S.partSize(file.size, n) || !request.body) throw new HttpError(400, 'bad_part', 'That piece didn\'t arrive whole. It will be sent again.');
  let part; try { part = await store(env).resumeMultipartUpload(file.store_key, file.upload_id).uploadPart(n, request.body); } catch (e) { if (e instanceof HttpError) throw e; console.log(JSON.stringify({ where: 'film_part', error: String(e?.message || e).slice(0, 200) })); throw new HttpError(502, 'store', 'That piece didn\'t get through. It will be sent again.'); }
  await env.DB.prepare('insert into film_parts (file_id, n, etag) values (?1, ?2, ?3) on conflict (file_id, n) do update set etag = excluded.etag').bind(file.id, n, part.etag).run(); return json({ ok: true, n });
}
async function getParts({ env, actor, params }) { const { file } = await fileFor(env, actor, params); return json({ have: (await env.DB.prepare('select n from film_parts where file_id = ?1 order by n').bind(file.id).all()).results.map((r) => r.n) }); }
async function endFile({ env, actor, params }) {
  const { project, file, asAdmin } = await fileFor(env, actor, params); if (file.state === 'here') return oneFile(env, file.id); if (file.state !== 'loading') throw new HttpError(409, 'not_loading', 'That file was never being uploaded.');
  const parts = (await env.DB.prepare('select n, etag from film_parts where file_id = ?1 order by n').bind(file.id).all()).results; if (parts.length !== S.partsOf(file.size)) throw new HttpError(409, 'not_whole', 'Some of the film hasn\'t arrived yet.');
  let made; try { made = await store(env).resumeMultipartUpload(file.store_key, file.upload_id).complete(parts.map((p) => ({ partNumber: p.n, etag: p.etag }))); } catch (e) { made = await env.FILMS?.head(file.store_key); if (!made) throw new HttpError(502, 'store', 'The film arrived but couldn\'t be put together. Try once more.'); }
  if (made.size !== undefined && made.size !== file.size) throw new HttpError(409, 'not_whole', 'The film came out a different size. Upload it again.');
  await env.DB.batch([env.DB.prepare('update film_files set state = \'here\', upload_id = \'\', ready_at = ?2 where id = ?1').bind(file.id, nowIso()), env.DB.prepare('delete from film_parts where file_id = ?1').bind(file.id), logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'film_uploaded'), detail: { name: file.name } })]); return oneFile(env, file.id);
}
async function editFile({ env, request, actor, params }) {
  const { file } = await fileFor(env, actor, params); const b = await readJson(request, 8192); const f = said(() => S.cleanFile({ ...fileView(file), ...('kind' in b && { kind: b.kind }), ...('place' in b && { place: b.place }), ...('link' in b && { link: b.link }) })); if (b.link && !linkOf(b.link)) throw new HttpError(400, 'bad_link', 'That link doesn\'t look right. Copy the whole address.');
  await env.DB.prepare('update film_files set kind = ?2, place = ?3, link = ?4 where id = ?1').bind(file.id, f.kind, f.place, f.link).run(); return oneFile(env, file.id);
}
/** Takes a file out of the store, or gives up an upload that never finished. */
export async function clearStore(env, file) { if (!env.FILMS || !file.store_key) return; if (file.state !== 'loading') { await letGo(env, file.store_key); return; } try { if (file.upload_id) await env.FILMS.resumeMultipartUpload(file.store_key, file.upload_id).abort(); else await env.FILMS.delete(file.store_key); } catch (e) { console.log(JSON.stringify({ where: 'film_clear', error: String(e?.message || e).slice(0, 200) })); } }
/** Takes a finished film out of the store once neither a project nor an archive copy needs it. If that can't be read, the film stays. */
export async function letGo(env, key) {
  if (!env.FILMS || !key) return; try {
    const kept = await env.DB.prepare('select 1 from sqlite_master where type = \'table\' and name = \'film_archive\'').first() && await env.DB.prepare('select 1 from film_archive where film_key = ?1').bind(key).first();   // migration 0035 may not be there yet
    if (!kept && !(await env.DB.prepare('select 1 from film_files where store_key = ?1').bind(key).first())) await env.FILMS.delete(key);
  } catch (e) { console.log(JSON.stringify({ where: 'film_clear', error: String(e?.message || e).slice(0, 200) })); }
}
async function dropFile({ env, actor, params }) {
  const ctx = await fileFor(env, actor, params); const { project, file, asAdmin } = ctx; if (file.state === 'here' && !PRODUCER(ctx)) throw new HttpError(403, 'not_allowed', 'A producer takes an uploaded film off.');
  if (await env.DB.prepare('select 1 from film_jobs where file_id = ?1 and state = \'going\'').bind(file.id).first()) throw new HttpError(409, 'in_use', 'This film is on its way somewhere. Stop that first, or wait until it\'s there.');
  await env.DB.batch([env.DB.prepare('update film_files set store_key = \'\' where id = ?1').bind(file.id), env.DB.prepare('delete from film_files where id = ?1').bind(file.id), logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'film_file_removed'), detail: { name: file.name } })]); await clearStore(env, file); return json({ ok: true });
}

const WATCH_HOURS = 6; const mark = (env, id, until) => keyedHash(authSecret(env), 'film-watch', id, until);
/** An address that plays the film for a few hours, because a player can't sign in. Anyone who has it can watch until then. */
async function watchFile({ env, actor, params }) { const { file } = await fileFor(env, actor, params); if (file.state !== 'here') throw new HttpError(409, 'not_here', 'That file isn\'t kept in the app.'); const until = Date.now() + WATCH_HOURS * 3600e3; return json({ url: `/api/film-file/${file.id}.${until}.${await mark(env, file.id, until)}`, hours: WATCH_HOURS }); }
async function playFile({ env, request, params }) {
  const [id, until, sign] = String(params.token).split('.'); const gone = () => new HttpError(404, 'gone', 'That address has run out. Open the film from the app again.'); if (!sign || !(Number(until) > Date.now()) || sign !== await mark(env, id, until)) throw gone();
  const file = await env.DB.prepare('select * from film_files where id = ?1 and state = \'here\'').bind(id).first(); if (!file || !env.FILMS || !(await moduleOn(env, 'send_out', file.project_id))) throw gone();
  return streamFilm(env, request, { key: file.store_key, name: file.name, size: file.size });
}
/** The film, or the piece of it a player asks for. */
export async function streamFilm(env, request, file) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? ''); let from = 0; let to = file.size - 1; if (m && (m[1] || m[2])) { if (m[1]) { from = Number(m[1]); if (m[2]) to = Math.min(to, Number(m[2])); } else from = Math.max(0, file.size - Number(m[2])); }
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.size}` } });
  const got = await env.FILMS?.get(file.key, { range: { offset: from, length: to - from + 1 } }); if (!got) throw new HttpError(404, 'gone', 'That film isn\'t in the store any more.'); const type = S.typeOf(file.name); const plays = type.startsWith('video/');
  return new Response(got.body, { status: m ? 206 : 200, headers: { 'Content-Type': plays ? type : 'application/octet-stream', 'Content-Length': String(to - from + 1), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store', 'Content-Disposition': `${plays ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`, ...(m && { 'Content-Range': `bytes ${from}-${to}/${file.size}` }) } });
}

// --- their own YouTube and Vimeo ------------------------------------------------------------------------------------------------------------
const serviceOf = (id) => { const v = S.SERVICES[id]; if (!v) throw new HttpError(404, 'not_found', 'Pick YouTube or Vimeo.'); return v; }; const FOR = 15 * 60e3;
/** Where to sign in. What comes back is tied to this person and this quarter of an hour. */
async function startChannel({ env, actor, params }) {
  requireUser(actor); await needModule(env, 'send_out'); const v = serviceOf(params.service); if (!C.setUp(env, v.id)) throw new HttpError(409, 'not_set_up', `Sending to ${v.name} isn't set up in this app yet.`); if (!(await underLimit(env, 'film_channel', await sha256Hex(actor.id), 10, 30))) throw new HttpError(429, 'slow_down', 'You\'ve started this a lot of times. Wait an hour and try again.');
  const until = Date.now() + FOR; return json({ url: C.signInUrl(env, v.id, `${actor.id}.${until}.${await keyedHash(authSecret(env), 'film-channel', v.id, actor.id, until)}`) });
}
const PAGE = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': 'default-src \'none\'; style-src \'unsafe-inline\'' };
const page = (title, body) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#161719;color:#e8e6e1;font:17px/1.5 system-ui,sans-serif"><main style="max-width:30em;padding:24px"><h1 style="font-size:24px;margin:0 0 12px">${title}</h1>${body}</main>`, { headers: PAGE });
/** They come back here from Google or Vimeo. A number on this page has to be typed in the app before it counts, so nobody can be sent a
 *  link that quietly connects their account to somebody else. */
async function backFrom({ env, url, params }) {
  const v = serviceOf(params.service); const q = url.searchParams; const [user, until, sign] = String(q.get('state') ?? '').split('.'); const again = page('That didn\'t work', `<p>Go back to the app and press Connect ${v.name} again.</p>`);
  if (!sign || !(Number(until) > Date.now()) || sign !== await keyedHash(authSecret(env), 'film-channel', v.id, user, until) || !C.setUp(env, v.id)) return again; if (q.get('error') || !q.get('code')) return page('Nothing was connected', '<p>You can close this page.</p>');
  let got; try { got = await C.swap(env, v.id, String(q.get('code')).slice(0, 2000)); } catch { return again; } const code = sixDigitCode();
  await env.DB.prepare(`insert into film_channels (user_id, service, sealed, name, state, code_hash, expires_at) values (?1, ?2, ?3, ?4, 'waiting', ?5, ?6) on conflict (user_id, service) do update set sealed = excluded.sealed, name = excluded.name, state = 'waiting', code_hash = excluded.code_hash, expires_at = excluded.expires_at, trouble = ''`)
    .bind(user, v.id, await seal(env, ...secret('channel', `${user}/${v.id}`), got.secret), got.name, await keyedHash(authSecret(env), 'film-number', v.id, user, code), nowIso(FOR)).run();
  return page(`Almost connected`, `<p>Type this number in the app to finish connecting ${v.name}.</p><p style="font-size:44px;letter-spacing:.12em;margin:16px 0">${code}</p><p style="color:#a5a39d">Only type it in your own app. If somebody sent you here, close this page and nothing is connected.</p>`);
}
async function endChannel({ env, request, actor, params }) {
  requireUser(actor); await needModule(env, 'send_out'); const v = serviceOf(params.service); const code = String((await readJson(request, 1024)).code ?? '').replace(/\D/g, ''); if (!(await underLimit(env, 'film_number', await sha256Hex(`${actor.id}/${v.id}`), 8, 30))) throw new HttpError(429, 'slow_down', 'That\'s a lot of tries. Wait an hour and connect again.');
  const r = await env.DB.prepare('select * from film_channels where user_id = ?1 and service = ?2 and state = \'waiting\'').bind(actor.id, v.id).first(); if (!r || r.expires_at < nowIso()) throw new HttpError(409, 'run_out', `That took too long. Press Connect ${v.name} again.`);
  if (r.code_hash !== await keyedHash(authSecret(env), 'film-number', v.id, actor.id, code)) throw new HttpError(400, 'wrong_number', 'That isn\'t the number on the page. Check it and try again.');
  await env.DB.batch([env.DB.prepare('update film_channels set state = \'on\', code_hash = \'\', expires_at = \'\', added_at = ?3 where user_id = ?1 and service = ?2').bind(actor.id, v.id, nowIso()), logStatement(env, { actor, action: 'channel_connected', detail: { service: v.name } })]); return json({ channels: await channelsOf(env, actor) });
}
/** Works with the switch off too, so nobody is stuck with a connection they can't take back. */
async function dropChannel({ env, actor, params }) {
  requireUser(actor); const v = serviceOf(params.service); const r = await env.DB.prepare('delete from film_channels where user_id = ?1 and service = ?2 returning sealed').bind(actor.id, v.id).first();
  if (r) { await env.DB.batch([env.DB.prepare('update film_jobs set state = \'stopped\', sealed = \'\' where user_id = ?1 and service = ?2 and state = \'going\'').bind(actor.id, v.id), logStatement(env, { actor, action: 'channel_removed', detail: { service: v.name } })]); const key = await unseal(env, ...secret('channel', `${actor.id}/${v.id}`), r.sealed); if (key) await C.letGo(v.id, key); } return json({ channels: await channelsOf(env, actor) });
}
async function keyOf(env, userId, service) { const r = await env.DB.prepare('select sealed from film_channels where user_id = ?1 and service = ?2 and state = \'on\'').bind(userId, service).first(); const key = r && await unseal(env, ...secret('channel', `${userId}/${service}`), r.sealed); if (!key) throw new C.Trouble('access'); return key; }

// --- on its way -----------------------------------------------------------------------------------------------------------------------------
async function sendIt({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id, 'producer'); const v = serviceOf(params.service); const b = await readJson(request, 64 * 1024); const s = { id: v.id, ...said(() => S.cleanSends({ sends: [{ ...b, id: v.id }] })).sends[0] };
  const file = await env.DB.prepare('select * from film_files where id = ?1 and project_id = ?2').bind(String(b.file ?? ''), project.id).first(); const channel = (await channelsOf(env, actor)).find((c) => c.service === v.id); const why = S.holds({ id: v.id, s, file, channel, ready: C.setUp(env, v.id), isProducer: true }); if (why) throw new HttpError(409, 'not_ready', why); if (!s.title) throw new HttpError(400, 'no_title', 'Give it a title.');
  store(env); if (s.seen === 'day' && !(Date.parse(b.at) > Date.now())) throw new HttpError(400, 'bad_day', 'Pick a day that\'s still ahead.'); if (await env.DB.prepare('select 1 from film_jobs where project_id = ?1 and service = ?2 and state = \'going\'').bind(project.id, v.id).first()) throw new HttpError(409, 'going', `It's already on its way to ${v.name}.`);
  const plain = (t) => t.replace(/[<>]/g, ''); const ask = { title: plain(s.title), about: plain(s.about), seen: s.seen, kids: s.kids, ai: s.ai, ...(s.seen === 'day' && { on: s.on, at: new Date(b.at).toISOString() }) }; let to;
  try { to = await C.open(env, v.id, await keyOf(env, actor.id, v.id), { ...ask, size: file.size, type: S.typeOf(file.name) }); } catch (e) { if (!e.word) throw e; if (e.word === 'access') await marked(env, actor.id, v.id, 'access'); throw new HttpError(502, `channel_${e.word}`, C.sayTrouble(v.id, e.word)); }
  const id = newId(); await env.DB.batch([
    env.DB.prepare('insert into film_jobs (id, project_id, file_id, user_id, service, ask, size, sealed, link) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)').bind(id, project.id, file.id, actor.id, v.id, JSON.stringify(ask), file.size, await seal(env, ...secret('job', id), to.to), to.link),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'film_sent'), detail: { place: v.name, seen: s.seen } }),
  ]); return jobAnswer(env, id, actor);
}
const marked = (env, userId, service, trouble, name = '') => env.DB.prepare('update film_channels set trouble = ?3, name = case when ?4 = \'\' then name else ?4 end where user_id = ?1 and service = ?2').bind(userId, service, trouble, name).run(); const jobAnswer = async (env, id, actor) => json({ job: jobView(await env.DB.prepare(`${JOBS} where j.id = ?1`).bind(id).first(), actor) });
const HOLD = 3 * 60e3; const TRIES = 12;
/** Moves one film along by one piece. Two callers never move the same one at once, and what has arrived is asked of the service after a slip. */
async function move(env, id) {
  const j = await env.DB.prepare('update film_jobs set busy_until = ?2 where id = ?1 and state = \'going\' and busy_until < ?3 returning *').bind(id, nowIso(HOLD), nowIso()).first(); if (!j) return false;
  const end = (more) => { const k = Object.keys(more); return env.DB.prepare(`update film_jobs set busy_until = '', moved_at = ?2${k.map((x, i) => `, ${x} = ?${i + 3}`).join('')} where id = ?1 and state = 'going'`).bind(id, nowIso(), ...Object.values(more)).run(); };
  try {
    const to = await unseal(env, ...secret('job', id), j.sealed); const file = await env.DB.prepare('select store_key, name from film_files where id = ?1 and state = \'here\'').bind(j.file_id).first(); if (!to || !file || !env.FILMS) throw new C.Trouble('file');
    let from = j.sent; let r = j.tries > 0 ? await C.where(j.service, to, j.size) : null; if (r) from = r.sent;
    if (!r?.done) { const length = Math.min(S.PART, j.size - from); const got = await env.FILMS.get(file.store_key, { range: { offset: from, length } }); if (!got) throw new C.Trouble('file'); r = await C.piece(j.service, to, { body: got.body, from, length, size: j.size, type: S.typeOf(file.name) }); }
    if (!r.done && r.sent <= from) throw new C.Trouble('busy'); if (r.name) await marked(env, j.user_id, j.service, '', r.name);
    if (r.done) { await end({ state: 'done', sent: j.size, sealed: '', trouble: '', tries: 0, ...(r.link && { link: r.link }) }); await env.DB.prepare('insert into activity_log (actor_id, studio_id, project_id, action, detail) select null, studio_id, id, \'film_arrived\', ?2 from projects where id = ?1').bind(j.project_id, JSON.stringify({ place: S.SERVICES[j.service].name })).run(); } else await end({ sent: r.sent, trouble: '', tries: 0 });
    return !r.done;
  } catch (e) {
    const word = e.word ?? 'busy'; if (!e.word) console.log(JSON.stringify({ where: 'film_move', error: String(e?.message || e).slice(0, 200) })); if (word === 'access') await marked(env, j.user_id, j.service, 'access'); const over = word !== 'busy' || j.tries + 1 >= TRIES; await end({ trouble: word, tries: j.tries + 1, ...(over && { state: 'stuck' }) }); return false;
  }
}
async function jobFor(env, actor, params) { const { project, asAdmin } = await ctxFor(env, actor, params.id); const j = await env.DB.prepare('select * from film_jobs where id = ?1 and project_id = ?2').bind(params.job, project.id).first(); if (!j) throw new HttpError(404, 'not_found', 'That isn\'t on its way any more.'); return { j, project, asAdmin }; }
async function moveJob({ env, actor, params }) { const { j } = await jobFor(env, actor, params); await move(env, j.id); return jobAnswer(env, j.id, actor); }
/** After it got stuck: carries on where it was, on the same upload. */
async function againJob({ env, actor, params }) {
  const { j } = await jobFor(env, actor, params); if (j.user_id !== actor.id) throw new HttpError(403, 'not_yours', 'Only the person who sent it can carry on, because it goes to their account.'); if (j.state !== 'stuck' || !j.sealed) throw new HttpError(409, 'not_stuck', 'That one can\'t be carried on. Send it again.');
  await env.DB.prepare('update film_jobs set state = \'going\', trouble = \'\', tries = 1, busy_until = \'\' where id = ?1').bind(j.id).run(); await move(env, j.id); return jobAnswer(env, j.id, actor);
}
async function stopJob({ env, actor, params }) { const { j, project, asAdmin } = await jobFor(env, actor, params); if (!PRODUCER(await needProject(env, actor, project.id))) throw new HttpError(403, 'not_allowed', 'A producer stops it.'); const r = await env.DB.prepare('update film_jobs set state = \'stopped\', sealed = \'\' where id = ?1 and state in (\'going\', \'stuck\')').bind(j.id).run(); if (r.meta?.changes) await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'film_stopped'), detail: { place: S.SERVICES[j.service].name } }).run(); return jobAnswer(env, j.id, actor); }

/** Every ten minutes: carries on what nobody has open, and gives up uploads that were left for a week. */
export async function runFilms(env) {
  if (!(await moduleOn(env, 'send_out'))) return; const start = Date.now(); const { results } = await env.DB.prepare('select id from film_jobs where state = \'going\' and moved_at < ?1 order by moved_at limit 4').bind(nowIso(-90e3)).all();
  for (const { id } of results) for (let i = 0; i < 6 && Date.now() - start < 8 * 60e3; i += 1) if (!(await move(env, id))) break;
  const left = (await env.DB.prepare('select * from film_files where state = \'loading\' and added_at < ?1 limit 5').bind(nowIso(-7 * 86400e3)).all()).results; for (const f of left) { await clearStore(env, f); await env.DB.prepare('delete from film_files where id = ?1 and state = \'loading\'').bind(f.id).run(); }
}
/** Days a film is meant to go out, for the dates board and the dashboard. */
export async function sendDays(env, ids) {
  if (!ids.length) return new Map(); const q = (sql) => env.DB.prepare(sql).bind(JSON.stringify(ids)).all().then((r) => r.results); const [sends, jobs] = await Promise.all([q('select project_id, sends from film_sends where project_id in (select value from json_each(?1))'), q('select project_id, service, state, started_at from film_jobs where project_id in (select value from json_each(?1))')]);
  return new Map(sends.map((r) => [r.project_id, S.daysOf({ sends: parseJson(r.sends, []) }, jobs.filter((j) => j.project_id === r.project_id).map((j) => ({ ...j, startedAt: j.started_at })))]));
}

const at = '/api/projects/:id/send';
export const sendOutRoutes = [
  { method: 'GET', path: at, handler: getOut }, { method: 'PUT', path: at, handler: saveOut },
  { method: 'POST', path: `${at}/files`, handler: addFile }, { method: 'PATCH', path: `${at}/files/:file`, handler: editFile }, { method: 'DELETE', path: `${at}/files/:file`, handler: dropFile },
  { method: 'GET', path: `${at}/files/:file/parts`, handler: getParts }, { method: 'PUT', path: `${at}/files/:file/parts/:n`, handler: putPart }, { method: 'POST', path: `${at}/files/:file/done`, handler: endFile }, { method: 'POST', path: `${at}/files/:file/watch`, handler: watchFile }, { method: 'GET', path: '/api/film-file/:token', handler: playFile },
  { method: 'POST', path: `${at}/to/:service`, handler: sendIt }, { method: 'POST', path: `${at}/jobs/:job/move`, handler: moveJob }, { method: 'POST', path: `${at}/jobs/:job/again`, handler: againJob }, { method: 'POST', path: `${at}/jobs/:job/stop`, handler: stopJob },
  { method: 'POST', path: '/api/me/channels/:service/start', handler: startChannel }, { method: 'POST', path: '/api/me/channels/:service/finish', handler: endChannel }, { method: 'DELETE', path: '/api/me/channels/:service', handler: dropChannel }, { method: 'GET', path: '/api/channels/return/:service', handler: backFrom },
];
