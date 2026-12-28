// Script Editor (module 'editor'): screenplays written in the app.
// Saves are optimistic: each save names the version it started from, and if someone saved since, the answer is
// 409 with their copy so the writer can merge or keep theirs. Every few saves (and before a restore, a lock or a
// new revision set) a snapshot is kept; restoring makes a new version and never deletes history. Comments hang
// off lines. Producers lock scene numbers, start colored revision sets and restore versions. Presence is a
// heartbeat (who has the script open, and who is typing); live cursors are for later.
// Once its writer locks a script (module 'review_lock', review.js) it changes only while a round of colored pages is open, and it never
// unlocks. That is kept here, where every save goes through, and it holds whether or not the module is switched on.
import { json, readJson, HttpError, newId, nowIso, cleanText, parseJson } from '../lib.js';
import { needProject, needModule, logStatement, moduleOn, ROLE_RANK } from '../access.js';
import { cleanDoc, numberScenes, markRevisions, keepOmitted, outline, blankDoc, REVISION_NAMES, nextRevisionName } from '../../../web/src/lib/screenplay.js';
import { lengthsOf } from '../../../web/src/lib/storyScript.js';
import { SHUT } from '../../../web/src/lib/review.js';
import { hideBlocked } from './safety.js';

const MAX_BYTES = 1_800_000;        // a 120-page script is about 400 KB; D1 rows top out near 2 MB
const AUTO_SNAPSHOT_EVERY = 10;     // saves between automatic snapshots
const PRESENCE_MS = 60e3;           // seen in the last minute counts as "has it open"
const enc = new TextEncoder();
const bytes = (s) => enc.encode(s).length;
const ROLE_MSG = { editor: 'Viewers can read this script but not change it.', producer: 'Only producers can do that.' };
export const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);

export function needRole(ctx, role) {
  if (!ctx.asAdmin && ROLE_RANK[ctx.role] < ROLE_RANK[role]) throw new HttpError(403, 'not_allowed', ROLE_MSG[role]);
}

async function projectCtx(env, actor, projectId, role = 'viewer') {
  const ctx = await needProject(env, actor, projectId);
  await needModule(env, 'editor', ctx.project.id);
  needRole(ctx, role);
  return ctx;
}

export async function docCtx(env, actor, docId, role = 'viewer') {
  const doc = await env.DB.prepare(
    'select d.*, u.name as updated_by_name from editor_docs d left join users u on u.id = d.updated_by where d.id = ?1 and d.archived_at is null',
  ).bind(docId).first();
  if (!doc) throw new HttpError(404, 'not_found', 'That script does not exist.');
  const ctx = await projectCtx(env, actor, doc.project_id, role);
  return { doc, ...ctx };
}

function revisionOf(doc) {
  const sets = parseJson(doc.revision_sets, []);
  const active = doc.revision_active === 1;
  return { active, sets, current: active && sets.length ? sets[sets.length - 1].name : null };
}

function meta(doc) {
  return {
    id: doc.id, title: doc.title, version: doc.version, size: doc.size, pageCount: doc.page_count, sceneCount: doc.scene_count,
    scenesLocked: doc.scenes_locked === 1, lockedAt: doc.locked_at || null, revision: revisionOf(doc), updatedAt: doc.updated_at, updatedByName: doc.updated_by_name || '',
    createdAt: doc.created_at,
  };
}

// Who the writer is: the person named, or whoever started the script while they're still on the team. Only the writer locks it.
export const isWriter = ({ doc, asAdmin }, actor) => asAdmin || (doc.writer_id || doc.created_by) === actor.id;
export const writerOf = (env, doc) => env.DB.prepare(`select u.id, u.name from users u join projects p on p.id = ?2 join studio_members m on m.studio_id = p.studio_id and m.user_id = u.id where u.id = ?1 and m.role != 'viewer'`).bind(doc.writer_id || doc.created_by, doc.project_id).first();
/** Refuses a change to a locked script that isn't in a round of colored pages. */
const needOpen = (doc) => { if (doc.locked_at && doc.revision_active !== 1) throw new HttpError(423, 'script_locked', SHUT); };

