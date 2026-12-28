// The archive copy of a finished film (module 'archive'). A producer keeps one and can bring it up to date. It outlives the project and the
// studio: when deleting an account erases a studio, a finished film without a copy gets one first (keepBeforeErasing). Only a Super Admin
// takes one off. The film isn't copied: the archive holds on to the same file in the store, and the store keeps it while anyone needs it.
import { json, readJson, HttpError, authSecret, cleanText, keyedHash, newId, nowIso, parseJson, sha256Hex } from '../lib.js';
import { logStatement, moduleOn, needModule, needProject, needStudio, requireUser, ROLE_RANK, studioRole } from '../access.js';
import { allOf } from './marketing.js';
import { letGo, streamFilm } from './sendout.js';
import * as A from '../../../web/src/lib/archive.js';
import { creditsOf, heldBack, posterOf, said } from '../../../web/src/lib/marketing.js';
import { fromBreakdownScenes } from '../../../web/src/lib/screenplay.js';

const all = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).all().then((r) => r.results); const one = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).first(); const jpeg = (b) => (b ? `data:image/jpeg;base64,${b}` : '');
const COPIES = 'select a.*, coalesce(nullif(u.name, \'\'), u.email) as by_name, exists (select 1 from projects p where p.id = a.project_id and p.archived_at is null) as live from film_archive a left join users u on u.id = a.kept_by';
const view = (r) => ({ id: r.id, projectId: r.project_id, studio: { id: r.studio_id, name: r.studio_name }, title: r.title, year: r.year, type: r.type, minutes: r.minutes, logline: r.logline, credits: parseJson(r.credits, []), script: parseJson(r.script, null), film: parseJson(r.film, null), poster: jpeg(r.poster), how: r.how, by: r.how === 'producer' ? r.by_name ?? '' : '', keptAt: r.kept_at, live: r.live === 1 });

/** What a copy of this project would hold today. `pick` names a script or a file when there's more than one. */
async function gather(env, project, pick = {}) {
  const id = project.id; const [{ kit, from, people }, scripts, films] = await Promise.all([allOf(env, project), all(env, 'select id, title, page_count, locked_at, updated_at from editor_docs where project_id = ?1 and archived_at is null order by (locked_at is not null) desc, updated_at desc', id), all(env, 'select id, name, size, facts, store_key, ready_at from film_files where project_id = ?1 and kind = \'film\' and state = \'here\' order by ready_at desc', id)]);
  const doc = scripts.find((s) => s.id === pick.script) ?? scripts[0]; const film = films.find((f) => f.id === pick.film) ?? films[0] ?? null; let script = null; let body = null;
  if (doc) { body = A.cleanScript(parseJson((await one(env, 'select content from editor_docs where id = ?1', doc.id)).content, {})); script = { title: doc.title, pages: doc.page_count }; }
  else { const scenes = await all(env, 'select * from scenes where project_id = ?1 order by position', id); if (scenes.some((s) => s.body)) { body = A.cleanScript(fromBreakdownScenes(scenes)); body.titlePage.title = project.title; script = { title: project.title, pages: 0 }; } }
  const first = posterOf(kit); const held = first ? heldBack(first, people) : ''; const pic = first && !held ? await one(env, 'select small, large from film_pictures where project_id = ?1 and id = ?2', id, first.id) : null;
  const credits = creditsOf(kit, people); const dates = parseJson(project.dates, {}); const get = (k) => said(kit, from, k);
  const src = { film: film?.id ?? '', script: doc?.id ?? (script ? 'breakdown' : ''), scriptAt: doc?.updated_at ?? '', poster: pic ? first.id : '', credits: credits.length ? (await sha256Hex(JSON.stringify(credits))).slice(0, 16) : '' };
  return { project, script, body, film, films, scripts, pic, held, credits, src, year: String(kit.year || (dates.release ?? '').slice(0, 4) || (dates.shootEnd ?? dates.shootStart ?? '').slice(0, 4)), minutes: String(get('minutes') || ''), logline: String(get('logline') || '').slice(0, 600) };
}
const wouldHold = (g) => ({ film: g.film ? { id: g.film.id, name: g.film.name, size: g.film.size } : null, films: g.films.map((f) => ({ id: f.id, name: f.name })), script: g.script && { id: g.src.script, ...g.script, front: Object.values(g.body.titlePage).filter(Boolean) }, scripts: g.scripts.map((s) => ({ id: s.id, title: s.title, locked: Boolean(s.locked_at) })), poster: jpeg(g.pic?.small), posterHeld: g.held, credits: g.credits });

