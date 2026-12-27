// Story Department (module 'story_dept'): one per studio. Napkin ideas need nothing filled in, imported scripts
// are kept apart from them, and either can become a project at any time. The guide (module 'story_guide') has its
// place here but no AI service behind it: until one is set up its route says so, and nothing typed is sent or kept.
import { json, readJson, HttpError, newId, nowIso, cleanText, parseJson } from '../lib.js';
import { requireUser, needStudio, needProject, needModule, moduleOn, logStatement, ROLE_RANK } from '../access.js';
import { newProject } from './studios.js';
import { saveScript } from './production.js';

const MAX_BODY = 40_000;
const MAX_SCENES_BYTES = 1_500_000;   // a D1 row tops out near 2 MB
const UNTITLED = 'Untitled idea';
const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
export const canEdit = (ctx) => ctx.asAdmin || ROLE_RANK[ctx.role] >= ROLE_RANK.editor;

/** The writer's own words: line breaks stay, only unprintable characters go. */
function cleanBody(v) {
  const s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  if (s.length > MAX_BODY) throw new HttpError(413, 'too_large', 'That is longer than one idea can hold. Split it into two.');
  return s;
}

function cleanScenes(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 2000).map((s, i) => ({
    number: cleanText(s?.number, 12) || String(i + 1), heading: cleanText(s?.heading, 200), intExt: cleanText(s?.intExt, 12), location: cleanText(s?.location, 120),
    timeOfDay: cleanText(s?.timeOfDay, 40), eighths: Math.max(0, Math.min(9999, Math.round(Number(s?.eighths) || 0))), summary: cleanText(s?.summary, 300),
    characters: (Array.isArray(s?.characters) ? s.characters : []).map((c) => cleanText(c, 60)).filter(Boolean).slice(0, 60), body: String(s?.body ?? '').slice(0, 20000),
  }));
}

const FIELDS = `i.id, i.studio_id, i.kind, i.title, i.body, i.filename, i.format, i.page_count, i.scene_count, i.version, i.project_id, i.created_at, i.updated_at, i.archived_at,
  u.name as updated_by_name, p.title as project_title`;
const FROM = 'from story_items i left join users u on u.id = coalesce(i.updated_by, i.created_by) left join projects p on p.id = i.project_id and p.archived_at is null';

const view = (i) => ({
  id: i.id, studioId: i.studio_id, kind: i.kind, title: i.title, body: i.body, filename: i.filename, format: i.format, pageCount: i.page_count, sceneCount: i.scene_count, version: i.version,
  project: i.project_id ? { id: i.project_id, title: i.project_title || '' } : null, createdAt: i.created_at, updatedAt: i.updated_at, updatedByName: i.updated_by_name || '', away: Boolean(i.archived_at),
});

async function guideState(env, projectId = null) {
  return { on: await moduleOn(env, 'story_guide', projectId), connected: false };
}

export async function itemCtx(env, actor, itemId, need = 'viewer') {
  requireUser(actor);
  const item = await env.DB.prepare(`select ${FIELDS}, i.scenes, i.warnings ${FROM} where i.id = ?1`).bind(itemId).first();
  if (!item) throw new HttpError(404, 'not_found', 'That idea does not exist.');
  const ctx = await needStudio(env, actor, item.studio_id, need);   // a stranger gets the same 404 as for a missing one
  return { item, ...ctx };
}

/** The story a project grew from: the first one filed under it, or null. */
export const storyOf = (env, projectId) => env.DB.prepare('select id from story_items where project_id = ?1 and archived_at is null order by created_at limit 1').bind(projectId).first();
/** A project made without an idea gets a card in the Story Department like any other, the first time something needs its story. */
export async function startStory(env, { actor, project, asAdmin }) {
  await env.DB.batch([
    env.DB.prepare(`insert into story_items (id, studio_id, kind, title, project_id, created_by, updated_by) select ?1, ?2, 'napkin', ?3, ?4, ?5, ?5 where not exists (select 1 from story_items where project_id = ?4 and archived_at is null)`).bind(newId(), project.studio_id, project.title, project.id, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'story_idea_added'), detail: { title: project.title } }),
  ]);
}