const stats = (content, locked) => { const o = outline(content.elements, locked); return { pages: o.pageCount, scenes: o.scenes.length }; };

function tooBig() { return new HttpError(413, 'too_large', 'This script is too big to save. Split it into two scripts, or remove very long lines.'); }

function cleanOrThrow(raw) {
  try { return cleanDoc(raw); } catch (e) { if (e instanceof RangeError) throw tooBig(); throw e; }
}

export function snapshot(env, doc, { version, label, kind, content, actor }) {
  return env.DB.prepare('insert into editor_versions (doc_id, version, label, kind, content, size, created_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(doc.id, version, cleanText(label, 120), kind, content, bytes(content), actor?.id ?? null);
}

/** Writes new content as the next version, guarded so two saves can't both land on the same version. */
export async function writeContent(env, doc, actor, content, { extra = '', binds = [], locked = doc.scenes_locked === 1 } = {}) {
  const text = JSON.stringify(content);
  if (bytes(text) > MAX_BYTES) throw tooBig();
  const s = stats(content, locked);
  const version = doc.version + 1;
  const r = await env.DB.prepare(`update editor_docs set content = ?3, version = ?4, size = ?5, page_count = ?6, scene_count = ?7, updated_by = ?8, updated_at = ?9${extra}
    where id = ?1 and version = ?2`).bind(doc.id, doc.version, text, version, bytes(text), s.pages, s.scenes, actor.id, nowIso(), ...binds).run();
  if (!r.meta?.changes) throw new HttpError(409, 'conflict', 'Someone else saved this script at the same moment. Try again.');
  // Which beats this script holds, so the story board can say so without reading every script.
  if (await beatsOn(env, doc.project_id)) await env.DB.prepare('update editor_docs set beats = ?2 where id = ?1').bind(doc.id, JSON.stringify([...lengthsOf(content.elements)].map(([id, eighths]) => ({ id, eighths })))).run();
  return { version, text };
}
/** The script beside its beats (module 'beat_script') needs the beats, and the Story Department they live in. */
async function beatsOn(env, projectId) { for (const m of ['beat_script', 'story_dept', 'story_plan']) if (!(await moduleOn(env, m, projectId))) return false; return true; }

// --- list, create, rename, archive ----------------------------------------------------------------------------

async function listDocs({ env, actor, params }) {
  const { project, role, asAdmin } = await projectCtx(env, actor, params.id);
  const rows = (await env.DB.prepare(
    `select d.id, d.title, d.version, d.size, d.page_count, d.scene_count, d.scenes_locked, d.revision_sets, d.revision_active, d.created_at, d.updated_at, u.name as updated_by_name
     from editor_docs d left join users u on u.id = d.updated_by where d.project_id = ?1 and d.archived_at is null order by d.updated_at desc`,
  ).bind(project.id).all()).results;
  // Asked for by itself, because a database without migration 0022 doesn't have the column.
  const locks = await env.DB.prepare('select id, locked_at from editor_docs where project_id = ?1 and locked_at is not null').bind(project.id).all().then((r) => new Map(r.results.map((x) => [x.id, x.locked_at])), () => new Map());
  const scriptOn = await moduleOn(env, 'script', project.id);
  const scriptScenes = scriptOn ? (await env.DB.prepare(`select count(*) as n from scenes where project_id = ?1 and body != ''`).bind(project.id).first()).n : 0;
  return json({ docs: rows.map((r) => meta({ ...r, locked_at: locks.get(r.id) })), scriptOn, scriptScenes, role, asAdmin });
}

async function createDoc({ env, request, actor, params }) {
  const { project, asAdmin } = await projectCtx(env, actor, params.id, 'editor');
  const b = await readJson(request, 3 * 1024 * 1024);
  const title = cleanText(b.title, 120) || 'Untitled script';
  const content = cleanOrThrow(b.content || blankDoc(title));
  content.elements = numberScenes(content.elements.filter((e) => !e.omitted), false).map((e) => { if (!e.revision) return e; const c = { ...e }; delete c.revision; return c; });
  if (!content.titlePage.title) content.titlePage.title = title;
  const text = JSON.stringify(content);
  if (bytes(text) > MAX_BYTES) throw tooBig();
  const s = stats(content, false);
  const id = newId();
  const from = ['blank', 'breakdown', 'import'].includes(b.source) ? b.source : 'blank';
  await env.DB.batch([
    env.DB.prepare(`insert into editor_docs (id, project_id, title, content, size, page_count, scene_count, created_by, updated_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)`)
      .bind(id, project.id, title, text, bytes(text), s.pages, s.scenes, actor.id),
    env.DB.prepare(`insert into editor_versions (doc_id, version, label, kind, content, size, created_by) values (?1, 1, ?2, 'created', ?3, ?4, ?5)`)
      .bind(id, from === 'import' ? `Imported from ${cleanText(b.filename, 80) || 'a file'}` : from === 'breakdown' ? 'Started from Script & Breakdown' : 'Started', text, bytes(text), actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'editor_script_created'), detail: { title, from } }),
  ]);
  return json({ id, version: 1 });
}

