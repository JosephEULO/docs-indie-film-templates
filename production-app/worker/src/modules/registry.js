// Protecting a script (module 'script_registry'), the step after the lock: a table read, a dated certificate in the ifc script registry
// with a registration number, a time stamp in Bitcoin's public record, and the walk through the US Copyright Office's own registration.
// Each one is filed in the Chain of Title as it happens.
// A script written here is registered as the exact file it's downloaded as, kept with the registration so it can always be checked. One
// written somewhere else never leaves the person's own phone or computer: only its fingerprint, name and size come here. That kind costs
// extra, and there's no way to pay in the app yet, so it waits until a Super Admin says it's settled.
import { json, readJson, HttpError, newId, nowIso, parseJson, cleanText, underLimit } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement, ROLE_RANK } from '../access.js';
import { appLink } from '../mail.js';
import { docCtx, act, isWriter, writerOf } from './editor.js';
import { readProof, stamp, standing, upgrade, writeProof } from '../ots.js';
import { fingerprintOf, fromHex } from '../../../web/src/lib/sha256.js';
import { cleanCopyright, cleanRead, cleanWriters, isFingerprint, NO_COPYRIGHT, numberOf, REGISTRY } from '../../../web/src/lib/registry.js';
import { blankDoc, fileBase, toFountain } from '../../../web/src/lib/screenplay.js';

const AT_ONCE = 20; const LOOK_AGAIN = 10 * 60e3;
const said = (fn) => { try { return fn(); } catch (e) { throw new HttpError(400, 'bad_request', e.message); } };
const to64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const from64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
async function ctxFor(env, actor, projectId, need = 'viewer') { const ctx = await needProject(env, actor, projectId, need); await needModule(env, 'script_registry', ctx.project.id); return ctx; }
async function rowFor(env, actor, id, need = 'viewer') {
  const row = await env.DB.prepare('select * from script_registrations where id = ?1').bind(id).first(); if (!row) throw new HttpError(404, 'not_found', 'That registration isn\'t here any more.');
  return { row, ...(await ctxFor(env, actor, row.project_id, need)) };
}

// --- what the page shows ----------------------------------------------------------------------------------------------------------
const draftOf = (doc) => { if (!doc.locked_at) return ''; const sets = parseJson(doc.revision_sets, []); return sets.length ? sets.at(-1).name : 'White'; };
const cardOf = (r) => ({
  id: r.id, number: r.status === 'registered' ? numberOf(r.number, r.registered_at) : '', docId: r.doc_id, title: r.title, writers: r.writers, draft: r.draft, source: r.source, status: r.status, fingerprint: r.fingerprint, fileName: r.file_name, size: r.size,
  by: r.by_name || '', askedAt: r.asked_at, registeredAt: r.registered_at, stamp: r.stamp_state, block: r.stamp_block, checkedAt: r.stamp_checked_at, mine: false,
});
const LIST = `select r.number, r.id, r.doc_id, r.title, r.writers, r.draft, r.source, r.status, r.fingerprint, r.file_name, r.size, r.by_user, r.asked_at, r.registered_at, r.stamp_state, r.stamp_block, r.stamp_checked_at,
  coalesce(nullif(u.name, ''), u.email) as by_name from script_registrations r left join users u on u.id = r.by_user`;
const readCard = (r) => ({ id: r.id, heldOn: r.held_on, place: r.place, readers: r.readers, notes: r.notes });

