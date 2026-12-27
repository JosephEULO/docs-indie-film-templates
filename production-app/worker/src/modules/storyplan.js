// Logline, premise and beats (module 'story_plan'): where an idea takes shape. One plan per idea or imported script, and it goes
// with it when the idea becomes a project. Nothing is required, and all of it can change at any time. It needs the Story Department.
// The story board (module 'story_board') is the same plan seen another way: the same beats, plus the stories, the characters and the
// links between beats. Its parts are only written while its own switch is on.
import { json, readJson, HttpError, newId, nowIso, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement, ROLE_RANK } from '../access.js';
import { itemCtx, canEdit } from './story.js';
import { BOARD, cleanPlan, tooLong, EMPTY, FIELDS, LISTS, NAMES } from '../../../web/src/lib/storyPlan.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);

const view = (r, project) => ({
  ...Object.fromEntries(FIELDS.map((k) => [k, LISTS.includes(k) ? parseJson(r?.[k], []) : r?.[k] ?? EMPTY[k]])),
  ...(project ? { type: project.type === 'Other' ? '' : project.type } : {}),   // a project keeps its own type; it isn't copied here
  version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedByName: r?.updated_by_name ?? '',
});
const read = (env, itemId) => env.DB.prepare('select p.*, u.name as updated_by_name from story_plans p left join users u on u.id = p.updated_by where p.item_id = ?1').bind(itemId).first();
const projectOf = (env, item) => (item.project_id ? env.DB.prepare('select id, title, type from projects where id = ?1 and archived_at is null').bind(item.project_id).first() : null);

async function needPlan(env, projectId = null) { await needModule(env, 'story_dept', projectId); await needModule(env, 'story_plan', projectId); }

async function ctxFor(env, actor, itemId, need) {
  await needPlan(env);
  const ctx = await itemCtx(env, actor, itemId, need);
  if (ctx.item.project_id) await needPlan(env, ctx.item.project_id);
  return { ...ctx, project: await projectOf(env, ctx.item) };
}
/** Which of a project's scripts hold which beats (module 'beat_script'). Null when that's switched off. */
async function scriptsOf(env, project) {
  if (!project || !(await moduleOn(env, 'beat_script', project.id)) || !(await moduleOn(env, 'editor', project.id))) return null;
  return (await env.DB.prepare('select id, title, beats from editor_docs where project_id = ?1 and archived_at is null order by updated_at desc').bind(project.id).all()).results.map((r) => ({ id: r.id, title: r.title, beats: parseJson(r.beats, []) }));
}
async function answer(env, ctx) {
  const { item, studio, project } = ctx; const guide = { on: await moduleOn(env, 'story_guide', item.project_id), connected: false };
  return json({
    item: { id: item.id, kind: item.kind, title: item.title, body: item.body, filename: item.filename, sceneCount: item.scene_count, away: Boolean(item.archived_at) }, project: project ? { id: project.id, title: project.title } : null,
    studio: { id: studio.id, name: studio.name }, plan: view(await read(env, item.id), project), canEdit: canEdit(ctx), canType: !project || ctx.asAdmin || ROLE_RANK[ctx.role] >= ROLE_RANK.producer,
    boardOn: await moduleOn(env, 'story_board', item.project_id), pagesOn: await moduleOn(env, 'pages'), listOn: await moduleOn(env, 'studio_list'), scripts: await scriptsOf(env, project), guide,
  });
}

async function getPlan({ env, actor, params }) { return answer(env, await ctxFor(env, actor, params.itemId, 'viewer')); }