async function renameDoc({ env, request, actor, params }) {
  const { doc, project, asAdmin } = await docCtx(env, actor, params.docId, 'editor');
  const b = await readJson(request);
  const title = cleanText(b.title, 120);
  if (!title) return json({ error: 'Give the script a title.' }, 400);
  await env.DB.batch([
    env.DB.prepare('update editor_docs set title = ?2 where id = ?1').bind(doc.id, title),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'editor_script_renamed'), detail: { from: doc.title, title } }),
  ]);
  return json({ ok: true, title });
}

async function archiveDoc({ env, actor, params }) {
  const { doc, project, asAdmin } = await docCtx(env, actor, params.docId, 'producer');
  await env.DB.batch([
    env.DB.prepare('update editor_docs set archived_at = ?2 where id = ?1').bind(doc.id, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'editor_script_archived'), detail: { title: doc.title } }),
  ]);
  return json({ ok: true });
}

// --- read and save ---------------------------------------------------------------------------------------------

async function listComments(env, docId) {
  return (await env.DB.prepare(
    `select c.id, c.element_id, c.parent_id, c.body, c.quote, c.created_at, c.resolved_at, c.author_id, u.name as author_name, r.name as resolved_by_name
     from editor_comments c left join users u on u.id = c.author_id left join users r on r.id = c.resolved_by where c.doc_id = ?1 order by c.id limit 3000`,
  ).bind(docId).all()).results;
}

async function others(env, docId, userId) {
  return (await env.DB.prepare(
    `select p.user_id, p.editing, p.seen_at, u.name from editor_presence p join users u on u.id = p.user_id
     where p.doc_id = ?1 and p.seen_at > ?2 and p.user_id != ?3 order by p.seen_at desc`,
  ).bind(docId, nowIso(-PRESENCE_MS), userId).all()).results.map((r) => ({ userId: r.user_id, name: r.name, editing: r.editing === 1, seenAt: r.seen_at }));
}

async function getDoc({ env, actor, params }) {
  const { doc, role, asAdmin, project } = await docCtx(env, actor, params.docId);
  return json({
    doc: { ...meta(doc), content: parseJson(doc.content, blankDoc()) },
    comments: await hideBlocked(env, actor.id, await listComments(env, doc.id)), presence: await others(env, doc.id, actor.id),
    role, asAdmin, scriptOn: await moduleOn(env, 'script', project.id), beatsOn: await beatsOn(env, project.id),
  });
}

function latestOf(doc) {
  return { ...meta(doc), content: parseJson(doc.content, blankDoc()) };
}

/**
 * Saves the whole script. The body names `baseVersion`, the version the writer started from. If that's not the
 * current version, the answer is 409 with the latest copy (`latest`) so the writer can merge or choose.
 * Scene numbers and revision marks are worked out here, not trusted from the browser.
 */
