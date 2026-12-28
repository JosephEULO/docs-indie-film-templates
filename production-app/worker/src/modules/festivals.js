// The festival run (module 'festivals', and it needs 'marketing'). The film's words, pictures and people are read from the marketing kit.
// When a festival says yes, a producer tells the cast and crew, and each of them gets the news on their own page with pictures, cuts and
// words to post. A picture with somebody in it who hasn't agreed is left out, checked each time it's opened.
import { json, readJson, HttpError, nowIso, parseJson, today } from '../lib.js';
import { moduleOn, needModule, logStatement } from '../access.js';
import { rowOf, save, viewOf } from '../together.js';
import { SIGNED_STATUSES } from '../delivery.js';
import { appLink, emailReady, queueMail } from '../mail.js';
import { allOf, ctxFor, pageUrl } from './marketing.js';
import { mine } from './people.js';
import { faceOk, heldBack } from '../../../web/src/lib/marketing.js';
import * as F from '../../../web/src/lib/festivals.js';

const KEPT = { table: 'film_festivals', rules: F, part: 'run', clean: F.cleanRun, said: 'festivals_changed' };
const tidy = (b) => { try { F.cleanRun(b); } catch (e) { throw new HttpError(400, 'bad_answer', e.message); } }; const SIGNED = SIGNED_STATUSES.map((s) => `'${s}'`).join(', '); const show = (b64) => `data:image/jpeg;base64,${b64}`;
const siteOf = async (env, id) => { const p = await env.DB.prepare('select slug, address, live_at from film_pages where project_id = ?1').bind(id).first(); return p?.live_at && (await moduleOn(env, 'film_page', id)) ? pageUrl(env, p) : ''; };
/** Who has been told about which festival, and how many of them have looked. */
async function toldOf(env, id) {
  const [news, all, seen] = await Promise.all([env.DB.prepare('select * from festival_news where project_id = ?1').bind(id).all().then((r) => r.results), env.DB.prepare(`select count(*) as n from people where project_id = ?1 and status in (${SIGNED})`).bind(id).first(), env.DB.prepare(`select s.festival_id, count(*) as n from festival_seen s join people p on p.id = s.person_id where p.project_id = ?1 and p.status in (${SIGNED}) group by s.festival_id`).bind(id).all().then((r) => r.results)]);
  return { people: all.n, told: Object.fromEntries(news.map((n) => [n.festival_id, { at: n.told_at, words: n.words, seen: seen.find((s) => s.festival_id === n.festival_id)?.n ?? 0 }])) };
}
async function getRun({ env, actor, params }) { const { project } = await ctxFor(env, actor, params.id, 'festivals'); const [row, told, site] = await Promise.all([rowOf(env, 'film_festivals', project.id), toldOf(env, project.id), siteOf(env, project.id)]); return json({ run: viewOf(F, row), ...told, site }); }
async function saveRun({ env, request, actor, params }) { const ctx = await ctxFor(env, actor, params.id, 'festivals'); const b = await readJson(request, 1024 * 1024); tidy(b); return save(env, KEPT, ctx, actor, b); }

