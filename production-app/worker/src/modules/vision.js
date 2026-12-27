// The director's vision book (module 'vision_book'): the statement, the references, the looks, and which scene has which look. One per
// idea or imported script, like its plan, and it goes with it when the idea becomes a project. It needs the Story Department and
// nothing else, so it can be opened on the first day or the last. Reference pictures arrive already made small and are kept here until
// the app has a file store of its own.
import { json, readJson, HttpError, newId, nowIso, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn } from '../access.js';
import { itemCtx, canEdit, startStory, storyOf } from './story.js';
import { cleanBook, EMPTY, FIELDS, isJpeg, LIMITS, LISTS, NAMES, tooLong } from '../../../web/src/lib/visionBook.js';

const KEEP = LIMITS.refs * 2;   // a picture taken out stays a day, so taking it out can be undone
const view = (r) => ({ ...Object.fromEntries(FIELDS.map((k) => [k, LISTS.includes(k) ? parseJson(r?.[k], []) : r?.[k] ?? EMPTY[k]])), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedByName: r?.updated_by_name ?? '' });
const read = (env, itemId) => env.DB.prepare('select v.*, u.name as updated_by_name from vision_books v left join users u on u.id = v.updated_by where v.item_id = ?1').bind(itemId).first();
async function needBook(env, projectId = null) { await needModule(env, 'story_dept', projectId); await needModule(env, 'vision_book', projectId); }

async function ctxFor(env, actor, itemId, need = 'viewer') {
  await needBook(env); const ctx = await itemCtx(env, actor, itemId, need); const { project_id: id } = ctx.item; if (id) await needBook(env, id);
  return { ...ctx, project: id ? await env.DB.prepare('select id, title from projects where id = ?1 and archived_at is null').bind(id).first() : null };
}
/** The scenes a look can go to: the ones in the project's breakdown. Null when there's nowhere for them to come from yet. */
async function scenesOf(env, project) {
  if (!project || !(await moduleOn(env, 'script', project.id))) return null;
  return (await env.DB.prepare('select number, heading, eighths from scenes where project_id = ?1 order by position').bind(project.id).all()).results;
}
async function answer(env, ctx) {
  const { item, studio, project } = ctx;
  return json({
    item: { id: item.id, kind: item.kind, title: item.title, body: item.body, filename: item.filename, away: Boolean(item.archived_at) }, project: project ? { id: project.id, title: project.title } : null, studio: { id: studio.id, name: studio.name },
    book: view(await read(env, item.id)), scenes: await scenesOf(env, project), canEdit: canEdit(ctx), pagesOn: await moduleOn(env, 'pages'), listOn: await moduleOn(env, 'studio_list'),
  });
}
const getBook = async ({ env, actor, params }) => answer(env, await ctxFor(env, actor, params.itemId));

/** Saves only the parts that were sent. A save from an older copy gets 409 with the newer one, and the app puts the two together. */
async function saveBook({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.itemId, 'editor'); const { item, studio, asAdmin } = ctx; const b = await readJson(request, 1024 * 1024);
  const long = tooLong(b); if (long) throw new HttpError(413, 'too_large', `That is more than the ${NAMES[long]} can hold. Take something out and it will save.`);
  const f = cleanBook(b); const keys = Object.keys(f); if (!keys.length) return answer(env, ctx);
  const row = await read(env, item.id); const from = Number.isInteger(b.baseVersion) ? b.baseVersion : row?.version ?? 0; const vals = keys.map((k) => (LISTS.includes(k) ? JSON.stringify(f[k]) : f[k]));
  const stmt = row
    ? env.DB.prepare(`update vision_books set ${keys.map((k, i) => `${k} = ?${i + 3}`).join(', ')}, version = version + 1, updated_by = ?${keys.length + 3}, updated_at = ?${keys.length + 4} where item_id = ?1 and version = ?2`).bind(item.id, from, ...vals, actor.id, nowIso())
    : env.DB.prepare(`insert or ignore into vision_books (item_id, ${keys.join(', ')}, updated_by) select ?1, ${keys.map((_, i) => `?${i + 3}`).join(', ')}, ?${keys.length + 3} where ?2 = 0`).bind(item.id, from, ...vals, actor.id);
  if (!(await stmt.run()).meta?.changes) return json({ error: 'Someone else changed this while you were working on it.', code: 'conflict', book: view(await read(env, item.id)) }, 409);
  const now = await read(env, item.id); const later = [env.DB.prepare('update story_items set updated_at = ?2 where id = ?1').bind(item.id, nowIso())];
  if ('refs' in f) later.push(env.DB.prepare('delete from vision_pictures where item_id = ?1 and created_at < ?2 and id not in (select value from json_each(?3))').bind(item.id, nowIso(-86400e3), JSON.stringify(parseJson(now.refs, []).map((r) => r.id))));
  if (asAdmin) later.push(env.DB.prepare(`insert into activity_log (actor_id, studio_id, project_id, action, detail) select ?1, ?2, ?3, 'admin_story_edited', ?4
      where not exists (select 1 from activity_log where actor_id = ?1 and studio_id = ?2 and action = 'admin_story_edited' and detail = ?4 and at > ?5)`).bind(actor.id, studio.id, item.project_id, JSON.stringify({ item: item.id }), nowIso(-3600e3)));
  await env.DB.batch(later); return json({ ok: true, book: view(now) });
}

