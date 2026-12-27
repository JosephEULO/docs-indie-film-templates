// The script beside its beats: its switch, which lines a beat has, moving pages with their beat, and two writers saving at once.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import * as SP from '../web/src/lib/screenplay.js';
import * as SS from '../web/src/lib/storyScript.js';
import { EMPTY } from '../web/src/lib/storyPlan.js';
import { makeEditor } from '../native/src/lib/editor.js';
import { makePlan } from '../native/src/lib/plan.js';

const L = (id, type, text, more = {}) => ({ id, type, text, ...more }); const known = new Set(['A', 'B', 'C']); const doc = (elements) => ({ titlePage: SP.emptyTitlePage(), elements });
const base = () => [L('a1', 'scene', 'INT. ROOF - DAY', { beat: 'A' }), L('a2', 'action', 'She counts.'), L('b1', 'action', 'June arrives.', { beat: 'B' }), L('b2', 'character', 'JUNE'), L('b3', 'dialogue', 'Hi.'), L('c1', 'scene', 'EXT. BUS STOP - NIGHT', { beat: 'C' }), L('c2', 'action', 'Rain.')];
const ids = (els) => els.map((e) => (e.added ? '+' : e.id)).join(' '); const runs = (els) => SS.runsOf(els, known).map((r) => `${r.beat}:${r.to - r.from}`).join(' ');
let w, S; const on = async (m) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, S.dana)).status, 200);
before(async () => { w = await startWorker('beatscript'); S = await seedProduction(w); }); after(async () => { await w?.dispose(); });