async function saveDoc({ env, request, actor, params }) {
  const { doc, project, asAdmin } = await docCtx(env, actor, params.docId, 'editor');
  const b = await readJson(request, 3 * 1024 * 1024);
  const base = Number(b.baseVersion);
  if (!Number.isInteger(base) || base < 1) return json({ error: 'That save is missing the version it started from. Reload the script and try again.' }, 400);
  if (base !== doc.version) {
    return json({ error: 'Someone else saved this script since you opened it.', code: 'conflict', latest: latestOf(doc) }, 409);
  }
  needOpen(doc);
  const next = cleanOrThrow(b.content);
  const prev = parseJson(doc.content, blankDoc());
  const locked = doc.scenes_locked === 1;
  const rev = revisionOf(doc);
  if (locked) {
    const had = new Map(prev.elements.filter((e) => e.type === 'scene' && e.sceneNumber).map((e) => [e.id, e.sceneNumber]));
    next.elements = next.elements.map((e) => {
      if (e.type !== 'scene') return e;
      if (had.has(e.id)) return { ...e, sceneNumber: had.get(e.id) };
      if (!e.omitted && e.sceneNumber) { const c = { ...e }; delete c.sceneNumber; return c; }
      return e;
    });
    next.elements = keepOmitted(prev.elements, next.elements);
  } else {
    next.elements = next.elements.filter((e) => !e.omitted);
  }
  const sentIds = (b.content?.elements || []).map((e) => e?.id).join('|');
  next.elements = numberScenes(next.elements, locked);
  next.elements = markRevisions(prev.elements, next.elements, rev.current);
  const snap = doc.autosaves + 1 >= AUTO_SNAPSHOT_EVERY;
  const stmts = [];
  const resolved = ['merged', 'kept_mine'].includes(b.resolved) ? b.resolved : null;
  if (resolved === 'kept_mine') stmts.push(snapshot(env, doc, { version: doc.version, label: `Before ${actor.name || 'a teammate'} saved over ${doc.updated_by_name || 'the last save'}`, kind: 'auto', content: doc.content, actor }));
  const { version, text } = await writeContent(env, doc, actor, next, { extra: ', autosaves = ?10', binds: [snap ? 0 : doc.autosaves + 1] });
  if (snap) stmts.push(snapshot(env, doc, { version, label: 'Autosave', kind: 'auto', content: text, actor }));
  if (resolved) stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, resolved === 'merged' ? 'editor_merged_saves' : 'editor_saved_over'), detail: { title: doc.title, version } }));
  if (stmts.length) await env.DB.batch(stmts);
  const marks = next.elements.filter((e) => e.sceneNumber || e.revision).map((e) => [e.id, e.sceneNumber || '', e.revision || '']);
  const changedShape = next.elements.map((e) => e.id).join('|') !== sentIds;
  return json({ version, updatedAt: nowIso(), marks, snapshot: snap, ...(changedShape ? { content: next } : {}) });
}

// --- versions --------------------------------------------------------------------------------------------------

async function listVersions({ env, actor, params }) {
  const { doc } = await docCtx(env, actor, params.docId);
  const rows = (await env.DB.prepare(
    `select v.id, v.version, v.label, v.kind, v.size, v.created_at, u.name as created_by_name from editor_versions v left join users u on u.id = v.created_by
     where v.doc_id = ?1 order by v.id desc limit 300`,
  ).bind(doc.id).all()).results;
  return json({ versions: rows, current: doc.version });
}

async function saveVersion({ env, request, actor, params }) {
  const { doc, project, asAdmin } = await docCtx(env, actor, params.docId, 'editor');
  const b = await readJson(request);
  const label = cleanText(b.label, 120) || `Saved version ${doc.version}`;
  const r = await env.DB.batch([
    snapshot(env, doc, { version: doc.version, label, kind: 'manual', content: doc.content, actor }),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'editor_version_saved'), detail: { title: doc.title, label } }),
  ]);
  return json({ ok: true, id: r[0].meta?.last_row_id ?? null, label });
}

