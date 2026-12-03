// Script Editor module: runs the Worker in Miniflare with a local in-memory D1 (nothing touches Cloudflare).
// Covers the module switch, roles, optimistic saves with 409 conflicts, versions and restore, comments,
// revision marks, locked scene numbers (12A style), presence, size limits and sending scenes to Script & Breakdown.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { makeElement, numberScenes, toBreakdownScenes } from '../web/src/lib/screenplay.js';

let w, S;
const el = (type, text, extra = {}) => makeElement(type, text, extra);
const docOf = (...els) => ({ titlePage: { title: 'Static Bloom', credit: 'Written by', author: 'Joseph A. Eulo' }, elements: els });

before(async () => {
  w = await startWorker('editor');
  S = await seedProduction(w, { modules: [] });
  // teammates: Eli edits, Vic views; Kira runs her own studio and isn't on Joey's team
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park');
  S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno');
  for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) {
    const r = await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
    assert.equal(r.status, 200, JSON.stringify(r.data));
  }
  S.kira = await w.community('tok-member-kira-000000000000');
  assert.equal((await w.call('POST', '/api/studios', { name: 'Kira Films' }, S.kira)).status, 200);
});
after(async () => { await w?.dispose(); });

test('the module starts off: every route answers module_off until it is switched on', async () => {
  const r = await w.call('GET', `/api/projects/${S.project}/editor`, undefined, S.joey);
  assert.equal(r.status, 403);
  assert.equal(r.data.code, 'module_off');
  const c = await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'X' }, S.joey);
  assert.equal(c.data.code, 'module_off');
  const mods = await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey);
  assert.equal(mods.data.modules.find((m) => m.id === 'editor').on, false);
  assert.equal((await w.call('PUT', '/api/admin/modules/editor', { enabled: true }, S.dana)).status, 200);
  const ok = await w.call('GET', `/api/projects/${S.project}/editor`, undefined, S.joey);
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.deepEqual(ok.data.docs, []);
  assert.equal(ok.data.scriptOn, true);
});

test('create, read, save; a stale save gets 409 with the latest copy; roles and studio privacy hold', async () => {
  const c = await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'Static Bloom', source: 'blank' }, S.eli);
  assert.equal(c.status, 200, JSON.stringify(c.data));
  S.doc = c.data.id;
  const g = await w.call('GET', `/api/editor/${S.doc}`, undefined, S.vic);
  assert.equal(g.status, 200);
  assert.equal(g.data.doc.version, 1);
  assert.equal(g.data.doc.content.elements.length, 1);
  assert.equal(g.data.doc.content.titlePage.title, 'Static Bloom');

  S.scenes = numberScenes([el('scene', 'EXT. ROOFTOP - DUSK'), el('action', 'Rhea and Cal watch the city.'), el('character', 'RHEA'), el('dialogue', 'Beautiful.'),
    el('scene', 'INT. DINER - NIGHT'), el('character', 'COOK'), el('dialogue', 'More coffee?'), el('scene', 'EXT. BUS STOP - NIGHT'), el('action', 'Nobody comes.')]);
  const s1 = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: 1, content: docOf(...S.scenes), autosave: true }, S.eli);
  assert.equal(s1.status, 200, JSON.stringify(s1.data));
  assert.equal(s1.data.version, 2);
  assert.ok(s1.data.marks.some(([id, n]) => id === S.scenes[4].id && n === '2'));

  // Joey saves from version 2; Eli, still on version 1, gets a 409 with Joey's copy
  const edited = S.scenes.map((e, i) => (i === 1 ? { ...e, text: 'Joey changed this.' } : e));
  assert.equal((await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: 2, content: docOf(...edited) }, S.joey)).status, 200);
  const stale = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: 2, content: docOf(...S.scenes) }, S.eli);
  assert.equal(stale.status, 409);
  assert.equal(stale.data.code, 'conflict');
  assert.equal(stale.data.latest.version, 3);
  assert.equal(stale.data.latest.updatedByName, 'Joseph A. Eulo');
  assert.equal(stale.data.latest.content.elements[1].text, 'Joey changed this.');
  // Eli merges and saves on top of version 3, saying how it was resolved
  const merged = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: 3, content: docOf(...edited, el('action', 'Eli added this.')), resolved: 'merged' }, S.eli);
  assert.equal(merged.status, 200);
  assert.equal(merged.data.version, 4);

  // viewers read but can't write or comment; another studio's member can't even see it
  const v = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: 4, content: docOf(...S.scenes) }, S.vic);
  assert.equal(v.status, 403);
  assert.equal((await w.call('POST', `/api/editor/${S.doc}/comments`, { elementId: S.scenes[0].id, body: 'Hi' }, S.vic)).status, 403);
  assert.equal((await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'Nope' }, S.vic)).status, 403);
  assert.equal((await w.call('GET', `/api/editor/${S.doc}`, undefined, S.kira)).status, 404);
  assert.equal((await w.call('GET', `/api/projects/${S.project}/editor`, undefined, S.kira)).status, 404);
  assert.equal((await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: 4, content: docOf(...S.scenes) }, S.kira)).status, 404);
  // missing base version and oversize saves are refused
  assert.equal((await w.call('PUT', `/api/editor/${S.doc}`, { content: docOf(...S.scenes) }, S.eli)).status, 400);
  const huge = docOf(...Array.from({ length: 480 }, () => el('action', 'x'.repeat(4000))));
  const big = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: 4, content: huge }, S.eli);
  assert.equal(big.status, 413);
  assert.match(big.data.error, /too big/);
  const list = await w.call('GET', `/api/projects/${S.project}/editor`, undefined, S.vic);
  assert.equal(list.data.docs.length, 1);
  assert.equal(list.data.docs[0].sceneCount, 3);
  assert.ok(list.data.docs[0].pageCount >= 1);
});