test('it has its own switch, off, and with it on the board can say which pages a beat has', async () => {
  const m = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((x) => x.id === 'beat_script'); assert.deepEqual([m.on, m.label], [false, 'Script beside its beats']);
  for (const x of ['editor', 'story_dept', 'story_plan']) await on(x); const id = (await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'Roof' }, S.joey)).data.id; const put = (v, elements) => w.call('PUT', `/api/editor/${id}`, { baseVersion: v, content: doc(elements) }, S.joey);
  assert.equal((await put(1, base())).status, 200); let r = (await w.call('GET', `/api/editor/${id}`, undefined, S.joey)).data; assert.equal(r.beatsOn, false); assert.equal(r.doc.content.elements[2].beat, 'B', 'what a line says is kept while the switch is off');
  await w.call('POST', `/api/projects/${S.project}/plan`, {}, S.joey); assert.equal((await w.call('GET', `/api/projects/${S.project}/plan`, undefined, S.joey)).data.scripts, null);
  await on('beat_script'); await put(2, base()); r = (await w.call('GET', `/api/editor/${id}`, undefined, S.joey)).data; assert.equal(r.beatsOn, true);
  const { scripts } = (await w.call('GET', `/api/projects/${S.project}/plan`, undefined, S.joey)).data; assert.deepEqual([scripts[0].id, scripts[0].beats.map((b) => b.id)], [id, ['A', 'B', 'C']]); assert.ok(scripts[0].beats.every((b) => b.eighths >= 1));
});
test('without the new column and switch, scripts and plans still work', async () => {
  const old = await startWorker('beatscript-old'); const O = await seedProduction(old); await old.db.prepare("delete from app_modules where id = 'beat_script'").run(); await old.db.prepare('alter table editor_docs drop column beats').run(); for (const m of ['editor', 'story_dept', 'story_plan']) await old.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, O.dana);
  const id = (await old.call('POST', `/api/projects/${O.project}/editor`, { title: 'x' }, O.joey)).data.id; assert.equal((await old.call('PUT', `/api/editor/${id}`, { baseVersion: 1, content: doc(base()) }, O.joey)).status, 200); assert.equal((await old.call('POST', `/api/projects/${O.project}/plan`, {}, O.joey)).data.scripts, null); await old.dispose();
});
test('saving tidies what a line says about beats', () => {
  const { elements } = SP.cleanDoc({ elements: [L('1', 'scene', 'x', { beat: 'A', join: '^', added: 1 }), L('2', 'action', 'x', { beat: 'A', join: 'no good', added: true }), L('3', 'action', 'x', { beat: '<b>' })] });
  assert.deepEqual(elements, [L('1', 'scene', 'x', { beat: 'A', join: '^', added: true }), L('2', 'action', 'x'), L('3', 'action', 'x')]);
});
test('a line belongs to the beat above it, and a deleted beat gives its pages to the one before', () => {
  const els = [L('0', 'action', 'FADE IN'), ...base()]; assert.equal(runs(els), ':1 A:2 B:3 C:2'); assert.equal(SS.beatAt(els, 'b3', known), 'B'); assert.equal(SS.beatAt(els, '0', known), ''); assert.equal(SS.runsOf(els, new Set(['A', 'C'])).map((r) => r.beat + (r.to - r.from)).join(), '1,A5,C2'); assert.ok(SS.lengthsOf(els, known).get('B') >= 1);
});
test('moving a beat moves its pages, gives them their heading, and moving back leaves nothing behind', () => {
  const was = base(); const now = SS.arrange(was, ['A', 'C', 'B'], known); assert.equal(ids(now), 'a1 a2 c1 c2 + b1 b2 b3'); const h = now.find((e) => e.added); assert.deepEqual([h.type, h.text, h.beat, h.join], ['scene', 'INT. ROOF - DAY', 'B', 'a2']); assert.equal(now.find((e) => e.id === 'c1').join, 'b3'); assert.equal(runs(now), 'A:2 C:2 B:4');
  assert.deepEqual(SS.arrange(now, ['A', 'B', 'C'], known), was); assert.equal(SS.arrange(was, ['A', 'B', 'C'], known), was, 'nothing to move, nothing changed');
  const read = SS.smooth(now); assert.ok(!read.some((e) => e.join || e.added)); assert.equal(read.length, now.length); const one = SS.smooth(now, 'c1'); assert.deepEqual([one.filter((e) => e.join).length, one.filter((e) => e.added).length], [1, 1]);
  const head = [L('0', 'transition', 'FADE IN:'), ...was]; assert.equal(ids(SS.arrange(head, ['C', 'A', 'B'], known)), '0 c1 c2 a1 a2 b1 b2 b3', 'what comes before the first beat stays first');
  assert.equal(ids(SS.arrange(was, ['C', 'X', 'A'], new Set([...known, 'X']))), 'c1 c2 + b1 b2 b3 a1 a2', 'a beat of another part keeps its place');
});
test('the beats can take the pages\' order instead, and beats with no pages stay put', () => {
  const plan = { ...EMPTY, beats: ['A', 'X', 'C', 'B'].map((id) => ({ id, text: id })) }; const r = SS.runsOf(base(), known); assert.equal(SS.inOrder(r, ['A', 'X', 'C', 'B']), false); assert.equal(SS.fromScript(plan, r).beats.map((b) => b.id).join(''), 'AXBC');
});
test('a beat starts at a line, with the name above when someone is speaking, and starts only once', () => {
  const els = base().map((e) => { const { beat, ...o } = e; return o; }); const one = SS.startAt(els, 'b3', 'B', known); assert.equal(one[3].beat, 'B'); const two = SS.startAt(one, 'c1', 'B', known); assert.deepEqual(two.filter((e) => e.beat).map((e) => e.id), ['c1']); assert.equal(SS.startAt(two, 'c1', 'C', known), null); assert.equal(runs(SS.letGo(two, 'B')), ':7');
});
test('a beat with no pages gets a place where the board has it', () => {
  const k = new Set([...known, 'X']); const at = (order) => { const r = SS.makeRoom(base(), 'X', order, k); return r.els.map((e) => (e.id === r.id ? '*' : e.added ? '+' : e.id)).join(' '); };
  assert.equal(at(['A', 'X', 'B', 'C']), 'a1 a2 * + b1 b2 b3 c1 c2', 'the scene it cut into goes on under its own heading'); assert.equal(at(['X', 'A', 'B', 'C']), '* a1 a2 b1 b2 b3 c1 c2'); assert.equal(at(['A', 'B', 'C', 'X']), 'a1 a2 b1 b2 b3 c1 c2 *'); assert.equal(runs(SS.makeRoom(base(), 'X', ['A', 'X', 'B', 'C'], k).els.map((e) => (e.beat === 'X' ? { ...e, beat: undefined } : e))), 'A:3 B:4 C:2');
  const blank = SS.makeRoom([L('1', 'action', '')], 'X', ['X'], k); assert.deepEqual([blank.els.length, blank.id, blank.els[0].beat, blank.els[0].type], [1, '1', 'X', 'scene']);
});
test('deleting the line a beat starts on keeps the beat', () => {
  const was = base(); const cut = (...x) => SS.keepStarts(was, was.filter((e) => !x.includes(e.id))); assert.equal(cut('b1')[2].beat, 'B'); assert.equal(runs(cut('b1', 'b2', 'b3')), 'A:2 C:2'); assert.equal(runs(cut('a1')), 'A:1 B:3 C:2');
  const next = was.flatMap((e) => (e.id === 'b1' ? [L('n1', 'action', 'New.'), L('n2', 'action', 'More.')] : [e])); assert.equal(SS.keepStarts(was, next)[2].beat, 'B', 'pasted over, it starts on the first new line');
});