async function versionCtx(env, actor, vid, role) {
  const v = await env.DB.prepare('select * from editor_versions where id = ?1').bind(Number(vid)).first();
  if (!v) throw new HttpError(404, 'not_found', 'That version does not exist.');
  return { v, ...(await docCtx(env, actor, v.doc_id, role)) };
}

async function getVersion({ env, actor, params }) {
  const { v } = await versionCtx(env, actor, params.vid, 'viewer');
  return json({ version: { id: v.id, version: v.version, label: v.label, kind: v.kind, createdAt: v.created_at, content: parseJson(v.content, blankDoc()) } });
}

/** Copies a snapshot back as a new version. The script as it was just before is kept as a snapshot too. */
async function restoreVersion({ env, actor, params }) {
  const { v, doc, project, asAdmin } = await versionCtx(env, actor, params.vid, 'producer');
  needOpen(doc);
  const name = v.label || `version ${v.version}`;
  let content = cleanOrThrow(parseJson(v.content, blankDoc()));
  const locked = doc.scenes_locked === 1;
  content.elements = numberScenes(locked ? content.elements : content.elements.filter((e) => !e.omitted), locked);
  // After the lock, going back is a change like any other: it's marked in the open color, and a scene that isn't in the older draft stays as OMITTED.
  if (doc.locked_at) { const now = parseJson(doc.content, blankDoc()).elements; content.elements = markRevisions(now, numberScenes(keepOmitted(now, content.elements), true), revisionOf(doc).current); }
  const before = snapshot(env, doc, { version: doc.version, label: `Before restoring "${name}"`, kind: 'restore', content: doc.content, actor });
  const { version } = await writeContent(env, doc, actor, content, { extra: ', autosaves = 0' });
  await env.DB.batch([
    before,
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'editor_version_restored'), detail: { title: doc.title, restored: name, version } }),
  ]);
  return json({ ok: true, version });
}

// --- comments --------------------------------------------------------------------------------------------------

async function getComments({ env, actor, params }) {
  const { doc } = await docCtx(env, actor, params.docId);
  return json({ comments: await hideBlocked(env, actor.id, await listComments(env, doc.id)) });
}

async function addComment({ env, request, actor, params }) {
  const { doc, project, asAdmin } = await docCtx(env, actor, params.docId, 'editor');
  const b = await readJson(request);
  const body = String(b.body ?? '').trim().slice(0, 2000);
  if (!body) return json({ error: 'Write the comment first.' }, 400);
  let elementId = typeof b.elementId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(b.elementId) ? b.elementId : '';
  let parentId = null;
  if (b.parentId) {
    const p = await env.DB.prepare('select id, parent_id, element_id from editor_comments where id = ?1 and doc_id = ?2').bind(Number(b.parentId), doc.id).first();
    if (!p) return json({ error: 'That comment is gone.' }, 404);
    parentId = p.parent_id || p.id;
    elementId = p.element_id;
  }
  if (!elementId) return json({ error: 'Pick the line the comment is about.' }, 400);
  const r = await env.DB.prepare('insert into editor_comments (doc_id, element_id, parent_id, body, quote, author_id) values (?1, ?2, ?3, ?4, ?5, ?6) returning id')
    .bind(doc.id, elementId, parentId, body, cleanText(b.quote, 160), actor.id).first();
  await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, parentId ? 'editor_comment_replied' : 'editor_comment_added'), detail: { title: doc.title } }).run();
  const row = (await listComments(env, doc.id)).find((c) => c.id === r.id);
  return json({ comment: row });
}

async function commentCtx(env, actor, cid, role) {
  const c = await env.DB.prepare('select * from editor_comments where id = ?1').bind(Number(cid)).first();
  if (!c) throw new HttpError(404, 'not_found', 'That comment is gone.');
  return { c, ...(await docCtx(env, actor, c.doc_id, role)) };
}