/** Writes the copy down, in place of the one before it. */
async function keep(env, g, { actor = null, asAdmin = false, how = 'producer' }) {
  const { project } = g; const was = await one(env, 'select id, film_key from film_archive where project_id = ?1', project.id); const id = was?.id ?? newId(); const studio = await one(env, 'select name from studios where id = ?1', project.studio_id); const film = g.film ? { name: g.film.name, size: g.film.size, facts: parseJson(g.film.facts, {}) } : null;
  await env.DB.batch([
    env.DB.prepare(`insert into film_archive (id, project_id, studio_id, studio_name, title, year, type, minutes, logline, credits, script, film, film_key, poster, made_from, how, kept_by, kept_at) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
      on conflict (project_id) do update set studio_id = excluded.studio_id, studio_name = excluded.studio_name, title = excluded.title, year = excluded.year, type = excluded.type, minutes = excluded.minutes, logline = excluded.logline, credits = excluded.credits, script = excluded.script, film = excluded.film, film_key = excluded.film_key, poster = excluded.poster, made_from = excluded.made_from, how = excluded.how, kept_by = excluded.kept_by, kept_at = excluded.kept_at`)
      .bind(id, project.id, project.studio_id, studio?.name ?? '', project.title, g.year, project.type, g.minutes, g.logline, JSON.stringify(g.credits), g.script ? JSON.stringify(g.script) : '', film ? JSON.stringify(film) : '', g.film?.store_key ?? '', g.pic?.small ?? '', JSON.stringify(g.src), how, actor?.id ?? null, nowIso()),
    env.DB.prepare('delete from film_archive_papers where copy_id = (select id from film_archive where project_id = ?1)').bind(project.id),
    ...[['script', g.body && JSON.stringify(g.body)], ['poster', g.pic?.large]].filter(([, b]) => b).map(([what, b]) => env.DB.prepare('insert into film_archive_papers (copy_id, what, body) select id, ?2, ?3 from film_archive where project_id = ?1').bind(project.id, what, b)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: `${asAdmin ? 'admin_' : ''}archive_kept`, detail: { title: project.title } }),
  ]);
  if (was?.film_key && was.film_key !== g.film?.store_key) await letGo(env, was.film_key);   // an older cut nobody else uses
}

async function getMine({ env, actor, params }) {
  const { project, role, asAdmin } = await needProject(env, actor, params.id, 'editor'); await needModule(env, 'archive', project.id); const row = await one(env, `${COPIES} where a.project_id = ?1`, project.id); const was = parseJson(row?.made_from, {});
  // The next copy is made from the same script as the last one, and from the newest film.
  const g = await gather(env, project, { script: was.script, film: row?.kept_at > (await one(env, 'select max(ready_at) as at from film_files where project_id = ?1', project.id)).at ? was.film : '' });
  return json({ copy: row ? view(row) : null, newer: row ? A.newer(was, g.src) : [], next: wouldHold(g), sends: await moduleOn(env, 'send_out', project.id), canKeep: asAdmin || ROLE_RANK[role] >= ROLE_RANK.producer });
}
async function keepMine(q) {
  const { env, request, actor, params } = q; const { project, asAdmin } = await needProject(env, actor, params.id, 'producer'); await needModule(env, 'archive', project.id); const b = await readJson(request, 4096); const g = await gather(env, project, { script: String(b.script ?? ''), film: String(b.film ?? '') });
  if (!g.film && !g.body) throw new HttpError(409, 'nothing_yet', 'There\'s no finished film and no script here yet, so there\'s nothing to keep.'); await keep(env, g, { actor, asAdmin }); return getMine(q);
}