/** Why a script can't be registered yet, in one sentence, or nothing when it can. */
function holds(doc, lockOn, mine, writer) {
  if (!mine) return writer ? `Only the writer registers a script, and that's ${writer.name}.` : 'Only the writer registers a script. A producer can say who that is.';
  if (lockOn && !doc.locked_at) return 'Lock the script first, so what you register is the finished draft.';
  if (lockOn && doc.revision_active === 1) return `Finish the ${String(parseJson(doc.revision_sets, []).at(-1)?.name ?? 'colored').toLowerCase()} pages first, then register the new draft.`;
  return '';
}
async function answer(env, { project, role, asAdmin }, actor) {
  const id = project.id; const rank = asAdmin ? 9 : ROLE_RANK[role]; const canEdit = rank >= ROLE_RANK.editor; const all = (sql) => env.DB.prepare(sql).bind(id).all().then((r) => r.results);
  const [rows, reads, copy, editorOn, lockOn] = await Promise.all([
    all(`${LIST} where r.project_id = ?1 order by r.number desc`), all('select * from table_reads where project_id = ?1 order by held_on, created_at'),
    env.DB.prepare('select data from script_copyrights where project_id = ?1').bind(id).first(), moduleOn(env, 'editor', id), moduleOn(env, 'review_lock', id),
  ]);
  const docs = editorOn ? await all('select id, project_id, title, writer_id, created_by, locked_at, revision_sets, revision_active, scene_count from editor_docs where project_id = ?1 and archived_at is null order by created_at') : [];
  const scripts = await Promise.all(docs.map(async (d) => { const writer = await writerOf(env, d); return { id: d.id, title: d.title, writer: writer?.name ?? '', draft: draftOf(d), locked: Boolean(d.locked_at), scenes: d.scene_count, why: canEdit ? holds(d, lockOn, isWriter({ doc: d, asAdmin }, actor), writer) : 'You can read this project, but not change it.' }; }));
  return json({ registrations: rows.map((r) => ({ ...cardOf(r), mine: r.by_user === actor.id })), reads: reads.map(readCard), copyright: { ...NO_COPYRIGHT, ...parseJson(copy?.data, {}) }, scripts, lockOn, canEdit, canSettle: Boolean(asAdmin) });
}
async function getRegistry({ env, actor, params }) { return answer(env, await ctxFor(env, actor, params.id), actor); }

// --- the time stamp ---------------------------------------------------------------------------------------------------------------
/** Sends a new stamp, or asks for the rest of one that's on its way. It never fails for the person waiting: the state says where it stands. */
async function workStamp(env, row, wait = 6000) {
  const at = nowIso(); let { stamp_state: state, stamp: proof, stamp_block: block } = row;
  try {
    if (!proof) { const p = await stamp(fromHex(row.fingerprint), { wait }); if (p) { proof = to64(writeProof(p)); state = 'sent'; } }
    else if (state !== 'done') { const p = readProof(from64(proof)); if (await upgrade(p, { wait })) proof = to64(writeProof(p)); const { blocks } = standing(p); if (blocks.length) { state = 'done'; block = blocks[0]; } }
  } catch (e) { console.log(JSON.stringify({ where: 'stamp', error: String(e?.message || e).slice(0, 200) })); }
  await env.DB.prepare('update script_registrations set stamp_state = ?2, stamp = ?3, stamp_block = ?4, stamp_checked_at = ?5 where id = ?1').bind(row.id, state, proof ?? null, block ?? null, at).run();
}
/** The daily run: sends stamps that couldn't go out and finishes the ones on their way. Nothing happens while the module is off. */
export async function runStamps(env) {
  if (!(await moduleOn(env, 'script_registry'))) return;
  const { results } = await env.DB.prepare(`select * from script_registrations where status = 'registered' and stamp_state != 'done' order by coalesce(stamp_checked_at, '') limit ?1`).bind(AT_ONCE).all();
  for (const row of results) await workStamp(env, row);
}
async function checkStamp({ env, actor, params }) {
  const ctx = await rowFor(env, actor, params.id); const { row } = ctx;
  if (row.status !== 'registered') return json({ error: 'It gets its time stamp when it\'s registered.' }, 409);
  if (row.stamp_state !== 'done' && !(row.stamp_checked_at && Date.now() - Date.parse(row.stamp_checked_at) < LOOK_AGAIN && row.stamp_state === 'sent')) {
    if (!(await underLimit(env, 'stamp', actor.id, 30, 100))) return json({ error: 'That\'s a lot of tries. The app looks again by itself every day.' }, 429);
    await workStamp(env, row);
  }
  return answer(env, ctx, actor);
}