async function updateComment({ env, request, actor, params }) {
  const { c, doc, project, asAdmin } = await commentCtx(env, actor, params.cid, 'editor');
  const b = await readJson(request);
  if (!('resolved' in b)) return json({ error: 'Nothing to change.' }, 400);
  const root = c.parent_id || c.id;
  await env.DB.batch([
    env.DB.prepare('update editor_comments set resolved_at = ?2, resolved_by = ?3 where id = ?1').bind(root, b.resolved ? nowIso() : null, b.resolved ? actor.id : null),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, b.resolved ? 'editor_comment_resolved' : 'editor_comment_reopened'), detail: { title: doc.title } }),
  ]);
  return json({ ok: true });
}

async function deleteComment({ env, actor, params }) {
  const ctx = await commentCtx(env, actor, params.cid, 'editor');
  const mine = ctx.c.author_id === actor.id;
  if (!mine) needRole(ctx, 'producer');
  await env.DB.prepare('delete from editor_comments where id = ?1 or parent_id = ?1').bind(ctx.c.id).run();
  return json({ ok: true });
}

// --- revisions and locked scene numbers (producers) ------------------------------------------------------------

/** Before the lock only a producer runs the colors. After it the writer can too, because it's the only way they can change their script. */
async function colorCtx(env, actor, docId) {
  const ctx = await docCtx(env, actor, docId, 'editor');
  if (!(ctx.doc.locked_at && isWriter(ctx, actor))) needRole(ctx, 'producer');
  return ctx;
}
const closed = (sets, at) => sets.map((s, i) => (i === sets.length - 1 && !s.finishedAt ? { ...s, finishedAt: at } : s));

async function startRevision({ env, request, actor, params }) {
  const { doc, project, asAdmin } = await colorCtx(env, actor, params.docId);
  const b = await readJson(request);
  const rev = revisionOf(doc);
  // Once it's locked the colors go in the order everyone on a set knows: Blue, Pink, Yellow and on. Nobody picks.
  const name = !doc.locked_at && REVISION_NAMES.includes(b.name) ? b.name : nextRevisionName(rev.sets);
  const sets = [...(doc.locked_at ? closed(rev.sets, nowIso()) : rev.sets), { name, startedAt: nowIso(), startedBy: actor.name || '' }].slice(-40);
  const before = snapshot(env, doc, { version: doc.version, label: `Before ${name} revisions`, kind: 'revision', content: doc.content, actor });
  let version = doc.version;
  if (b.clearMarks) {
    const content = parseJson(doc.content, blankDoc());
    content.elements = content.elements.map((e) => { if (!e.revision) return e; const c = { ...e }; delete c.revision; return c; });
    ({ version } = await writeContent(env, doc, actor, content, { extra: ', revision_sets = ?10, revision_active = 1', binds: [JSON.stringify(sets)] }));
  } else {
    await env.DB.prepare('update editor_docs set revision_sets = ?2, revision_active = 1 where id = ?1').bind(doc.id, JSON.stringify(sets)).run();
  }
  await env.DB.batch([before, logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'editor_revisions_started'), detail: { title: doc.title, color: name } })]);
  return json({ ok: true, name, version, revision: { active: true, sets, current: name } });
}

async function stopRevision({ env, actor, params }) {
  const { doc, project, asAdmin } = await colorCtx(env, actor, params.docId); const rev = revisionOf(doc);
  await env.DB.batch([
    env.DB.prepare('update editor_docs set revision_active = 0, revision_sets = ?2 where id = ?1').bind(doc.id, JSON.stringify(doc.locked_at && rev.active ? closed(rev.sets, nowIso()) : rev.sets)),
    ...(doc.locked_at && rev.active ? [snapshot(env, doc, { version: doc.version, label: `${rev.current} pages`, kind: 'revision', content: doc.content, actor })] : []),   // each color can be read again as it went out
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'editor_revisions_stopped'), detail: { title: doc.title } }),
  ]);
  return json({ ok: true });
}