/** A producer tells everyone who has signed that a festival said yes. Telling them again, with new screenings, makes it news again. */
async function tell({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id, 'festivals', 'producer'); const words = String((await readJson(request, 8192)).words ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, 1000); const f = viewOf(F, await rowOf(env, 'film_festivals', project.id)).list.find((x) => x.id === params.fest);
  if (!f) throw new HttpError(404, 'not_found', 'That festival isn\'t on the list any more.'); if (f.state !== 'in') return json({ error: 'Mark it as selected first.' }, 400); if (!f.name) return json({ error: 'Write the festival\'s name first.' }, 400);
  const people = (await env.DB.prepare(`select id, name, email, is_minor, guardian_email from people where project_id = ?1 and status in (${SIGNED})`).bind(project.id).all()).results; if (!people.length) return json({ error: 'Nobody has signed yet, so there\'s nobody to tell.' }, 400); const at = nowIso();
  await env.DB.batch([env.DB.prepare('insert into festival_news (project_id, festival_id, words, told_at, told_by) values (?1, ?2, ?3, ?4, ?5) on conflict (project_id, festival_id) do update set words = excluded.words, told_at = excluded.told_at, told_by = excluded.told_by').bind(project.id, f.id, words, at, actor.id), env.DB.prepare('delete from festival_seen where festival_id = ?1 and person_id in (select id from people where project_id = ?2)').bind(f.id, project.id), logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_festival_told' : 'festival_told', detail: { festival: f.name } })]);
  // While email is off nothing is queued, so nobody gets months-old news the day it's switched on.
  const mail = await emailReady(env); const quiet = F.hushed(f, today()); if (mail) for (const p of people) await queueMail(env, { to: p.is_minor ? p.guardian_email || p.email : p.email, kind: 'festival_news', dedupeKey: `festival:${f.id}:${p.id}:${at}`, subject: quiet ? `Good news about ${project.title}` : `${project.title} got into ${f.name}`, body: `${words || F.newsFor(f, project)}${quiet ? `\n\nPlease keep it to yourselves until ${F.dayWords(f.quiet)}. The festival announces it first.` : ''}\n\nSee when it plays, and get pictures and words to share: ${appLink(env, `/work/${p.id}`)}` });
  return json({ ...(await toldOf(env, project.id)), mailed: mail });
}

/** One person's own view. Only news they've been told, and only while the festival's answer is still yes. */
async function mineAt(env, actor, personId) {
  const { person, project } = await mine(env, actor, personId); await needModule(env, 'marketing', project.id); await needModule(env, 'festivals', project.id); if (!SIGNED_STATUSES.includes(person.status)) return { person, project, news: [], pics: [] };
  const [row, news, seen, all] = await Promise.all([rowOf(env, 'film_festivals', project.id), env.DB.prepare('select * from festival_news where project_id = ?1').bind(project.id).all().then((r) => new Map(r.results.map((n) => [n.festival_id, n]))), env.DB.prepare('select festival_id from festival_seen where person_id = ?1').bind(person.id).all().then((r) => new Set(r.results.map((s) => s.festival_id))), allOf(env, project)]); const now = viewOf(F, row); const day = today();
  const list = now.list.filter((f) => f.state === 'in' && news.has(f.id)); const open = list.some((f) => !F.hushed(f, day)); const me = all.people.find((p) => p.id === person.id);
  const pics = open ? [...all.kit.pics.filter((p) => (p.kind === 'poster' || !p.off) && !heldBack(p, all.people)).map((p) => ({ id: p.id, kind: p.kind, caption: p.caption, w: p.w, h: p.h, colors: p.colors })), ...(me && faceOk(me) ? [{ id: me.id, kind: 'face', caption: 'Your photo', w: me.face.w, h: me.face.h, colors: me.face.colors }] : [])] : [];
  return { person, project, me, now, pics, colors: all.kit.pics.find((p) => p.kind === 'poster')?.colors ?? [], home: all.kit.country, open, news: list.map((f) => ({ id: f.id, name: f.name, city: f.city, region: f.region, country: f.country, link: f.link, starts: f.starts, ends: f.ends, quiet: F.hushed(f, day) ? f.quiet : '', shows: f.shows, awards: f.awards, premiere: F.premiereAt(now.list, f, all.kit.country), words: news.get(f.id).words || F.newsFor(f, project), at: news.get(f.id).told_at, seen: seen.has(f.id) })).sort((a, b) => b.at.localeCompare(a.at)) };
}
async function getMine({ env, actor, params }) {
  const { person, project, news, pics, me, now, colors, open } = await mineAt(env, actor, params.id); if (!news.length) return json({ news: [] });
  const small = new Map((await env.DB.prepare("select id, small from film_pictures where project_id = ?1 union all select person_id, small from film_faces where person_id = ?2 and small <> ''").bind(project.id, person.id).all()).results.map((r) => [r.id, r.small]));
  return json({ title: project.title, news, me: { credit: me?.credit ?? person.name, role: person.role, kind: person.kind }, colors, site: await siteOf(env, project.id), cuts: open ? F.cutsFor(now, person.id).map(({ id, name, link, shape }) => ({ id, name, link, shape })) : [], pictures: pics.filter((p) => small.has(p.id)).map((p) => ({ ...p, small: show(small.get(p.id)) })) });
}
async function myPicture({ env, actor, params }) {
  const { project, pics } = await mineAt(env, actor, params.id); const p = pics.find((x) => x.id === params.pic); const r = p && (await env.DB.prepare('select large from film_pictures where project_id = ?1 and id = ?2 union all select large from film_faces where project_id = ?1 and person_id = ?2 limit 1').bind(project.id, p.id).first()); if (!r?.large) throw new HttpError(404, 'not_found', 'That picture can\'t be used right now.'); return json({ picture: show(r.large) });
}
async function markSeen({ env, actor, params }) { const { person, news } = await mineAt(env, actor, params.id); const left = news.filter((n) => !n.seen); if (left.length) await env.DB.batch(left.map((n) => env.DB.prepare('insert or ignore into festival_seen (person_id, festival_id, seen_at) values (?1, ?2, ?3)').bind(person.id, n.id, nowIso()))); return json({ ok: true }); }
/** News this person hasn't opened yet, for their dashboard. `personIds` are theirs, on projects where this part is on. */
export async function unseenNews(env, personIds) {
  if (!personIds.length) return []; const q = `select p.id as person_id, n.festival_id, json_extract(j.value, '$.name') as name from people p join festival_news n on n.project_id = p.project_id join film_festivals f on f.project_id = p.project_id, json_each(f.list) j
    where p.id in (select value from json_each(?1)) and p.status in (${SIGNED}) and json_extract(j.value, '$.id') = n.festival_id and json_extract(j.value, '$.state') = 'in' and not exists (select 1 from festival_seen s where s.person_id = p.id and s.festival_id = n.festival_id) order by n.told_at desc`;
  return (await env.DB.prepare(q).bind(JSON.stringify(personIds)).all()).results;
}
/** The festival list of each of these projects, for the dates board and the dashboard. */
export async function runsOf(env, projectIds) { if (!projectIds.length) return new Map(); return new Map((await env.DB.prepare('select project_id, list from film_festivals where project_id in (select value from json_each(?1))').bind(JSON.stringify(projectIds)).all()).results.map((r) => [r.project_id, parseJson(r.list, [])])); }

export const festivalRoutes = [
  { method: 'GET', path: '/api/projects/:id/festivals', handler: getRun }, { method: 'PUT', path: '/api/projects/:id/festivals', handler: saveRun }, { method: 'POST', path: '/api/projects/:id/festivals/:fest/tell', handler: tell },
  { method: 'GET', path: '/api/me/work/:id/festivals', handler: getMine }, { method: 'POST', path: '/api/me/work/:id/festivals/seen', handler: markSeen }, { method: 'GET', path: '/api/me/work/:id/festivals/pictures/:pic', handler: myPicture },
];