// --- opening a copy -------------------------------------------------------------------------------------------------------------------------
async function needCopy(env, actor, id) { requireUser(actor); await needModule(env, 'archive'); const r = await one(env, `${COPIES} where a.id = ?1`, id); if (!r || !(actor.role === 'super_admin' || await studioRole(env, actor, r.studio_id))) throw new HttpError(404, 'not_found', 'That copy isn\'t here.'); return r; }
async function getCopy({ env, actor, params }) { const r = await needCopy(env, actor, params.copy); const papers = Object.fromEntries((await all(env, 'select what, body from film_archive_papers where copy_id = ?1', r.id)).map((p) => [p.what, p.body])); return json({ copy: view(r), script: parseJson(papers.script, null), poster: jpeg(papers.poster) }); }
const HOURS = 6; const mark = (env, id, until) => keyedHash(authSecret(env), 'archive-watch', id, until);
async function watchCopy({ env, actor, params }) { const r = await needCopy(env, actor, params.copy); if (!r.film_key || !env.FILMS) throw new HttpError(409, 'no_film', 'The film itself isn\'t in this copy.'); const until = Date.now() + HOURS * 3600e3; return json({ url: `/api/archive-film/${r.id}.${until}.${await mark(env, r.id, until)}`, hours: HOURS }); }
async function playCopy({ env, request, params }) {
  const [id, until, sign] = String(params.token).split('.'); const r = sign && Number(until) > Date.now() && sign === await mark(env, id, until) && (await moduleOn(env, 'archive')) ? await one(env, 'select film, film_key from film_archive where id = ?1 and film_key <> \'\'', id) : null;
  const film = r && parseJson(r.film, null); if (!film) throw new HttpError(404, 'gone', 'That address has run out. Open the film from the app again.'); return streamFilm(env, request, { key: r.film_key, name: film.name, size: film.size });
}
/** One studio's shelf. */
async function studioShelf({ env, actor, params }) { const { studio } = await needStudio(env, actor, params.id); await needModule(env, 'archive'); return json({ studio: { id: studio.id, name: studio.name }, copies: (await all(env, `${COPIES} where a.studio_id = ?1 order by a.kept_at desc`, studio.id)).map(view) }); }
const needAdmin = async (env, actor) => { requireUser(actor); if (actor.role !== 'super_admin') throw new HttpError(403, 'not_allowed', 'Only Super Admins can do that.'); await needModule(env, 'archive'); };
/** Every film anyone has kept, with the studios that are gone. */
async function wholeShelf({ env, actor }) { await needAdmin(env, actor); return json({ copies: (await all(env, `${COPIES} order by a.kept_at desc limit 2000`)).map(view) }); }
async function dropCopy({ env, request, actor, params }) {
  await needAdmin(env, actor); const why = cleanText((await readJson(request, 4096)).why, 300); if (!why) throw new HttpError(400, 'say_why', 'Say why it\'s coming off, so it\'s in the log.'); const r = await one(env, 'delete from film_archive where id = ?1 returning *', params.copy); if (!r) throw new HttpError(404, 'not_found', 'That copy isn\'t here.');
  await env.DB.batch([env.DB.prepare('delete from film_archive_papers where copy_id = ?1').bind(r.id), logStatement(env, { actor, studioId: r.studio_id, action: 'archive_removed', detail: { title: r.title, reason: why } })]); if (r.film_key) await letGo(env, r.film_key); return json({ ok: true });
}

// --- for the rest of the app ----------------------------------------------------------------------------------------------------------------
/** Projects with a finished film in the app and no copy yet. */
export async function unkept(env, projectIds) { return projectIds.length ? (await all(env, `select distinct f.project_id as id from film_files f where f.kind = 'film' and f.state = 'here' and f.project_id in (select value from json_each(?1)) and not exists (select 1 from film_archive a where a.project_id = f.project_id)`, JSON.stringify(projectIds))).map((r) => r.id) : []; }
export const KEPT_COPY = { what: 'An archive copy of each finished film you uploaded: the film, the script, the poster and the credits, with the names in them.', why: 'The collective keeps the films it helped make. The copy has no phone numbers, addresses, pay or guardians\' details. An unfinished project isn\'t kept.' };
/** Before a studio is erased: its finished films get their copy. A film that can't be kept never holds up somebody's deletion. */
export async function keepBeforeErasing(env, studioIds) {
  if (!studioIds.length || !(await moduleOn(env, 'archive'))) return;
  try { const ids = await unkept(env, (await all(env, 'select id from projects where studio_id in (select value from json_each(?1))', JSON.stringify(studioIds))).map((p) => p.id)); for (const id of ids) { try { await keep(env, await gather(env, await one(env, 'select * from projects where id = ?1', id)), { how: 'deletion' }); } catch (e) { console.log(JSON.stringify({ where: 'archive_keep', project: id, error: String(e?.message || e).slice(0, 200) })); } } } catch (e) { console.log(JSON.stringify({ where: 'archive_keep', error: String(e?.message || e).slice(0, 200) })); }
}

export const archiveRoutes = [
  { method: 'GET', path: '/api/projects/:id/archive', handler: getMine }, { method: 'POST', path: '/api/projects/:id/archive', handler: keepMine },
  { method: 'GET', path: '/api/archive/:copy', handler: getCopy }, { method: 'POST', path: '/api/archive/:copy/watch', handler: watchCopy }, { method: 'GET', path: '/api/archive-film/:token', handler: playCopy },
  { method: 'GET', path: '/api/studios/:id/archive', handler: studioShelf }, { method: 'GET', path: '/api/admin/archive', handler: wholeShelf }, { method: 'DELETE', path: '/api/admin/archive/:copy', handler: dropCopy },
];