/** Locking keeps every scene's number from now on (new scenes get A/B numbers). Unlocking renumbers 1, 2, 3 and drops OMITTED. */
async function setLock({ env, request, actor, params }) {
  const { doc, project, asAdmin } = await docCtx(env, actor, params.docId, 'producer');
  const b = await readJson(request);
  const locked = Boolean(b.locked);
  if (doc.locked_at && !locked) return json({ error: 'The script is locked, so its scene numbers stay as they are.', code: 'script_locked' }, 409);
  if (locked === (doc.scenes_locked === 1)) return json({ ok: true, version: doc.version, scenesLocked: locked });
  const content = parseJson(doc.content, blankDoc());
  content.elements = numberScenes(locked ? content.elements : content.elements.filter((e) => !e.omitted), false);
  const before = snapshot(env, doc, { version: doc.version, label: locked ? 'Before locking scene numbers' : 'Before unlocking scene numbers', kind: 'lock', content: doc.content, actor });
  const { version } = await writeContent(env, doc, actor, content, { extra: `, scenes_locked = ${locked ? 1 : 0}`, locked });
  await env.DB.batch([before, logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, locked ? 'editor_scenes_locked' : 'editor_scenes_unlocked'), detail: { title: doc.title } })]);
  return json({ ok: true, version, scenesLocked: locked });
}

// --- presence --------------------------------------------------------------------------------------------------

async function heartbeat({ env, request, actor, params }) {
  const { doc } = await docCtx(env, actor, params.docId);
  const b = await readJson(request);
  if (b.leaving) await env.DB.prepare('delete from editor_presence where doc_id = ?1 and user_id = ?2').bind(doc.id, actor.id).run();
  else {
    await env.DB.batch([
      env.DB.prepare(`insert into editor_presence (doc_id, user_id, editing, seen_at) values (?1, ?2, ?3, ?4)
        on conflict (doc_id, user_id) do update set editing = excluded.editing, seen_at = excluded.seen_at`).bind(doc.id, actor.id, b.editing ? 1 : 0, nowIso()),
      env.DB.prepare('delete from editor_presence where doc_id = ?1 and seen_at < ?2').bind(doc.id, nowIso(-86400e3)),
    ]);
  }
  return json({ others: await others(env, doc.id, actor.id), version: doc.version, updatedByName: doc.updated_by_name || '', updatedAt: doc.updated_at,
    scenesLocked: doc.scenes_locked === 1, lockedAt: doc.locked_at || null, revision: revisionOf(doc) });
}

export const editorRoutes = [
  { method: 'GET', path: '/api/projects/:id/editor', handler: listDocs },
  { method: 'POST', path: '/api/projects/:id/editor', handler: createDoc },
  { method: 'GET', path: '/api/editor/:docId', handler: getDoc },
  { method: 'PUT', path: '/api/editor/:docId', handler: saveDoc },
  { method: 'PATCH', path: '/api/editor/:docId', handler: renameDoc },
  { method: 'DELETE', path: '/api/editor/:docId', handler: archiveDoc },
  { method: 'GET', path: '/api/editor/:docId/versions', handler: listVersions },
  { method: 'POST', path: '/api/editor/:docId/versions', handler: saveVersion },
  { method: 'GET', path: '/api/editor/versions/:vid', handler: getVersion },
  { method: 'POST', path: '/api/editor/versions/:vid/restore', handler: restoreVersion },
  { method: 'GET', path: '/api/editor/:docId/comments', handler: getComments },
  { method: 'POST', path: '/api/editor/:docId/comments', handler: addComment },
  { method: 'PATCH', path: '/api/editor/comments/:cid', handler: updateComment },
  { method: 'DELETE', path: '/api/editor/comments/:cid', handler: deleteComment },
  { method: 'POST', path: '/api/editor/:docId/revisions', handler: startRevision },
  { method: 'DELETE', path: '/api/editor/:docId/revisions', handler: stopRevision },
  { method: 'PUT', path: '/api/editor/:docId/lock', handler: setLock },
  { method: 'POST', path: '/api/editor/:docId/presence', handler: heartbeat },
];