const show = (b64) => `data:image/jpeg;base64,${b64}`;
/** Every picture at wall size, in one answer. */
async function getPictures({ env, actor, params }) {
  const { item } = await ctxFor(env, actor, params.itemId); const rows = (await env.DB.prepare('select id, small from vision_pictures where item_id = ?1').bind(item.id).all()).results;
  return json({ pictures: Object.fromEntries(rows.map((r) => [r.id, show(r.small)])) });
}
async function getPicture({ env, actor, params }) {
  const { item } = await ctxFor(env, actor, params.itemId); const r = await env.DB.prepare('select large from vision_pictures where id = ?1 and item_id = ?2').bind(params.id, item.id).first();
  if (!r) throw new HttpError(404, 'not_found', 'That picture isn\'t here any more.');
  return json({ picture: show(r.large) });
}
async function addPicture({ env, request, actor, params }) {
  const { item } = await ctxFor(env, actor, params.itemId, 'editor'); const b = await readJson(request, LIMITS.small + LIMITS.large + 1000);
  if (!isJpeg(b.small, LIMITS.small) || !isJpeg(b.large, LIMITS.large)) return json({ error: 'That picture couldn\'t be read. Try saving it as a JPEG or PNG first.' }, 400);
  const id = newId();
  const r = await env.DB.prepare('insert into vision_pictures (id, item_id, small, large, created_by) select ?1, ?2, ?3, ?4, ?5 where (select count(*) from vision_pictures where item_id = ?2) < ?6').bind(id, item.id, b.small, b.large, actor.id, KEEP).run();
  if (!r.meta?.changes) return json({ error: `The book holds ${LIMITS.refs} references. Take one out to make room.` }, 400);
  return json({ id });
}

/** A project's book is its story's. A project that didn't start from an idea says so, and `item` is null. */
async function projectBook({ env, actor, params }) {
  const ctx = await needProject(env, actor, params.id); await needBook(env, ctx.project.id); const first = await storyOf(env, ctx.project.id);
  return first ? answer(env, await ctxFor(env, actor, first.id)) : json({ item: null, canEdit: canEdit(ctx) });
}
async function startBook({ env, actor, params }) {
  const ctx = await needProject(env, actor, params.id, 'editor'); await needBook(env, ctx.project.id); await startStory(env, { ...ctx, actor });
  return projectBook({ env, actor, params });
}

export const visionRoutes = [
  { method: 'GET', path: '/api/story/:itemId/vision', handler: getBook },
  { method: 'PATCH', path: '/api/story/:itemId/vision', handler: saveBook },
  { method: 'GET', path: '/api/story/:itemId/vision/pictures', handler: getPictures },
  { method: 'POST', path: '/api/story/:itemId/vision/pictures', handler: addPicture },
  { method: 'GET', path: '/api/story/:itemId/vision/pictures/:id', handler: getPicture },
  { method: 'GET', path: '/api/projects/:id/vision', handler: projectBook },
  { method: 'POST', path: '/api/projects/:id/vision', handler: startBook },
];