test('versions: named snapshots, automatic snapshots every 10 saves, restore by producers only', async () => {
  const named = await w.call('POST', `/api/editor/${S.doc}/versions`, { label: 'Table read draft' }, S.eli);
  assert.equal(named.status, 200, JSON.stringify(named.data));
  let doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  let version = doc.version;
  let content = doc.content;
  for (let i = 0; i < 10; i++) {
    content = { ...content, elements: content.elements.map((e, k) => (k === 1 ? { ...e, text: `Take ${i}` } : e)) };
    const r = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: version, content, autosave: true }, S.eli);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    version = r.data.version;
  }
  const vs = await w.call('GET', `/api/editor/${S.doc}/versions`, undefined, S.vic);
  assert.equal(vs.status, 200);
  const kinds = vs.data.versions.map((v) => v.kind);
  assert.ok(kinds.includes('created') && kinds.includes('manual') && kinds.includes('auto'));
  const tableRead = vs.data.versions.find((v) => v.label === 'Table read draft');
  const peek = await w.call('GET', `/api/editor/versions/${tableRead.id}`, undefined, S.vic);
  assert.equal(peek.data.version.content.elements[1].text, 'Joey changed this.');
  assert.equal((await w.call('POST', `/api/editor/versions/${tableRead.id}/restore`, {}, S.eli)).status, 403, 'editors cannot restore');
  const before = vs.data.versions.length;
  const r = await w.call('POST', `/api/editor/versions/${tableRead.id}/restore`, {}, S.joey);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.version, version + 1, 'restoring makes a new version');
  doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  assert.equal(doc.content.elements[1].text, 'Joey changed this.');
  const after = (await w.call('GET', `/api/editor/${S.doc}/versions`, undefined, S.eli)).data.versions;
  assert.equal(after.length, before + 1, 'history is kept, plus a snapshot from just before the restore');
  assert.match(after[0].label, /^Before restoring "Table read draft"/);
});

test('comments: add, reply, resolve; authors shown; only the author or a producer deletes', async () => {
  const doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  const line = doc.content.elements[3];
  const a = await w.call('POST', `/api/editor/${S.doc}/comments`, { elementId: line.id, body: 'Should this be sharper?', quote: line.text }, S.eli);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(a.data.comment.author_name, 'Eli Park');
  const reply = await w.call('POST', `/api/editor/${S.doc}/comments`, { parentId: a.data.comment.id, body: 'Agreed, let\'s cut it.' }, S.joey);
  assert.equal(reply.data.comment.parent_id, a.data.comment.id);
  assert.equal(reply.data.comment.element_id, line.id);
  assert.equal((await w.call('POST', `/api/editor/${S.doc}/comments`, { elementId: line.id, body: '  ' }, S.eli)).status, 400);
  assert.equal((await w.call('PATCH', `/api/editor/comments/${reply.data.comment.id}`, { resolved: true }, S.eli)).status, 200);
  const list = (await w.call('GET', `/api/editor/${S.doc}/comments`, undefined, S.vic)).data.comments;
  assert.equal(list.length, 2);
  const root = list.find((c) => c.id === a.data.comment.id);
  assert.ok(root.resolved_at, 'resolving a reply resolves its thread');
  assert.equal(root.resolved_by_name, 'Eli Park');
  assert.equal((await w.call('DELETE', `/api/editor/comments/${reply.data.comment.id}`, undefined, S.eli)).status, 403, 'not the author, not a producer');
  assert.equal((await w.call('DELETE', `/api/editor/comments/${reply.data.comment.id}`, undefined, S.joey)).status, 200);
  assert.equal((await w.call('GET', `/api/editor/${S.doc}`, undefined, S.vic)).data.comments.length, 1);
});