// --- registering ------------------------------------------------------------------------------------------------------------------
const FIELDS = 'id, project_id, doc_id, title, writers, draft, source, status, fingerprint, file_name, size, copy, by_user, registered_at';
const insert = (env, r) => env.DB.prepare(`insert into script_registrations (${FIELDS}) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`)
  .bind(r.id, r.project_id, r.doc_id, r.title, r.writers, r.draft, r.source, r.status, r.fingerprint, r.file_name, r.size, r.copy, r.by_user, r.registered_at);
/** The Chain of Title keeps its own line for each registration, whether or not that part of the app is on yet. */
async function file(env, actor, { project, asAdmin }, id) {
  const r = await env.DB.prepare('select * from script_registrations where id = ?1').bind(id).first(); const number = numberOf(r.number, r.registered_at);
  await env.DB.batch([
    env.DB.prepare(`insert into cot_items (id, project_id, category, title, party, status, signed_on, link, note, created_by) values (?1, ?2, 'script', ?3, ?4, 'received', ?5, ?6, ?7, ?8)`)
      .bind(newId(), project.id, `${REGISTRY}: ${r.title}${r.draft ? `, ${r.draft} draft` : ''}`.slice(0, 200), r.writers, r.registered_at.slice(0, 10), appLink(env, `/project/${project.id}/registry`), `Registration ${number}. File fingerprint (SHA-256): ${r.fingerprint}. This isn't a US copyright registration.`, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'script_registered'), detail: { title: r.title, number } }),
  ]);
  await workStamp(env, r, 4000);
}
const already = (row) => json({ error: row.status === 'registered' ? `This exact file is already registered, as ${numberOf(row.number, row.registered_at)}.` : 'This exact file is already waiting to be registered.', code: 'already' }, 409);
const same = (env, projectId, print) => env.DB.prepare('select number, status, registered_at from script_registrations where project_id = ?1 and fingerprint = ?2').bind(projectId, print).first();
async function put(env, r) {
  const has = await same(env, r.project_id, r.fingerprint); if (has) return already(has);
  try { await insert(env, r).run(); return null; } catch (e) { const now = await same(env, r.project_id, r.fingerprint); if (now) return already(now); throw e; }   // two taps at once
}
const sureOf = (b) => { if (b.sure !== true) throw new HttpError(400, 'not_sure', 'Tick that you wrote it, or that the writers asked you to register it.'); };

