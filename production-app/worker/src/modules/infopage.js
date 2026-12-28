// The information page (module 'info_page'): the people, places, vendors and gear a film needs to know about, in one place. Only places and
// vendors are kept here; people are read from Cast & Crew and gear from What You Got, each time. It holds phone numbers, so it's for the
// ones who can edit the film. A phone number of anyone under 18 isn't shown, and their guardian only to a producer.
import { json, readJson, HttpError, nowIso, parseJson, EMAIL_RE } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement, ROLE_RANK } from '../access.js';
import { rowOf, save, viewOf } from '../together.js';
import { cleanDetails, insert, readList } from './studiolist.js';
import { spotOf } from '../../../web/src/lib/ready.js';
import * as I from '../../../web/src/lib/infoPage.js';

const INFO = { table: 'film_infos', rules: I, part: 'info', clean: I.cleanInfo, said: 'info_changed' };
async function ctxFor(env, actor, id) { const ctx = await needProject(env, actor, id, 'editor'); await needModule(env, 'info_page', ctx.project.id); return ctx; }

async function getInfo({ env, actor, params }) {
  const { project, role, asAdmin } = await ctxFor(env, actor, params.id); const id = project.id; const run = asAdmin || ROLE_RANK[role] >= ROLE_RANK.producer;
  const [castOn, listOn, readyOn, callsOn, plusOn] = await Promise.all(['cast', 'studio_list', 'ready', 'calls', 'cs_plus'].map((m) => moduleOn(env, m, id)));
  const [row, people, list, ready] = await Promise.all([rowOf(env, 'film_infos', id), castOn ? env.DB.prepare('select id, kind, name, email, phone, role, department, status, is_minor, guardian_name, guardian_email, profile from people where project_id = ?1 order by kind, created_at').bind(id).all().then((r) => r.results) : [],
    listOn ? readList(env, project.studio_id) : null, readyOn ? env.DB.prepare('select spots from readies where project_id = ?1').bind(id).first().catch(() => null) : null]);
  const known = new Map((list?.people ?? []).filter((p) => p.email).map((p) => [p.email.toLowerCase(), p]));
  return json({ info: viewOf(I, row), castOn, listOn, readyOn, sheets: callsOn && plusOn, canInvite: castOn,
    people: people.map((p) => { const young = p.is_minor === 1; const card = young ? null : known.get(p.email.toLowerCase()); return { id: p.id, kind: p.kind, name: p.name, role: p.role, department: p.department, email: p.email, phone: young ? '' : p.phone || card?.phone || '', imdb: parseJson(p.profile, {}).imdb || card?.imdb || '', status: p.status, minor: young, ...(young && run && { guardian: { name: p.guardian_name, email: p.guardian_email } }) }; }),
    locked: parseJson(ready?.spots, []).filter((s) => s.state === 'locked').map((s) => spotOf(s, { list: (list?.places ?? []).map((p) => ({ ...p, kind: 'place' })) })).map((s) => ({ name: s.name, address: s.address, contact: s.contact, phone: s.phone })),
    studio: { places: (list?.places ?? []).map((p) => ({ name: p.name, address: p.address, contact: p.contact, phone: p.phone, parking: p.parking })), people: (list?.people ?? []).length, gear: (list?.gear ?? []).map((g) => ({ id: g.id, name: g.name, type: g.type, count: g.count, source: g.source, from: g.from, ownerName: g.ownerName })) } });
}
async function saveInfo({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id); const b = await readJson(request, 1024 * 1024); try { I.cleanInfo(b); } catch (e) { throw new HttpError(400, 'bad_answer', e.message); } return save(env, INFO, ctx, actor, b);
}
/** A pasted list of people goes on the studio's own list, once each. Someone already there only gets the boxes they were missing. */
async function bringPeople({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id); await needModule(env, 'studio_list', project.id); const b = await readJson(request, 512 * 1024); const { people, skipped } = I.readPeople(String(b.text ?? '')); if (!people.length) throw new HttpError(400, 'empty', skipped[0]?.why ?? 'There\'s nobody in that list yet.');
  const had = (await env.DB.prepare("select id, name, email, details from studio_list where studio_id = ?1 and kind = 'person'").bind(project.studio_id).all()).results; const mates = new Set((await env.DB.prepare('select u.email from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1').bind(project.studio_id).all()).results.map((u) => u.email.toLowerCase())); const n = (await env.DB.prepare('select count(*) as n from studio_list where studio_id = ?1').bind(project.studio_id).first()).n;
  const stmts = []; let added = 0; let filled = 0; let same = 0;
  for (const p of people) {
    if (p.email && mates.has(p.email)) { skipped.push({ line: p.name, why: 'They\'re on the team, so their own profile is already here.' }); continue; } if (p.email && !EMAIL_RE.test(p.email)) { skipped.push({ line: p.name, why: 'The email doesn\'t look right.' }); continue; }
    const old = had.find((x) => (p.email ? x.email === p.email || (!x.email && x.name.toLowerCase() === p.name.toLowerCase()) : x.name.toLowerCase() === p.name.toLowerCase())); const was = old ? parseJson(old.details, {}) : {};
    if (!old) { if (n + added >= 3000) { skipped.push({ line: p.name, why: 'The studio\'s list is full.' }); continue; } const { stmt } = insert(env, { studioId: project.studio_id, kind: 'person', name: p.name, email: p.email, details: cleanDetails('person', { roles: p.roles, phone: p.phone, imdb: p.imdb }), actorId: actor.id }); stmts.push(stmt); added += 1; continue; }
    const next = { roles: was.roles?.length ? was.roles : p.roles, phone: was.phone || p.phone, imdb: was.imdb || p.imdb }; const email = old.email || p.email; if (email === old.email && next.phone === (was.phone || '') && next.imdb === (was.imdb || '') && next.roles.length === (was.roles?.length ?? 0)) { same += 1; continue; }
    stmts.push(env.DB.prepare('update studio_list set email = ?2, details = ?3, version = version + 1, updated_by = ?4, updated_at = ?5 where id = ?1').bind(old.id, email, JSON.stringify(cleanDetails('person', next, was)), actor.id, nowIso())); filled += 1;
  }
  if (stmts.length) { stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_list_brought_in' : 'list_brought_in', detail: { added, filled } })); for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90)); }
  return json({ ok: true, added, filled, same, skipped });
}

export const infoPageRoutes = [
  { method: 'GET', path: '/api/projects/:id/info', handler: getInfo },
  { method: 'PUT', path: '/api/projects/:id/info', handler: saveInfo },
  { method: 'POST', path: '/api/projects/:id/info/people', handler: bringPeople },
];
