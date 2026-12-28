// Getting ready to shoot (module 'ready'): the crew, rehearsals, places, things, paperwork and food, as one sheet two people can work on
// at once. It keeps only the answers. The scenes, the schedule, the studio's list, the cast and crew list, casting and Chain of Title are
// read where they are, and only when that part is on. It holds people's phone numbers, so it's for the ones who can edit the film.
// Nothing here is sent to anyone.
import { json, readJson, HttpError, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn } from '../access.js';
import { rowOf, save, viewOf } from '../together.js';
import { readList } from './studiolist.js';
import { taggedScenes } from './budgets.js';
import * as R from '../../../web/src/lib/ready.js';

const READY = { table: 'readies', rules: R, part: 'ready', clean: R.cleanReady, said: 'ready_changed' };
async function ctxFor(env, actor, id) { const ctx = await needProject(env, actor, id, 'editor'); await needModule(env, 'ready', ctx.project.id); return ctx; }

async function getReady({ env, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id); const id = project.id; const q = (sql) => env.DB.prepare(sql).bind(id); const nothing = { results: [] };
  const [script, schedule, listOn, castOn, castingOn, cotOn, story, plan] = await Promise.all(['script', 'schedule', 'studio_list', 'cast', 'casting', 'cot', 'story_dept', 'story_plan'].map((m) => moduleOn(env, m, id)));
  const [r, scenes, shoot, got, people, casting, cot, told] = await Promise.all([rowOf(env, 'readies', id), script ? taggedScenes(env, id) : [], script && schedule ? q('select days from shoot_plans where project_id = ?1').first() : null, listOn ? readList(env, project.studio_id) : null,
    castOn ? q('select id, kind, name, email, role, status, is_minor from people where project_id = ?1 order by created_at').all() : nothing, castingOn ? q('select roles, tries from castings where project_id = ?1').first() : null,
    cotOn ? q("select id, category, title, party, status, expires_on from cot_items where project_id = ?1 and category in ('location', 'music', 'appearance') order by created_at").all() : nothing,
    story && plan ? q('select t.logline from story_plans t join story_items i on i.id = t.item_id where i.project_id = ?1 and i.archived_at is null order by i.created_at limit 1').first() : null]);
  const d = parseJson(project.dates, {}); const tries = parseJson(casting?.tries, []); const row = (p) => ({ id: p.id, name: p.name, role: p.role, status: p.status, minor: p.is_minor === 1 });
  return json({ ready: viewOf(R, r), scenes, days: parseJson(shoot?.days, []), listOn, castOn, cotOn, film: { title: project.title, type: project.type, logline: told?.logline ?? '', dates: { start: d.shootStart || '', end: d.shootEnd || '' } },
    list: got ? [...got.people.map((p) => ({ id: p.id, kind: 'person', name: p.name, email: p.email, phone: p.phone, roles: p.roles, available: p.available })), ...got.places.map((p) => ({ id: p.id, kind: 'place', name: p.name, source: p.source, from: p.from, address: p.address, contact: p.contact, phone: p.phone })), ...got.gear.map((g) => ({ id: g.id, kind: 'gear', name: g.name, type: g.type, source: g.source, from: g.from, count: g.count, owner: g.owner, ownerName: g.ownerName }))] : [],
    cast: people.results.filter((p) => p.kind === 'actor').map(row), crewList: people.results.filter((p) => p.kind === 'crew').map((p) => ({ ...row(p), email: p.email })),
    chosen: parseJson(casting?.roles, []).flatMap((x) => { const t = x.who && tries.find((y) => y.id === x.who); return t ? [{ id: t.id, name: t.name, role: x.name, status: '', minor: Boolean(t.minor) }] : []; }), cot: cot.results, canEdit: true });
}
async function saveReady({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id); const b = await readJson(request, 1024 * 1024); try { R.cleanReady(b); } catch (e) { throw new HttpError(400, 'bad_answer', e.message); } return save(env, READY, ctx, actor, b);
}

export const readyRoutes = [{ method: 'GET', path: '/api/projects/:id/ready', handler: getReady }, { method: 'PUT', path: '/api/projects/:id/ready', handler: saveReady }];