async function register({ env, request, actor, params }) {
  const b = await readJson(request); const ctx = await docCtx(env, actor, String(b.docId ?? ''), 'editor'); const { doc, project } = ctx;
  if (project.id !== params.id) throw new HttpError(404, 'not_found', 'That script isn\'t in this project.'); await needModule(env, 'script_registry', project.id);
  const why = holds(doc, await moduleOn(env, 'review_lock', project.id), isWriter(ctx, actor), await writerOf(env, doc)); if (why) return json({ error: why, code: 'not_ready' }, 409);
  sureOf(b); const writers = said(() => cleanWriters(b.writers)); const content = parseJson(doc.content, blankDoc());
  if (!content.elements.some((e) => e.type === 'scene' && !e.omitted)) return json({ error: 'There are no scenes to register yet.' }, 400);
  const copy = toFountain(content); const bytes = new TextEncoder().encode(copy); const draft = draftOf(doc); const id = newId();
  const no = await put(env, { id, project_id: project.id, doc_id: doc.id, title: doc.title, writers, draft, source: 'app', status: 'registered', fingerprint: fingerprintOf(bytes), file_name: `${fileBase(doc.title)}${draft ? `-${draft.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''}.txt`, size: bytes.length, copy, by_user: actor.id, registered_at: nowIso() });
  if (no) return no; await file(env, actor, ctx, id); return answer(env, ctx, actor);
}
/** A script written somewhere else. The file stays with them: this is told its fingerprint, and it waits until it's paid for. */
async function registerOutside({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'editor'); const { project, asAdmin } = ctx; const b = await readJson(request); sureOf(b);
  const title = cleanText(b.title, 200); if (!title) return json({ error: 'Put in the script\'s title.' }, 400); const writers = said(() => cleanWriters(b.writers));
  if (!isFingerprint(b.fingerprint)) return json({ error: 'The file\'s fingerprint didn\'t come through. Pick the file again.' }, 400);
  const size = Number.isSafeInteger(b.size) && b.size > 0 ? b.size : 0; if (!size) return json({ error: 'That file is empty.' }, 400);
  if (!(await underLimit(env, 'register', actor.id, 20, 60))) return json({ error: 'That\'s a lot of scripts in one go. Try again in an hour.' }, 429);
  const no = await put(env, { id: newId(), project_id: project.id, doc_id: null, title, writers, draft: '', source: 'outside', status: 'waiting', fingerprint: b.fingerprint, file_name: cleanText(b.fileName, 200) || 'script', size, copy: null, by_user: actor.id, registered_at: null });
  if (no) return no;
  await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'script_registry_asked'), detail: { title } }).run(); return answer(env, ctx, actor);
}
/** A Super Admin says it's paid for, and it's registered as of now. */
async function settle({ env, actor, params }) {
  const ctx = await rowFor(env, actor, params.id); if (!ctx.asAdmin) throw new HttpError(403, 'not_allowed', 'Only a Super Admin can say it\'s paid for.');
  const done = await env.DB.prepare(`update script_registrations set status = 'registered', registered_at = ?2 where id = ?1 and status = 'waiting'`).bind(ctx.row.id, nowIso()).run();
  if (done.meta.changes) await file(env, actor, ctx, ctx.row.id); return answer(env, ctx, actor);
}
/** Only one that's still waiting can be taken back. A registration stays, or its number would mean nothing. */
async function takeBack({ env, actor, params }) {
  const ctx = await rowFor(env, actor, params.id, 'editor'); const { row, asAdmin, role } = ctx;
  if (row.status !== 'waiting') return json({ error: 'It\'s registered, so it stays in the registry.' }, 409);
  if (!asAdmin && row.by_user !== actor.id && ROLE_RANK[role] < ROLE_RANK.producer) throw new HttpError(403, 'not_allowed', 'Only whoever asked for it, or a producer, can take it back.');
  await env.DB.prepare(`delete from script_registrations where id = ?1 and status = 'waiting'`).bind(row.id).run(); return answer(env, ctx, actor);
}

const attach = (body, name, type) => new Response(body, { headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name.replace(/[^\w. -]+/g, '_')}"`, 'Cache-Control': 'no-store' } });
/** The registered file, byte for byte. */
async function getCopy({ env, actor, params }) {
  const { row } = await rowFor(env, actor, params.id); if (row.copy === null) return json({ error: 'This one was written outside the app, so only you have the file.' }, 404);
  return attach(row.copy, row.file_name, 'text/plain; charset=utf-8');
}
/** The proof file anyone can check at opentimestamps.org, together with the registered file. */
async function getProof({ env, actor, params }) {
  const { row } = await rowFor(env, actor, params.id); if (!row.stamp) return json({ error: 'There\'s no proof yet. The time stamp hasn\'t gone out.' }, 404);
  return attach(from64(row.stamp), `${row.file_name}.ots`, 'application/octet-stream');
}