test('revisions: producers start a color; changed lines get that mark; editors cannot start one', async () => {
  assert.equal((await w.call('POST', `/api/editor/${S.doc}/revisions`, {}, S.eli)).status, 403);
  const r = await w.call('POST', `/api/editor/${S.doc}/revisions`, {}, S.joey);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.name, 'Blue');
  let doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  assert.equal(doc.revision.current, 'Blue');
  const content = { ...doc.content, elements: doc.content.elements.map((e, i) => (i === 3 ? { ...e, text: 'Sharper line.' } : e)) };
  content.elements.splice(4, 0, el('action', 'A new beat.'));
  const s = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: doc.version, content }, S.eli);
  assert.equal(s.status, 200);
  doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  const marked = doc.content.elements.filter((e) => e.revision);
  assert.deepEqual(marked.map((e) => [e.text, e.revision]), [['Sharper line.', 'Blue'], ['A new beat.', 'Blue']]);
  // a browser can't mark lines itself
  const fake = { ...doc.content, elements: doc.content.elements.map((e, i) => (i === 0 ? { ...e, revision: 'Cherry' } : e)) };
  await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: doc.version, content: fake }, S.eli);
  doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  assert.equal(doc.content.elements[0].revision, undefined);
  // the next set is Pink; stopping ends marking
  const p = await w.call('POST', `/api/editor/${S.doc}/revisions`, {}, S.joey);
  assert.equal(p.data.name, 'Pink');
  assert.equal((await w.call('DELETE', `/api/editor/${S.doc}/revisions`, undefined, S.joey)).status, 200);
  doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  assert.equal(doc.revision.active, false);
  assert.deepEqual(doc.revision.sets.map((x) => x.name), ['Blue', 'Pink']);
});

test('locked scene numbers: a new scene between 1 and 2 becomes 1A; deleting one leaves OMITTED', async () => {
  assert.equal((await w.call('PUT', `/api/editor/${S.doc}/lock`, { locked: true }, S.eli)).status, 403);
  const l = await w.call('PUT', `/api/editor/${S.doc}/lock`, { locked: true }, S.joey);
  assert.equal(l.status, 200, JSON.stringify(l.data));
  let doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  assert.equal(doc.scenesLocked, true);
  const firstDiner = doc.content.elements.findIndex((e) => e.text === 'INT. DINER - NIGHT');
  const content = { ...doc.content, elements: doc.content.elements.slice() };
  content.elements.splice(firstDiner, 0, el('scene', 'EXT. ALLEY - NIGHT'), el('action', 'A cat knocks over a can.'));
  const s = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: doc.version, content }, S.eli);
  assert.equal(s.status, 200);
  doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  const nums = () => doc.content.elements.filter((e) => e.type === 'scene').map((e) => (e.omitted ? `${e.sceneNumber} OMITTED` : `${e.sceneNumber} ${e.text}`));
  assert.deepEqual(nums(), ['1 EXT. ROOFTOP - DUSK', '1A EXT. ALLEY - NIGHT', '2 INT. DINER - NIGHT', '3 EXT. BUS STOP - NIGHT']);
  // delete scene 2's heading: it comes back as "2 OMITTED", sent back in the answer so the screen can show it
  const without = { ...doc.content, elements: doc.content.elements.filter((e) => e.text !== 'INT. DINER - NIGHT') };
  const d = await w.call('PUT', `/api/editor/${S.doc}`, { baseVersion: doc.version, content: without }, S.eli);
  assert.equal(d.status, 200);
  assert.ok(d.data.content, 'the shape changed, so the full content comes back');
  doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  assert.deepEqual(nums(), ['1 EXT. ROOFTOP - DUSK', '1A EXT. ALLEY - NIGHT', '2 OMITTED', '3 EXT. BUS STOP - NIGHT']);
  // unlocking renumbers and drops OMITTED
  await w.call('PUT', `/api/editor/${S.doc}/lock`, { locked: false }, S.joey);
  doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  assert.deepEqual(nums(), ['1 EXT. ROOFTOP - DUSK', '2 EXT. ALLEY - NIGHT', '3 EXT. BUS STOP - NIGHT']);
  await w.call('PUT', `/api/editor/${S.doc}/lock`, { locked: true }, S.joey);
});

