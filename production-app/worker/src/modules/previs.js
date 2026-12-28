// Floor plans, storyboards and previs (modules 'floor_plans', 'storyboards' and 'previs'), beside the shot list. A floor plan says where
// everyone and every camera is; the storyboard puts the shots in the order they're cut and draws each one from the plan; previs plays
// them. The shots stay in the Shot List and the scenes in Script & Breakdown, and none of it is copied. No AI and no paid service here.
import { json, readJson, HttpError, nowIso, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn, ROLE_RANK } from '../access.js';
import { setupsOf } from './production.js';
import { scenesOf } from './schedule.js';
import * as F from '../../../web/src/lib/floorPlan.js';
import * as B from '../../../web/src/lib/previs.js';
import { isJpeg, LIMITS as PIC } from '../../../web/src/lib/visionBook.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action); const edits = ({ role, asAdmin }) => asAdmin || ROLE_RANK[role] >= ROLE_RANK.editor;
async function ctxFor(env, actor, id, modules, need = 'viewer') { const ctx = await needProject(env, actor, id, need); for (const m of modules) await needModule(env, m, ctx.project.id); return ctx; }
const FLOORS = ['script', 'shots', 'floor_plans']; const BOARDS = ['shots', 'storyboards'];
const row = (env, table, id) => env.DB.prepare(`select t.*, u.name as by_name from ${table} t left join users u on u.id = t.updated_by where t.project_id = ?1`).bind(id).first();
const view = (rules, r) => ({ ...Object.fromEntries(rules.FIELDS.map((k) => [k, Array.isArray(rules.EMPTY[k]) ? parseJson(r?.[k], []) : r?.[k] ?? rules.EMPTY[k]])), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedByName: r?.by_name ?? '' });

/** Saves only the parts that were sent. Someone else's newer version comes back with a 409, and the app puts the two together. */
async function save(env, { table, rules, part, clean, said }, ctx, actor, b) {
  const { project } = ctx; const f = clean(b); const keys = Object.keys(f); if (!keys.length) return json({ ok: true, [part]: view(rules, await row(env, table, project.id)) });
  const was = await row(env, table, project.id); const from = Number.isInteger(b.baseVersion) ? b.baseVersion : was?.version ?? 0; const vals = keys.map((k) => (Array.isArray(f[k]) ? JSON.stringify(f[k]) : f[k]));
  const stmt = was
    ? env.DB.prepare(`update ${table} set ${keys.map((k, i) => `${k} = ?${i + 3}`).join(', ')}, version = version + 1, updated_by = ?${keys.length + 3}, updated_at = ?${keys.length + 4} where project_id = ?1 and version = ?2`).bind(project.id, from, ...vals, actor.id, nowIso())
    : env.DB.prepare(`insert or ignore into ${table} (project_id, ${keys.join(', ')}, updated_by) select ?1, ${keys.map((_, i) => `?${i + 3}`).join(', ')}, ?${keys.length + 3} where ?2 = 0`).bind(project.id, from, ...vals, actor.id);
  if (!(await stmt.run()).meta?.changes) return json({ error: 'Someone else changed this while you were working on it.', code: 'conflict', [part]: view(rules, await row(env, table, project.id)) }, 409);
  await note(env, ctx, actor, said); return json({ ok: true, [part]: view(rules, await row(env, table, project.id)) });
}
/** It's saved on every move, so an hour of work is one line in the log. */
const note = (env, { project, asAdmin }, actor, action) => env.DB.prepare(`insert into activity_log (actor_id, studio_id, project_id, action, detail) select ?1, ?2, ?3, ?4, '{}' where not exists (select 1 from activity_log where actor_id = ?1 and project_id = ?3 and action = ?4 and at > ?5)`)
  .bind(actor.id, project.studio_id, project.id, act(asAdmin, action), nowIso(-3600e3)).run();
const FLOOR = { table: 'floor_plans', rules: F, part: 'plan', clean: F.cleanFloor, said: 'floor_plans_changed' }; const BOARD = { table: 'storyboards', rules: B, part: 'boards', clean: B.cleanBoards, said: 'storyboard_changed' };

async function getFloors({ env, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, FLOORS); const id = ctx.project.id; const [r, scenes, setups, boardsOn] = await Promise.all([row(env, 'floor_plans', id), scenesOf(env, id), setupsOf(env, id), moduleOn(env, 'storyboards', id)]);
  // Who moves in which shot goes by the order they're cut in, and that's the storyboard's.
  return json({ plan: view(F, r), scenes, setups, boardsOn, boards: boardsOn ? view(B, await row(env, 'storyboards', id)) : null, canEdit: edits(ctx) });
}
const saveFloors = async ({ env, request, actor, params }) => save(env, FLOOR, await ctxFor(env, actor, params.id, FLOORS, 'editor'), actor, await readJson(request, 1024 * 1024));