/** Saves only the parts that were sent. A save from an older copy gets 409 with the newer one, and the app puts the two together. */
async function savePlan({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.itemId, 'editor'); const { item, studio, project, asAdmin } = ctx;
  const b = await readJson(request, 1024 * 1024);
  const long = tooLong(b); if (long) throw new HttpError(413, 'too_large', `That is more than the ${NAMES[long]} can hold. Shorten it and it will save.`);
  const f = cleanPlan(b); if (!Object.keys(f).length) return answer(env, ctx);
  if (BOARD.some((k) => k in f)) { await needModule(env, 'story_board'); if (item.project_id) await needModule(env, 'story_board', item.project_id); }
  const base = Number.isInteger(b.baseVersion) ? b.baseVersion : null;
  const row = await read(env, item.id);
  if (project && 'type' in f) {
    if (!asAdmin && ROLE_RANK[ctx.role] < ROLE_RANK.producer) throw new HttpError(403, 'not_allowed', 'This is a project now, so a producer changes its type.');
  }
  // Only the parts that were sent are written, so this works on a database that doesn't have the story board's columns yet.
  const set = { ...f }; if (project && 'type' in set) set.type = ''; const keys = Object.keys(set);
  const vals = keys.map((k) => (LISTS.includes(k) ? JSON.stringify(set[k]) : set[k])); const from = base ?? row?.version ?? 0;
  const stmt = row
    ? env.DB.prepare(`update story_plans set ${keys.map((k, i) => `${k} = ?${i + 3}`).join(', ')}, version = version + 1, updated_by = ?${keys.length + 3}, updated_at = ?${keys.length + 4} where item_id = ?1 and version = ?2`).bind(item.id, from, ...vals, actor.id, nowIso())
    : env.DB.prepare(`insert or ignore into story_plans (item_id, ${keys.join(', ')}, updated_by) select ?1, ${keys.map((k, i) => `?${i + 3}`).join(', ')}, ?${keys.length + 3} where ?2 = 0`).bind(item.id, from, ...vals, actor.id);
  const r = await stmt.run();
  if (!r.meta?.changes) return json({ error: 'Someone else changed this while you were writing.', code: 'conflict', plan: view(await read(env, item.id), project) }, 409);
  const later = [env.DB.prepare('update story_items set updated_at = ?2 where id = ?1').bind(item.id, nowIso())];
  if (project && 'type' in f && f.type !== (project.type === 'Other' ? '' : project.type)) {
    later.push(env.DB.prepare('update projects set type = ?2 where id = ?1').bind(project.id, f.type || 'Other'), logStatement(env, { actor, studioId: studio.id, projectId: project.id, action: act(asAdmin, 'project_edited'), detail: ['type'] }));
    project.type = f.type || 'Other';
  }
  // Words save as they're typed, so a Super Admin's edits in someone else's studio are logged once an hour per idea, not per pause.
  if (asAdmin) {
    later.push(env.DB.prepare(`insert into activity_log (actor_id, studio_id, project_id, action, detail) select ?1, ?2, ?3, 'admin_story_edited', ?4
      where not exists (select 1 from activity_log where actor_id = ?1 and studio_id = ?2 and action = 'admin_story_edited' and detail = ?4 and at > ?5)`).bind(actor.id, studio.id, item.project_id, JSON.stringify({ item: item.id }), nowIso(-3600e3)));
  }
  await env.DB.batch(later);
  return json({ ok: true, plan: view(await read(env, item.id), project) });
}

/** A project's plan is its idea's. A project that didn't start from an idea says so, and `item` is null. */
async function projectPlan({ env, actor, params }) {
  const ctx = await needProject(env, actor, params.id); await needPlan(env, ctx.project.id);
  const first = await env.DB.prepare('select id from story_items where project_id = ?1 and archived_at is null order by created_at limit 1').bind(ctx.project.id).first();
  if (!first) return json({ item: null, canEdit: canEdit(ctx) });
  return answer(env, await ctxFor(env, actor, first.id, 'viewer'));
}

/** Starts one for a project made without an idea: its story gets a card in the Story Department like any other. */
async function startPlan({ env, actor, params }) {
  const ctx = await needProject(env, actor, params.id, 'editor'); await needPlan(env, ctx.project.id); const { project, asAdmin } = ctx; const id = newId();
  await env.DB.batch([
    env.DB.prepare(`insert into story_items (id, studio_id, kind, title, project_id, created_by, updated_by) select ?1, ?2, 'napkin', ?3, ?4, ?5, ?5 where not exists (select 1 from story_items where project_id = ?4 and archived_at is null)`).bind(id, project.studio_id, project.title, project.id, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'story_idea_added'), detail: { title: project.title } }),
  ]);
  return projectPlan({ env, actor, params });
}

export const storyPlanRoutes = [
  { method: 'GET', path: '/api/story/:itemId/plan', handler: getPlan },
  { method: 'PATCH', path: '/api/story/:itemId/plan', handler: savePlan },
  { method: 'GET', path: '/api/projects/:id/plan', handler: projectPlan },
  { method: 'POST', path: '/api/projects/:id/plan', handler: startPlan },
];