test('presence: who else has the script open, and who is typing', async () => {
  await w.call('POST', `/api/editor/${S.doc}/presence`, { editing: true }, S.eli);
  const v = await w.call('POST', `/api/editor/${S.doc}/presence`, { editing: false }, S.vic);
  assert.equal(v.status, 200);
  assert.deepEqual(v.data.others.map((o) => [o.name, o.editing]), [['Eli Park', true]]);
  assert.equal(typeof v.data.version, 'number');
  const e = await w.call('POST', `/api/editor/${S.doc}/presence`, { editing: true }, S.eli);
  assert.deepEqual(e.data.others.map((o) => o.name), ['Vic Moreno']);
  await w.call('POST', `/api/editor/${S.doc}/presence`, { leaving: true }, S.vic);
  assert.deepEqual((await w.call('POST', `/api/editor/${S.doc}/presence`, {}, S.eli)).data.others, []);
  assert.equal((await w.call('POST', `/api/editor/${S.doc}/presence`, {}, S.kira)).status, 404);
});

test('send to Script & Breakdown: the scenes array imports and tags carry over by number', async () => {
  const doc = (await w.call('GET', `/api/editor/${S.doc}`, undefined, S.eli)).data.doc;
  const scenes = toBreakdownScenes(doc.content, doc.scenesLocked);
  assert.deepEqual(scenes.map((s) => s.number), ['1', '2', '3'], 'renumbered by the unlock in the last test');
  const r = await w.call('POST', `/api/projects/${S.project}/script`, { filename: 'Static Bloom (Script Editor)', format: 'script editor', pageCount: doc.pageCount, scenes }, S.eli);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.scenes, 3);
  const got = (await w.call('GET', `/api/projects/${S.project}/script`, undefined, S.eli)).data;
  assert.deepEqual(got.scenes.map((s) => s.number), ['1', '2', '3']);
  assert.ok(got.scenes[0].items.some((i) => i.category === 'cast' && i.label === 'RHEA'));
  const tag = await w.call('POST', `/api/scenes/${got.scenes[1].id}/items`, { category: 'props', label: 'Trash can' }, S.eli);
  assert.equal(tag.status, 200);
  await w.call('POST', `/api/projects/${S.project}/script`, { filename: 'again', format: 'script editor', scenes }, S.eli);
  const again = (await w.call('GET', `/api/projects/${S.project}/script`, undefined, S.eli)).data;
  assert.ok(again.scenes[1].items.some((i) => i.label === 'Trash can'), 'the tag stayed with scene 2');
  const list = await w.call('GET', `/api/projects/${S.project}/editor`, undefined, S.eli);
  assert.equal(list.data.scriptScenes, 3);
});

test('renaming, archiving, and the activity log (admin_ prefix for Super Admins)', async () => {
  assert.equal((await w.call('PATCH', `/api/editor/${S.doc}`, { title: 'Static Bloom v2' }, S.eli)).status, 200);
  const extra = await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'Admin test' }, S.dana);
  assert.equal(extra.status, 200);
  assert.equal((await w.call('DELETE', `/api/editor/${extra.data.id}`, undefined, S.eli)).status, 403);
  assert.equal((await w.call('DELETE', `/api/editor/${extra.data.id}`, undefined, S.joey)).status, 200);
  assert.equal((await w.call('GET', `/api/editor/${extra.data.id}`, undefined, S.joey)).status, 404);
  const log = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity.map((a) => a.action);
  for (const a of ['editor_script_created', 'admin_editor_script_created', 'editor_script_renamed', 'editor_script_archived', 'editor_version_saved', 'editor_version_restored',
    'editor_comment_added', 'editor_comment_resolved', 'editor_revisions_started', 'editor_revisions_stopped', 'editor_scenes_locked', 'editor_scenes_unlocked', 'editor_merged_saves']) {
    assert.ok(log.includes(a), `logged ${a}`);
  }
  const list = await w.call('GET', `/api/projects/${S.project}/editor`, undefined, S.joey);
  assert.deepEqual(list.data.docs.map((d) => d.title), ['Static Bloom v2']);
});