// --- the table read ---------------------------------------------------------------------------------------------------------------
async function saveRead({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'editor'); const { project, asAdmin } = ctx; const b = await readJson(request); const r = said(() => cleanRead(b));
  if (params.rid) {
    const done = await env.DB.prepare('update table_reads set held_on = ?3, place = ?4, readers = ?5, notes = ?6 where id = ?1 and project_id = ?2').bind(params.rid, project.id, r.heldOn, r.place, r.readers, r.notes).run();
    if (!done.meta.changes) return json({ error: 'That table read isn\'t here any more.' }, 404);
  } else {
    if (!(await underLimit(env, 'table_read', actor.id, 60, 200))) return json({ error: 'That\'s a lot of table reads in one go. Try again in an hour.' }, 429);
    await env.DB.batch([
      env.DB.prepare('insert into table_reads (id, project_id, held_on, place, readers, notes, created_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(newId(), project.id, r.heldOn, r.place, r.readers, r.notes, actor.id),
      logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'table_read_added'), detail: { date: r.heldOn } }),
    ]);
  }
  return answer(env, ctx, actor);
}
async function dropRead({ env, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'editor'); await env.DB.prepare('delete from table_reads where id = ?1 and project_id = ?2').bind(params.rid, ctx.project.id).run(); return answer(env, ctx, actor);
}

// --- the US Copyright Office ------------------------------------------------------------------------------------------------------
/** Keeps where their own registration stands, and its line in the Chain of Title. The form, the promise on it and the fee are theirs. */
async function saveCopyright({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'editor'); const { project, asAdmin } = ctx; const was = await env.DB.prepare('select * from script_copyrights where project_id = ?1').bind(project.id).first();
  const before = { ...NO_COPYRIGHT, ...parseJson(was?.data, {}) }; const b = await readJson(request); const now = said(() => cleanCopyright(b, before));
  const line = was?.item_id ? await env.DB.prepare('select id from cot_items where id = ?1').bind(was.item_id).first() : null; const item = line?.id ?? (now.status === 'none' ? null : newId()); const batch = [];
  const title = `US copyright registration: ${project.title}`.slice(0, 200); const cot = now.status === 'registered' ? ['received', now.registeredOn, `Registration number ${now.regNumber}.`] : now.status === 'applied' ? ['requested', now.appliedOn, now.caseNumber ? `Case number ${now.caseNumber}.` : ''] : ['needed', null, ''];
  if (line) batch.push(env.DB.prepare('update cot_items set status = ?2, signed_on = ?3, note = ?4, updated_at = ?5 where id = ?1').bind(line.id, ...cot, nowIso()));
  else if (item) batch.push(env.DB.prepare(`insert into cot_items (id, project_id, category, title, party, status, signed_on, note, created_by) values (?1, ?2, 'script', ?3, 'US Copyright Office', ?4, ?5, ?6, ?7)`).bind(item, project.id, title, ...cot, actor.id));
  batch.push(env.DB.prepare('insert into script_copyrights (project_id, data, item_id, updated_by, updated_at) values (?1, ?2, ?3, ?4, ?5) on conflict (project_id) do update set data = excluded.data, item_id = excluded.item_id, updated_by = excluded.updated_by, updated_at = excluded.updated_at')
    .bind(project.id, JSON.stringify(now), item, actor.id, nowIso()));
  if (now.status !== before.status && now.status !== 'none') batch.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, now.status === 'applied' ? 'copyright_applied' : 'copyright_registered'), detail: {} }));
  await env.DB.batch(batch); return answer(env, ctx, actor);
}

export const registryRoutes = [
  { method: 'GET', path: '/api/projects/:id/registry', handler: getRegistry },
  { method: 'POST', path: '/api/projects/:id/registry', handler: register },
  { method: 'POST', path: '/api/projects/:id/registry/outside', handler: registerOutside },
  { method: 'POST', path: '/api/projects/:id/table-reads', handler: saveRead },
  { method: 'PUT', path: '/api/projects/:id/table-reads/:rid', handler: saveRead },
  { method: 'DELETE', path: '/api/projects/:id/table-reads/:rid', handler: dropRead },
  { method: 'PUT', path: '/api/projects/:id/copyright', handler: saveCopyright },
  { method: 'POST', path: '/api/registrations/:id/stamp', handler: checkStamp },
  { method: 'POST', path: '/api/registrations/:id/paid', handler: settle },
  { method: 'DELETE', path: '/api/registrations/:id', handler: takeBack },
  { method: 'GET', path: '/api/registrations/:id/file', handler: getCopy },
  { method: 'GET', path: '/api/registrations/:id/proof', handler: getProof },
];