const merge = (b, m, t) => SP.mergeDocs(doc(b), doc(m), doc(t));
test('a move isn\'t lost when a co-writer saved first, and what they wrote in it goes along', () => {
  const b = base(); const mine = SS.arrange(b, ['A', 'C', 'B'], known); const theirs = b.flatMap((e) => (e.id === 'b3' ? [e, L('t1', 'action', 'She waves.')] : e.id === 'a2' ? [{ ...e, text: 'She counts them.' }] : e.id === 'c2' ? [e, L('t2', 'action', 'More rain.')] : [e]));
  const r = merge(b, mine, theirs); assert.equal(ids(r.doc.elements), 'a1 a2 c1 c2 t2 + b1 b2 b3 t1'); assert.equal(r.conflicts, 0); assert.equal(r.doc.elements[1].text, 'She counts them.'); assert.equal(runs(r.doc.elements), 'A:2 C:3 B:5');
  assert.equal(ids(merge(b, theirs, mine).doc.elements), 'a1 a2 c1 c2 t2 + b1 b2 b3 t1', 'the same whoever saved first');
});
test('two people can move different beats, start different beats and keep each other\'s words', () => {
  const four = [...base(), L('d1', 'scene', 'INT. TRAIN - DAY', { beat: 'D' }), L('d2', 'action', 'Go.')]; const k = new Set([...known, 'D']); const mine = SS.arrange(four, ['B', 'A', 'C', 'D'], k); const theirs = SS.arrange(four, ['A', 'B', 'D', 'C'], k);
  assert.equal(SS.runsOf(merge(four, mine, theirs).doc.elements, k).map((r) => r.beat).join(''), 'BADC'); assert.equal(ids(merge(four, mine, mine).doc.elements), ids(mine));
  const plain = base().map(({ beat, ...e }) => e); const m = SS.startAt(plain, 'a1', 'A', known).map((e) => (e.id === 'c2' ? { ...e, text: 'Wind.' } : e)); const t = SS.startAt(SS.startAt(plain, 'c1', 'C', known), 'b1', 'A', known); const r = merge(plain, m, t);
  assert.equal(runs(r.doc.elements), 'A:5 C:2'); assert.equal(r.doc.elements[6].text, 'Wind.'); assert.equal(r.conflicts, 0); assert.equal(SP.movedLines(base(), SS.arrange(base(), ['C', 'A', 'B'], known)).size, 2, 'the fewest lines that explain it');
});

const desk = (elements, plan) => {
  let saved = null; let v = 1; const api = { get: async () => ({}), post: async () => ({}), put: async (_, b) => { if (b.baseVersion !== v) throw Object.assign(new Error('x'), { status: 409, data: { latest: { version: v, content: saved } } }); saved = SP.cleanDoc(b.content); v += 1; return { version: v, marks: [] }; } };
  const ed = makeEditor({ id: 'd', first: { doc: { version: 1, content: doc(elements) }, beatsOn: true, story: 's' }, canEdit: true, name: 'Sam', api, set: (fn, ms) => (ms < 100 ? setTimeout(fn, ms) : { fn }), clear: () => {} });
  const p = plan && makePlan({ load: async () => ({ plan }), send: async (f) => ({ plan: { ...plan, ...f, version: 2 } }), set: () => 0, clear: () => {} }); return { ed, p, saved: () => saved, other: (els) => { saved = SP.cleanDoc(doc(els)); v += 1; } };
};
test('in the editor: write a beat\'s pages, move them, take it back, and merge with a co-writer', async () => {
  const { ed, saved, other } = desk(base()); const k = new Set([...known, 'X']); ed.tie.write('X', ['A', 'B', 'X', 'C'], k); const { want, els } = ed.get(); assert.deepEqual([els.find((e) => e.id === want.id).beat, ids(els).split(' ').length], ['X', 8]); ed.type(want.id, 'INT. HALL - DAY');
  assert.equal(ed.tie.arrange(['X', 'A', 'B', 'C'], k), true); assert.equal(SS.runsOf(ed.get().els, k).map((r) => r.beat).join(''), 'XABC'); assert.equal(ed.tie.arrange(['X', 'A', 'B', 'C'], k), false); ed.undo(); assert.equal(ed.get().turned, 1, 'the board hears about it'); assert.equal(SS.runsOf(ed.get().els, k).map((r) => r.beat).join(''), 'ABXC'); ed.redo(); assert.equal(ed.get().turned, 2);
  other([...base(), L('z', 'action', 'Theirs.')]); assert.equal(await ed.flush(), false); await ed.resolve('merge'); assert.equal(SS.runsOf(saved().elements, k).map((r) => r.beat).join(''), 'XABC'); assert.equal(saved().elements.at(-1).text, 'Theirs.');
  const first = ed.get().els.find((e) => e.beat === 'B'); ed.cut(first.id); assert.ok(ed.get().els.some((e) => e.beat === 'B')); ed.undo(); assert.equal(ed.get().els.find((e) => e.beat === 'B').id, first.id); while (ed.can().undo) ed.undo(); assert.ok(!ed.get().els.some((e) => e.beat === 'X'));
});
test('a beat moved on the board says so, and a changed word doesn\'t', async () => {
  const plan = { ...EMPTY, version: 1, beats: ['A', 'B'].map((id) => ({ id, text: id, hint: '', moves: false, reveals: false })) }; const { p } = desk(base(), plan); await p.d.reload(); p.act({ beats: plan.beats.map((b) => ({ ...b, mins: 2 })) }, 'x'); assert.ok(!p.d.get().ui.moved); p.act({ beats: [...p.d.get().now.beats].reverse() }, 'x'); assert.equal(p.d.get().ui.moved, true); p.d.look({ moved: false }); p.undo(); assert.equal(p.d.get().ui.moved, true);
});
