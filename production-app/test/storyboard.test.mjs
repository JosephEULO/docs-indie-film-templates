// Story board, timeline and character bible: its switch and what it needs, saving, and the rules the board and timeline draw from.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import * as B from '../web/src/lib/storyBoard.js';
import { cleanPlan, EMPTY, listed, mergePlans, same, stepsOf, tooLong } from '../web/src/lib/storyPlan.js';
import { makePlan, shift } from '../native/src/lib/plan.js';
import { gridOf, lineAt, slotAt } from '../native/src/lib/board.js';
import { openScreens } from '../native/src/lib/screens.js';

const beat = (id, more = {}) => ({ id, text: id.toUpperCase(), hint: '', moves: false, reveals: false, ...more });
const plan = (more = {}) => ({ ...EMPTY, ...more }); const run = (p, c) => ({ ...p, ...c }); const ids = (l) => l.map((x) => x.id).join('');
let w, S;
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const read = async (id, who = S.eli) => (await w.call('GET', `/api/story/${id}/plan`, undefined, who)).data; const save = (id, b, who = S.eli) => w.call('PATCH', `/api/story/${id}/plan`, b, who);

before(async () => {
  w = await startWorker('storyboard'); S = await seedProduction(w); S.eli = await w.emailSignIn('eli@example.com', 'Eli Park');
  await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'eli@example.com', role: 'editor' }, S.joey); await on('story_dept'); await on('story_plan');
  S.idea = (await w.call('POST', `/api/studios/${S.studio}/story`, { title: 'Night Ferry' }, S.eli)).data.id;
});
after(async () => { await w?.dispose(); });

test('the board has its own switch, off, and it needs the plan', async () => {
  const m = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((x) => x.id === 'story_board'); assert.deepEqual([m.on, m.label], [false, 'Story board, timeline and characters']);
  assert.equal((await read(S.idea)).boardOn, false); assert.equal((await save(S.idea, { stories: [{ id: 'a' }], baseVersion: 0 })).data.code, 'module_off'); assert.equal((await save(S.idea, { beats: [beat('a')], baseVersion: 0 })).status, 200, 'the beats belong to the plan too');
  await on('story_board'); assert.equal((await read(S.idea)).boardOn, true);
  const mods = (o) => Object.entries(o).map(([id, v]) => ({ id, on: v })); assert.ok(openScreens(mods({ story_dept: true, story_plan: true, story_board: true }), false).includes('board')); assert.ok(!openScreens(mods({ story_dept: true, story_plan: false, story_board: true }), false).includes('board'));
});

test('everything on the board is saved and comes back, tidied', async () => {
  const v = (await read(S.idea)).plan.version; const people = [{ id: 'p1', name: '  Rhea  ', tint: 99, want: 'Out', traits: [{ id: 't1', text: 'Counts' }, { id: 't1', text: 'twice' }], junk: 1 }];
  const r = await save(S.idea, { baseVersion: v, beats: [beat('a', { in: ['s1', 's1'], who: ['p1'], shows: ['t1'], mins: 2.3, turn: '+', ep: 0, seq: 'g1' }), beat('b', { parked: true, turn: 'up', mins: -1 })], stories: [{ id: 's1', name: 'A', tint: 2 }], groups: [{ id: 'g1', name: 'Heist' }], people, links: [{ id: 'l', from: 'a', to: 'b', kind: 'cause' }, { id: 'l2', from: 'a', to: 'a' }], happens: ['b', 'a', 'b'] });
  assert.equal(r.status, 200, JSON.stringify(r.data)); const p = (await read(S.idea)).plan;
  assert.deepEqual(p.beats[0], beat('a', { in: ['s1'], who: ['p1'], shows: ['t1'], seq: 'g1', mins: 2.5, turn: '+' })); assert.deepEqual(p.beats[1], beat('b', { parked: true }));
  assert.deepEqual([p.people[0].name, p.people[0].tint, p.people[0].traits, p.people[0].want, 'junk' in p.people[0]], ['Rhea', 11, [{ id: 't1', text: 'Counts' }], 'Out', false]);
  assert.deepEqual([p.links, p.happens, p.groups[0].name, p.stories[0].tint], [[{ id: 'l', from: 'a', to: 'b', kind: 'cause' }], ['b', 'a'], 'Heist', 2]);
  assert.equal((await save(S.idea, { people: [{ id: 'x', want: 'x'.repeat(4001) }], baseVersion: p.version })).status, 413); assert.equal(tooLong({ stories: Array(9).fill({ id: 'a' }) }), 'stories');
});