async function getBoards({ env, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, BOARDS); const id = ctx.project.id; const on = async (...m) => (await Promise.all(m.map((x) => moduleOn(env, x, id)))).every(Boolean); const [script, floors, previsOn] = await Promise.all([on('script'), on('script', 'floor_plans'), on('previs')]);
  const [r, scenes, setups, plan, drawn] = await Promise.all([row(env, 'storyboards', id), script ? scenesOf(env, id) : [], setupsOf(env, id), floors ? row(env, 'floor_plans', id) : null,
    env.DB.prepare("select f.shot_id, f.lines, f.large <> '' as picture, f.updated_at from shot_frames f join shots s on s.id = f.shot_id join setups x on x.id = s.setup_id where x.project_id = ?1").bind(id).all().then((x) => x.results)]);
  return json({ boards: view(B, r), scenes, setups, floorsOn: floors, floors: floors ? view(F, plan) : null, previsOn, drawn: Object.fromEntries(drawn.map((d) => [d.shot_id, { lines: parseJson(d.lines, []), picture: d.picture === 1, at: d.updated_at }])), canEdit: edits(ctx) });
}
async function saveBoards({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, BOARDS, 'editor'); const b = await readJson(request, 1024 * 1024); if ('way' in b) await needModule(env, 'previs', ctx.project.id);
  return save(env, BOARD, ctx, actor, b);
}

const show = (b64) => `data:image/jpeg;base64,${b64}`;
async function getPictures({ env, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id, BOARDS); const rows = (await env.DB.prepare("select f.shot_id, f.small from shot_frames f join shots s on s.id = f.shot_id join setups x on x.id = s.setup_id where x.project_id = ?1 and f.small <> ''").bind(project.id).all()).results;
  return json({ pictures: Object.fromEntries(rows.map((r) => [r.shot_id, show(r.small)])) });
}
async function shotCtx(env, actor, shotId, need) {
  const s = await env.DB.prepare('select s.id, x.project_id from shots s join setups x on x.id = s.setup_id where s.id = ?1').bind(shotId).first(); if (!s) throw new HttpError(404, 'not_found', 'That shot isn\'t in the shot list any more.');
  return { shot: s, ...(await ctxFor(env, actor, s.project_id, BOARDS, need)) };
}
async function getPicture({ env, actor, params }) {
  const { shot } = await shotCtx(env, actor, params.id, 'viewer'); const r = await env.DB.prepare('select large from shot_frames where shot_id = ?1').bind(shot.id).first(); if (!r?.large) throw new HttpError(404, 'not_found', 'There\'s no picture on this frame any more.');
  return json({ picture: show(r.large) });
}
/** Puts lines, a picture, or both on a shot's frame. An empty picture takes it off. */
async function saveFrame({ env, request, actor, params }) {
  const ctx = await shotCtx(env, actor, params.id, 'editor'); const b = await readJson(request, PIC.small + PIC.large + 200000); const set = {};
  if ('lines' in b) { try { set.lines = JSON.stringify(B.cleanLines(b.lines)); } catch (e) { throw new HttpError(400, 'too_much', e.message); } }
  if ('large' in b) { if (b.large && (!isJpeg(b.small, PIC.small) || !isJpeg(b.large, PIC.large))) return json({ error: 'That picture couldn\'t be read. Try saving it as a JPEG or PNG first.' }, 400); set.small = b.large ? b.small : ''; set.large = b.large || ''; }
  const keys = Object.keys(set); if (!keys.length) return json({ ok: true });
  await env.DB.prepare(`insert into shot_frames (shot_id, ${keys.join(', ')}, updated_by, updated_at) values (?1, ${keys.map((_, i) => `?${i + 4}`).join(', ')}, ?2, ?3) on conflict (shot_id) do update set ${keys.map((k, i) => `${k} = ?${i + 4}`).join(', ')}, updated_by = ?2, updated_at = ?3`).bind(ctx.shot.id, actor.id, nowIso(), ...keys.map((k) => set[k])).run();
  await note(env, ctx, actor, 'storyboard_changed'); return json({ ok: true });
}

export const previsRoutes = [
  { method: 'GET', path: '/api/projects/:id/floors', handler: getFloors },
  { method: 'PUT', path: '/api/projects/:id/floors', handler: saveFloors },
  { method: 'GET', path: '/api/projects/:id/boards', handler: getBoards },
  { method: 'PUT', path: '/api/projects/:id/boards', handler: saveBoards },
  { method: 'GET', path: '/api/projects/:id/boards/pictures', handler: getPictures },
  { method: 'GET', path: '/api/shots/:id/frame', handler: getPicture },
  { method: 'PUT', path: '/api/shots/:id/frame', handler: saveFrame },
];