async function listStory({ env, actor, params }) {
  await needModule(env, 'story_dept');
  const ctx = await needStudio(env, actor, params.id);
  const rows = (await env.DB.prepare(`select ${FIELDS} ${FROM} where i.studio_id = ?1 order by i.updated_at desc, i.rowid desc limit 1000`).bind(ctx.studio.id).all()).results
    .map((r) => { const v = view(r); return { ...v, body: v.body.slice(0, 280) }; });
  return json({
    studio: { id: ctx.studio.id, name: ctx.studio.name }, canEdit: canEdit(ctx), pagesOn: await moduleOn(env, 'pages'), listOn: await moduleOn(env, 'studio_list'), guide: await guideState(env),
    napkins: rows.filter((r) => r.kind === 'napkin' && !r.away), scripts: rows.filter((r) => r.kind === 'script' && !r.away), away: rows.filter((r) => r.away),
  });
}

async function createItem({ env, request, actor, params }) {
  await needModule(env, 'story_dept');
  const { studio, asAdmin } = await needStudio(env, actor, params.id, 'editor');
  const b = await readJson(request, 4 * 1024 * 1024);
  const kind = b.kind === 'script' ? 'script' : 'napkin';
  const scenes = kind === 'script' ? cleanScenes(b.scenes) : [];
  if (kind === 'script' && !scenes.length) return json({ error: 'No scenes were found in that file. Check that it has scene headings like INT. KITCHEN - NIGHT.' }, 400);
  const text = JSON.stringify(scenes);
  if (new TextEncoder().encode(text).length > MAX_SCENES_BYTES) throw new HttpError(413, 'too_large', 'That script is too big to keep in one piece. Split it into two files.');
  const id = newId();
  const filename = kind === 'script' ? cleanText(b.filename, 200) || 'script' : '';
  const title = cleanText(b.title, 120) || (kind === 'script' ? filename.replace(/\.[a-z0-9]{2,9}$/i, '').slice(0, 120) : '');
  await env.DB.batch([
    env.DB.prepare(`insert into story_items (id, studio_id, kind, title, body, filename, format, page_count, scene_count, scenes, warnings, created_by, updated_by)
      values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)`).bind(id, studio.id, kind, title, cleanBody(b.body), filename, kind === 'script' ? cleanText(b.format, 20) : '',
      Math.round(Number(b.pageCount)) || null, scenes.length, text, JSON.stringify((Array.isArray(b.warnings) ? b.warnings : []).slice(0, 20).map((w) => cleanText(w, 200))), actor.id),
    logStatement(env, { actor, studioId: studio.id, action: act(asAdmin, kind === 'script' ? 'story_script_added' : 'story_idea_added'), detail: { item: id, title } }),
  ]);
  return json({ id, version: 1 });
}

async function getItem({ env, actor, params }) {
  await needModule(env, 'story_dept');
  const ctx = await itemCtx(env, actor, params.itemId);
  return json({
    item: { ...view(ctx.item), warnings: parseJson(ctx.item.warnings, []), scenes: parseJson(ctx.item.scenes, []) }, studio: { id: ctx.studio.id, name: ctx.studio.name },
    canEdit: canEdit(ctx), pagesOn: await moduleOn(env, 'pages'), listOn: await moduleOn(env, 'studio_list'), planOn: await moduleOn(env, 'story_plan', ctx.item.project_id), visionOn: await moduleOn(env, 'vision_book', ctx.item.project_id), guide: await guideState(env),
  });
}

/** Saves the words, or puts the idea away and brings it back. A save from an older copy gets 409 with the newer one. */
async function updateItem({ env, request, actor, params }) {
  await needModule(env, 'story_dept');
  const { item, studio, asAdmin } = await itemCtx(env, actor, params.itemId, 'editor');
  const b = await readJson(request);
  if (typeof b.away === 'boolean') {
    await env.DB.batch([
      env.DB.prepare('update story_items set archived_at = ?2 where id = ?1').bind(item.id, b.away ? nowIso() : null),
      logStatement(env, { actor, studioId: studio.id, projectId: item.project_id, action: act(asAdmin, b.away ? 'story_put_away' : 'story_brought_back'), detail: { item: item.id, title: item.title } }),
    ]);
    return json({ ok: true, version: item.version });
  }
  const title = 'title' in b ? cleanText(b.title, 120) : item.title;
  const body = 'body' in b ? cleanBody(b.body) : item.body;
  const base = Number(b.baseVersion);
  const r = await env.DB.prepare('update story_items set title = ?3, body = ?4, version = version + 1, updated_by = ?5, updated_at = ?6 where id = ?1 and version = ?2')
    .bind(item.id, Number.isInteger(base) ? base : item.version, title, body, actor.id, nowIso()).run();
  if (!r.meta?.changes) {
    const now = await env.DB.prepare(`select ${FIELDS} ${FROM} where i.id = ?1`).bind(item.id).first();
    return json({ error: 'Someone else changed this while you were writing.', code: 'conflict', item: view(now) }, 409);
  }
  // Words save as they're typed, so a Super Admin's edits in someone else's studio are logged once an hour per idea, not per pause.
  if (asAdmin) {
    await env.DB.prepare(`insert into activity_log (actor_id, studio_id, project_id, action, detail) select ?1, ?2, ?3, 'admin_story_edited', ?4
      where not exists (select 1 from activity_log where actor_id = ?1 and studio_id = ?2 and action = 'admin_story_edited' and detail = ?4 and at > ?5)`)
      .bind(actor.id, studio.id, item.project_id, JSON.stringify({ item: item.id }), nowIso(-3600e3)).run();
  }
  return json({ ok: true, version: (Number.isInteger(base) ? base : item.version) + 1 });
}