test('without the new columns and switch, the plan still works', async () => {
  const old = await startWorker('storyboard-old'); const O = await seedProduction(old); await old.db.prepare("delete from app_modules where id = 'story_board'").run(); for (const k of ['stories', 'groups', 'people', 'links', 'happens']) await old.db.prepare(`alter table story_plans drop column ${k}`).run();
  for (const m of ['story_dept', 'story_plan']) await old.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, O.dana); const id = (await old.call('POST', `/api/studios/${O.studio}/story`, {}, O.joey)).data.id;
  assert.equal((await old.call('PATCH', `/api/story/${id}/plan`, { logline: 'one', baseVersion: 0 }, O.joey)).status, 200); assert.equal((await old.call('PATCH', `/api/story/${id}/plan`, { logline: 'two', beats: [beat('a')], baseVersion: 1 }, O.joey)).status, 200);
  const p = (await old.call('GET', `/api/story/${id}/plan`, undefined, O.joey)).data; assert.deepEqual([p.plan.logline, p.plan.stories, p.boardOn], ['two', [], false]); assert.equal((await old.call('PATCH', `/api/story/${id}/plan`, { stories: [], baseVersion: 2 }, O.joey)).data.code, 'module_off'); await old.dispose();
});

test('the timeline is to scale, and open time says about how many beats would fit', () => {
  const five = [1, 2, 3, 4, 5].map((n) => beat(`b${n}`)); const ten = B.layOut(plan({ minutes: 10, beats: five })); assert.deepEqual([ten.total, ten.said, ten.over, ten.at.at(-1).until], [10, 10, 0, 10]);
  const film = B.layOut(plan({ type: 'Feature', minutes: 110, beats: five })); assert.equal(film.at[2].start, 44, 'the middle beat stays near the middle'); assert.equal(film.more, Math.round((110 - 15) / 3)); assert.equal(film.gaps.length, 5);
  assert.deepEqual(B.actsOf(film).map((a) => [a.start, a.end, a.beats]), [[0, 27.5, 2], [27.5, 82.5, 2], [82.5, 110, 1]]); assert.ok(Math.abs(B.actsOf(film).reduce((n, a) => n + a.more, 0) - film.more) <= 2);
  const long = B.layOut(plan({ minutes: 10, beats: [beat('a', { mins: 8 }), beat('b', { mins: 6 })] })); assert.deepEqual([long.over, long.total, long.gaps.length, long.more], [4, 14, 0, 0]);
  const none = B.layOut(plan({ beats: five })); assert.deepEqual([none.said, none.total, none.gaps, B.actsOf(none)], [null, 10, [], []]); assert.equal(B.layOut(plan({ type: 'Feature', beats: five })).sure, false);
  assert.deepEqual([B.layOut(EMPTY).at, B.layOut(plan({ minutes: 10 })).total, B.actsOf(B.layOut(plan({ minutes: 100 }))).map((a) => a.more)], [[], 10, [8, 17, 8]]);
  assert.deepEqual([B.clock(1.5), B.clock(75), B.clock(0)], ['1:30', '1:15:00', '0:00']); assert.deepEqual(B.ticksOf(10, 700), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('switching the type or the length keeps every beat, in order', () => {
  const p = plan({ type: 'Short', minutes: 12, beats: ['a', 'b', 'c'].map((x) => beat(x)) }); for (const more of [{ minutes: 110, type: 'Feature' }, { minutes: 3 }, { type: '', minutes: null }]) assert.equal(ids(B.layOut({ ...p, ...more }).at.map((x) => x.beat)), 'abc');
  assert.deepEqual([12, 30, 110].map((minutes) => B.storiesFit(plan({ minutes }))), [1, 2, 4]); assert.equal(B.storiesFit(EMPTY), null); assert.equal(B.storiesFit(plan({ type: 'Series', minutes: 30, episodes: 10 })), 2);
});

test('a series can be planned from the season or from one episode', () => {
  const p = plan({ type: 'Series', minutes: 30, episodes: 4, beats: [beat('s'), beat('x', { ep: 1 }), beat('y', { ep: 1 }), beat('t')] }); assert.deepEqual([ids(B.orderOf(p)), ids(B.orderOf(p, 'seen', 1)), B.layOut(p).total, B.layOut(p, { ep: 1 }).total], ['st', 'xy', 120, 30]);
  assert.deepEqual(B.episodesOf(p, B.layOut(p)).map((e) => [e.start, e.beats]), [[0, 2], [30, 0], [60, 0], [90, 0]]); assert.equal(ids(listed(p.beats)), 'st'); assert.equal(stepsOf(p).at(-1).count, '2 of 2'); assert.equal(ids(shift(p.beats, 't', -1)), 'txys');
});

test('moving a card moves the beat, or its story, or only when it happened', () => {
  const p = plan({ stories: [{ id: 'A' }, { id: 'B' }], beats: [beat('a', { in: ['A'] }), beat('b', { in: ['B', 'A'] }), beat('c')] });
  assert.equal(ids(B.moveBeats(p, ['c'], { before: 'a' }).beats), 'cab'); assert.equal(ids(B.moveBeats(p, ['a']).beats), 'bca'); assert.deepEqual(B.moveBeats(p, ['a'], { before: 'b', row: 'A' }), {}, 'put back where it was, nothing changes'); assert.deepEqual(B.moveBeats(p, ['a'], { before: 'a' }), {});
  assert.deepEqual(B.moveBeats(p, ['b'], { before: 'c', row: 'A' }).beats[1].in, ['A']); assert.equal('in' in B.moveBeats(p, ['a'], { before: 'b', row: '' }).beats[0], false);
  const h = B.moveBeats(p, ['c'], { before: 'a', order: 'happened' }); assert.deepEqual(h, { happens: ['c', 'a', 'b'] }); const q = run(p, h); assert.deepEqual([ids(B.orderOf(q, 'happened')), ids(B.orderOf(q))], ['cab', 'abc']); assert.deepEqual(B.moveBeats(q, ['c'], { order: 'happened' }), { happens: [] });
  const r = B.addBeat(q, { after: 'a' }); assert.equal(B.orderOf(run(q, r.change), 'happened').map((x) => (x.id === r.id ? 'n' : x.id)).join(''), 'canb', 'a new beat goes in after the one it follows');
});

test('a sequence moves as one piece, and a beat joins or leaves it', () => {
  let p = plan({ beats: ['a', 'b', 'c', 'd'].map((x) => beat(x)) }); p = run(p, B.stack(p, 'b')); p = run(p, B.stack(p, 'c')); assert.equal(p.groups.length, 1); assert.deepEqual(B.stacksOf(p.beats, p.groups).map((s) => ids(s.beats)), ['abc', 'd']);
  assert.equal(ids(B.moveBeats(p, ['a', 'b', 'c']).beats), 'dabc'); const into = run(p, B.moveBeats(p, ['d'], { before: 'b' })); assert.equal(ids(B.stacksOf(into.beats, into.groups)[0].beats), 'adbc');
  const out = run(p, B.moveBeats(p, ['a'])); assert.deepEqual(B.stacksOf(out.beats, out.groups).map((s) => ids(s.beats)), ['bc', 'd', 'a']); const mid = run(p, B.unstack(p, 'b')); assert.deepEqual(B.stacksOf(mid.beats, mid.groups).map((s) => ids(s.beats)), ['ac', 'b', 'd']);
  const two = run(mid, B.unstack(mid, 'c')); assert.deepEqual([two.groups, two.beats.some((b) => b.seq)], [[], false]); assert.deepEqual(B.unstackAll(p, p.groups[0].id).beats.map((b) => b.seq), [undefined, undefined, undefined, undefined]);
});

test('a payoff before its setup, or an effect before its cause, is pointed out', () => {
  const p = plan({ beats: ['a', 'b', 'c'].map((x) => beat(x)) }); const s = run(p, B.link(p, 'a', 'c', 'setup')); assert.deepEqual(B.troubles(s), []); const bad = run(s, B.moveBeats(s, ['c'], { before: 'a' })); assert.match(B.troubles(bad)[0].say, /^Beat 1 pays off something beat 2 hasn't set up yet/);
  assert.match(B.troubles(run(s, B.park(s, 'a')))[0].say, /setup is parked/); assert.equal(run(s, B.link(s, 'c', 'a', 'setup')).links.length, 1, 'the other way round replaces it');
  const k = run(p, B.link(p, 'c', 'a', 'cause')); assert.equal(B.troubles(k).length, 1); assert.deepEqual(B.troubles(run(k, B.moveBeats(k, ['c'], { before: 'a', order: 'happened' }))), [], 'told out of order is fine when it happened in order');
  assert.deepEqual(run(s, B.dropBeat(s, 'a')).links, []);
});

test('stories, characters and traits', () => {
  let p = plan({ minutes: 100, beats: ['a', 'b', 'c', 'd', 'e'].map((x) => beat(x)) }); const a = B.addStory(p, 'Main'); p = run(p, a.change); assert.ok(p.beats.every((b) => b.in[0] === a.id), 'the first story takes the beats already there'); const b = B.addStory(p); p = run(p, b.change); assert.notEqual(p.stories[0].tint, p.stories[1].tint);
  p = run(p, B.editBeat(p, 'a', { in: [b.id] })); p = run(p, B.editBeat(p, 'e', { in: [b.id, a.id] })); assert.deepEqual(B.missing(B.layOut(p), (x) => B.rowsOf(p, x).includes(b.id)).map((g) => [g.from, g.to]), [[1, 5]]); p = run(p, B.dropStory(p, b.id)); assert.deepEqual([p.beats[0].in, p.beats[4].in], [undefined, [a.id]]);
  const r = B.addPerson(p, 'Rhea'); p = run(p, r.change); p = { ...p, people: [{ ...p.people[0], traits: [{ id: 't', text: 'x' }], want: 'y' }] }; p = run(p, B.showTrait(p, 'b', r.id, 't', true)); assert.deepEqual([p.beats[1].who, p.beats[1].shows, B.pageDone(p.people[0])], [[r.id], ['t'], { done: 2, of: 9 }]); p = run(p, B.dropPerson(p, r.id)); assert.deepEqual([p.people, p.beats[1].who, p.beats[1].shows], [[], undefined, undefined]);
});

test('two people on the board at once: a move and a rewrite of the same beat both stay', () => {
  const from = plan({ beats: [beat('a', { who: ['p'] }), beat('b')], people: [{ id: 'p', name: 'P', want: '', traits: [{ id: 't', text: 'x' }] }] });
  const r = mergePlans(from, { ...from, ...B.editBeat(from, 'a', { in: ['s'], who: ['p', 'q'] }) }, { ...from, beats: [beat('b'), beat('a', { text: 'new', who: ['p', 'z'] })] }); assert.deepEqual([r.clashes, ids(r.now.beats), r.now.beats[1].text, r.now.beats[1].in, r.now.beats[1].who], [[], 'ba', 'new', ['s'], ['p', 'q', 'z']]);
  const q = mergePlans(from, { ...from, people: [{ ...from.people[0], want: 'mine', traits: [...from.people[0].traits, { id: 'u', text: 'u' }] }] }, { ...from, people: [{ ...from.people[0], name: 'Theirs' }] }); assert.deepEqual([q.clashes, q.now.people[0].name, q.now.people[0].want, q.now.people[0].traits.length], [[], 'Theirs', 'mine', 2]);
  assert.deepEqual(mergePlans(from, { ...from, people: [{ ...from.people[0], want: '1' }] }, { ...from, people: [{ ...from.people[0], want: '2' }] }).clashes, ['people']); assert.ok(same({ a: 1, b: 2 }, { b: 2, a: 1, c: undefined })); assert.deepEqual(cleanPlan({ happens: 'x', links: null }), { links: [], happens: [] });
});

test('undo takes back the last move only, and keeps what was written since', async () => {
  const start = { ...plan({ beats: [beat('a'), beat('b'), beat('c')] }), version: 1 }; const no = () => {}; const p = makePlan({ load: async () => ({ plan: start }), send: async (b) => ({ plan: { ...p.d.get().now, version: b.baseVersion + 1 } }), set: no, clear: no }); await p.d.reload(); const now = () => p.d.get().now;
  p.act({ beats: now().beats }, 'nothing'); assert.equal(p.d.get().ui.undo, undefined); p.act(B.moveBeats(now(), ['c'], { before: 'a' }), 'moving the beat'); assert.deepEqual([ids(now().beats), p.d.get().ui.undo], ['cab', 'moving the beat']);
  p.d.change((n) => B.editBeat(n, 'c', { text: 'written since' })); p.act(B.park(now(), 'b'), 'parking the beat'); assert.equal(p.undo(), 'parking the beat'); assert.equal(now().beats.find((x) => x.id === 'b').parked, undefined); assert.equal(p.undo(), 'moving the beat'); assert.deepEqual([ids(now().beats), now().beats[2].text, p.undo(), p.d.get().ui.undo], ['abc', 'written since', '', '']);
});

test('where the cards sit, and where one lands', () => {
  let p = plan({ stories: [{ id: 'A' }], beats: ['a', 'b', 'c', 'd'].map((x) => beat(x, x === 'd' ? {} : { in: ['A'] })) }); p = run(p, B.stack(p, 'b')); const g = p.groups[0].id; const b = (shut) => ({ now: p, beats: p.beats, stacks: B.stacksOf(p.beats, p.groups), shut });
  assert.deepEqual([gridOf(b([])).cols.length, gridOf(b([])).rows, gridOf(b([g])).cols.length, gridOf(b([g])).at.get('b'), gridOf(b([g])).bands[0].n], [4, ['A', ''], 3, 0, 1]); assert.deepEqual([slotAt(-50, 180, 4), slotAt(100, 180, 4), slotAt(9999, 180, 4)], [0, 1, 4]); assert.deepEqual([lineAt(10, [0, 100], 92), lineAt(60, [0, 100], 92), lineAt(400, [0, 100], 92)], [0, 1, 2]);
});