/** The type picked with the logline, used when nobody picks another one on the way to a project. */
async function plannedType(env, itemId) {
  return (await moduleOn(env, 'story_plan')) ? (await env.DB.prepare('select type from story_plans where item_id = ?1').bind(itemId).first())?.type || undefined : undefined;
}

/** Turns an idea or an imported script into a project. Allowed at any time, with nothing required. */
async function toProject({ env, request, actor, params }) {
  await needModule(env, 'story_dept');
  const { item, studio, asAdmin } = await itemCtx(env, actor, params.itemId, 'editor');
  if (item.project_id) return json({ error: 'This is already a project.', code: 'already_project', id: item.project_id }, 409);
  const b = await readJson(request);
  const title = cleanText(b.title, 120) || item.title || UNTITLED;
  const { id, stmts } = newProject(env, { studio, actor, asAdmin, title, b: { type: b.type || await plannedType(env, item.id) } });
  const done = await env.DB.batch([...stmts,
    env.DB.prepare('update story_items set project_id = ?2, title = ?3, version = version + 1, updated_at = ?4 where id = ?1 and project_id is null').bind(item.id, id, item.title || (title === UNTITLED ? '' : title), nowIso()),
    logStatement(env, { actor, studioId: studio.id, projectId: id, action: act(asAdmin, 'story_became_project'), detail: { item: item.id, title } }),
  ]);
  if (!done[stmts.length].meta?.changes) {   // two people pressed it at once: keep the first project, put this one away
    await env.DB.prepare('update projects set archived_at = ?2 where id = ?1').bind(id, nowIso()).run();
    const first = await env.DB.prepare('select project_id from story_items where id = ?1').bind(item.id).first();
    return json({ error: 'This is already a project.', code: 'already_project', id: first?.project_id }, 409);
  }
  let scenes = 0;
  if (item.kind === 'script' && await moduleOn(env, 'script', id)) {
    scenes = await saveScript(env, { project: { id, studio_id: studio.id }, actor, asAdmin,
      b: { filename: item.filename, format: item.format, pageCount: item.page_count, warnings: parseJson(item.warnings, []), scenes: parseJson(item.scenes, []) } });
  }
  return json({ id, scenes });
}

/** The idea a project grew from, on the project's own Story page. */
async function projectStory({ env, actor, params }) {
  const ctx = await needProject(env, actor, params.id);
  await needModule(env, 'story_dept', ctx.project.id);
  const rows = (await env.DB.prepare(`select ${FIELDS} ${FROM} where i.project_id = ?1 and i.archived_at is null order by i.created_at`).bind(ctx.project.id).all()).results;
  return json({ items: rows.map(view), canEdit: canEdit(ctx), guide: await guideState(env, ctx.project.id) });
}

/** The guide's place. No AI service is set up, so it never answers yet and keeps nothing it is sent. */
async function askGuide({ env, actor, params }) {
  await needModule(env, 'story_dept');
  const { item } = await itemCtx(env, actor, params.itemId, 'editor');
  await needModule(env, 'story_guide', item.project_id);
  throw new HttpError(503, 'guide_not_connected', 'The guide isn\'t connected to an AI service yet.');
}

export const storyRoutes = [
  { method: 'GET', path: '/api/studios/:id/story', handler: listStory },
  { method: 'POST', path: '/api/studios/:id/story', handler: createItem },
  { method: 'GET', path: '/api/story/:itemId', handler: getItem },
  { method: 'PATCH', path: '/api/story/:itemId', handler: updateItem },
  { method: 'POST', path: '/api/story/:itemId/project', handler: toProject },
  { method: 'POST', path: '/api/story/:itemId/guide', handler: askGuide },
  { method: 'GET', path: '/api/projects/:id/story', handler: projectStory },
];
