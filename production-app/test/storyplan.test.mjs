// Logline, premise and beats: the Worker runs locally with an in-memory database. Covers the switch (off, and it needs the Story
// Department), roles and studio privacy, nothing required, clashing saves, following an idea into a project, and putting two people's
// changes together.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { makePlan } from '../native/src/lib/plan.js';
import { changesIn, cleanPlan, EMPTY, lineOf, mergeBeats, mergePlans, PLAN_TYPES, SHAPES, stepsOf, tooLong, undecided, words } from '../web/src/lib/storyPlan.js';

let w, S;
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const plan = async (id, who = S.eli) => (await w.call('GET', `/api/story/${id}/plan`, undefined, who)).data;
const save = (id, b, who = S.eli) => w.call('PATCH', `/api/story/${id}/plan`, b, who);
const beat = (id, text = '', more = {}) => ({ id, text, hint: '', moves: false, reveals: false, ...more });

before(async () => {
  w = await startWorker('storyplan');
  S = await seedProduction(w);
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park'); S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno');
  for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  S.kira = await w.community('tok-member-kira-000000000000');
});
after(async () => { await w?.dispose(); });

test('the switch starts off, and it needs the Story Department on too', async () => {
  const m = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((x) => x.id === 'story_plan'); assert.deepEqual([m.on, m.label], [false, 'Logline, premise and beats']);
  for (const [method, path] of [['GET', '/api/story/x/plan'], ['PATCH', '/api/story/x/plan'], ['GET', `/api/projects/${S.project}/plan`], ['POST', `/api/projects/${S.project}/plan`]]) assert.equal((await w.call(method, path, method === 'GET' ? undefined : {}, S.joey)).data.code, 'module_off', path);
  await on('story_plan'); assert.equal((await w.call('GET', `/api/projects/${S.project}/plan`, undefined, S.joey)).data.code, 'module_off'); await on('story_plan', false);
  await on('story_dept'); S.idea = (await w.call('POST', `/api/studios/${S.studio}/story`, {}, S.eli)).data.id;
  assert.equal((await w.call('GET', `/api/story/${S.idea}`, undefined, S.eli)).data.planOn, false);
  await on('story_plan'); assert.equal((await w.call('GET', `/api/story/${S.idea}`, undefined, S.eli)).data.planOn, true);
});

test('the code is safe on a database that does not have the new table and switch yet', async () => {
  const old = await startWorker('storyplan-old'); const O = await seedProduction(old);
  await old.db.prepare("delete from app_modules where id = 'story_plan'").run(); await old.db.prepare('drop table story_plans').run();
  assert.equal((await old.call('PUT', '/api/admin/modules/story_dept', { enabled: true }, O.dana)).status, 200);
  const id = (await old.call('POST', `/api/studios/${O.studio}/story`, { body: 'x' }, O.joey)).data.id;
  assert.equal((await old.call('GET', `/api/story/${id}`, undefined, O.joey)).data.planOn, false);
  assert.equal((await old.call('POST', `/api/story/${id}/project`, {}, O.joey)).status, 200);
  assert.equal((await old.call('GET', `/api/story/${id}/plan`, undefined, O.joey)).data.code, 'module_off');
  await old.dispose();
});

test('nothing is required, and only what was sent changes', async () => {
  const p = await plan(S.idea); assert.deepEqual({ ...EMPTY, version: 0, updatedAt: null, updatedByName: '' }, p.plan); assert.deepEqual([p.canEdit, p.canType, p.project], [true, true, null]);
  const a = await save(S.idea, { genres: ['Horror', 'horror', 'Romance', 'Western', 'Musical'], baseVersion: 0 }); assert.equal(a.status, 200, JSON.stringify(a.data)); assert.deepEqual([a.data.plan.genres, a.data.plan.version], [['Horror', 'Romance', 'Western'], 1]);
  const b = await save(S.idea, { type: 'Short', minutes: 12, logline: 'A captain can\'t dock\nuntil she forgives him.', beats: [beat('a', 'Nobody gets off.', { moves: true }), beat('a', 'twice'), beat('b')], baseVersion: 1 });
  assert.deepEqual([b.data.plan.genres.length, b.data.plan.logline, b.data.plan.beats.map((x) => x.id), b.data.plan.updatedByName], [3, 'A captain can\'t dock\nuntil she forgives him.', ['a', 'b'], 'Eli Park']);
  const c = await save(S.idea, { genres: [], type: '', minutes: '', baseVersion: 2 }); assert.deepEqual([c.data.plan.genres, c.data.plan.type, c.data.plan.minutes, c.data.plan.beats.length], [[], '', null, 2], 'genre, type and length can go back to undecided');
  assert.equal((await save(S.idea, { logline: 'x'.repeat(601), baseVersion: 3 })).status, 413); assert.match((await plan(S.idea)).plan.logline, /captain/);
});

test('only the studio team gets in: viewers read, strangers and signed-out people see nothing', async () => {
  assert.equal((await plan(S.idea, S.vic)).canEdit, false); assert.equal((await save(S.idea, { logline: 'x' }, S.vic)).status, 403);
  for (const [who, code] of [[S.kira, 404], [S.avaTok, 404], [null, 401]]) { assert.equal((await w.call('GET', `/api/story/${S.idea}/plan`, undefined, who)).status, code); assert.equal((await save(S.idea, { logline: 'x' }, who)).status, code === 401 ? 401 : 404); }
});

test('two people saving at once: the later one gets the other copy, and nothing is lost', async () => {
  const v = (await plan(S.idea)).plan.version; assert.equal((await save(S.idea, { premise: 'Joey\'s premise', baseVersion: v }, S.joey)).status, 200);
  const e = await save(S.idea, { logline: 'Eli\'s logline', baseVersion: v }); assert.deepEqual([e.status, e.data.code, e.data.plan.premise, e.data.plan.version], [409, 'conflict', 'Joey\'s premise', v + 1]);
  const fresh = (await w.call('POST', `/api/studios/${S.studio}/story`, {}, S.eli)).data.id; const both = await Promise.all([save(fresh, { logline: 'one', baseVersion: 0 }), save(fresh, { logline: 'two', baseVersion: 0 }, S.joey)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], 'the very first save can clash too');
});

test('it goes with the idea into a project, and the project keeps one type', async () => {
  await save(S.idea, { type: 'Short', baseVersion: (await plan(S.idea)).plan.version });
  const id = (await w.call('POST', `/api/story/${S.idea}/project`, { title: 'Night Ferry' }, S.eli)).data.id; const type = async () => (await w.call('GET', `/api/projects/${id}`, undefined, S.joey)).data.project.type; assert.equal(await type(), 'Short');
  const p = (await w.call('GET', `/api/projects/${id}/plan`, undefined, S.eli)).data; assert.deepEqual([p.item.id, p.project.title, p.plan.type, p.canType, p.plan.premise], [S.idea, 'Night Ferry', 'Short', false, 'Joey\'s premise']);
  assert.equal((await save(S.idea, { type: 'Feature', baseVersion: p.plan.version })).status, 403, 'a producer changes a project\'s type'); assert.equal((await save(S.idea, { logline: 'Still an editor\'s to write', baseVersion: p.plan.version })).status, 200);
  assert.equal((await save(S.idea, { type: 'Feature', baseVersion: p.plan.version + 1 }, S.joey)).data.plan.type, 'Feature'); assert.equal(await type(), 'Feature');
  await save(S.idea, { type: '', baseVersion: p.plan.version + 2 }, S.joey); assert.equal(await type(), 'Other');
  await w.call('PUT', `/api/projects/${id}/modules`, { module: 'story_plan', enabled: false }, S.joey); assert.equal((await w.call('GET', `/api/story/${S.idea}/plan`, undefined, S.joey)).data.code, 'module_off', 'one project can switch it off');
});

test('a project that did not start from an idea can start its story here, once', async () => {
  assert.equal((await w.call('GET', `/api/projects/${S.project}/plan`, undefined, S.vic)).data.item, null); assert.equal((await w.call('POST', `/api/projects/${S.project}/plan`, {}, S.vic)).status, 403);
  const [a, b] = [await w.call('POST', `/api/projects/${S.project}/plan`, {}, S.eli), await w.call('POST', `/api/projects/${S.project}/plan`, {}, S.joey)]; assert.ok(a.data.item.id); assert.equal(a.data.item.id, b.data.item.id);
  assert.equal((await w.call('GET', `/api/studios/${S.studio}/story`, undefined, S.eli)).data.napkins.filter((i) => i.project?.id === S.project).length, 1);
});

test('two people\'s changes are put together when they touched different things', () => {
  const from = { ...EMPTY, logline: 'L', beats: [beat('a', 'A'), beat('b', 'B'), beat('c', 'C')] };
  assert.deepEqual(changesIn(from, { ...from, premise: 'P' }), { premise: 'P' });
  const r = mergePlans(from, { ...from, logline: 'mine' }, { ...from, premise: 'theirs', version: 9 }); assert.deepEqual([r.now.logline, r.now.premise, r.now.version, r.clashes], ['mine', 'theirs', 9, []]);
  assert.deepEqual([mergePlans(from, { ...from, logline: 'mine' }, { ...from, logline: 'theirs' })].map((x) => [x.clashes, x.now.logline]), [[['logline'], 'mine']]);
  const ids = (l) => l.map((b) => b.id).join(''); const [a, b, c] = from.beats;
  assert.equal(ids(mergeBeats(from.beats, [a, beat('m', 'M'), b, c], [a, b, beat('t', 'T'), c])), 'ambtc', 'both added one');
  assert.equal(ids(mergeBeats(from.beats, [a, b, c], [c, a, b])), 'cab', 'only they moved one'); assert.equal(ids(mergeBeats(from.beats, [b, a, c], [a, b, beat('t', 'T'), c])), 'btac', 'I moved one, they added one');
  assert.equal(ids(mergeBeats(from.beats, [a, c], from.beats)), 'ac', 'I took one out'); assert.equal(ids(mergeBeats(from.beats, from.beats, [a, c])), 'ac', 'they did');
  assert.equal(ids(mergeBeats(from.beats, [a, c], [a, { ...b, text: 'B2' }, c])), 'abc', 'they rewrote the one I took out, so it comes back in its place');
  assert.deepEqual(mergeBeats(from.beats, [{ ...a, moves: true }, b, c], [a, { ...b, text: 'B2' }, c]).map((x) => [x.text, x.moves]), [['A', true], ['B2', false], ['C', false]]);
  assert.equal(mergeBeats(from.beats, [{ ...a, text: '1' }, b, c], [{ ...a, text: '2' }, b, c]), null, 'the same beat, two ways: a person chooses');
});

test('what the screen says about a plan', () => {
  assert.equal(lineOf(EMPTY), ''); assert.equal(lineOf({ ...EMPTY, genres: ['Horror', 'Romance'], type: 'Short', minutes: 12 }), 'Horror and romance, short, about 12 minutes');
  assert.equal(lineOf({ ...EMPTY, genres: ['Kung Fu'], type: 'Series', episodes: 10, minutes: 30 }), 'Kung Fu, series, 10 episodes, 30 minutes each');
  assert.deepEqual([words('  one two\nthree '), words('')], [3, 0]); assert.deepEqual([undecided(beat('a')), undecided(beat('a', 'x')), undecided(beat('a', 'x', { reveals: true }))], [false, true, false]);
  const s = stepsOf({ ...EMPTY, beats: [beat('a', 'x'), beat('b')] }, 'an idea'); assert.deepEqual(s.map((x) => x.done), [true, false, false, false, false, false]); assert.equal(s.at(-1).count, '1 of 2');
  assert.equal(tooLong({ beats: [beat('a', 'x'.repeat(2001))] }), 'beats'); assert.equal(tooLong({ logline: 'fine' }), null); assert.deepEqual(cleanPlan({ type: 'Opera', minutes: -4, nonsense: 1 }), { type: '', minutes: null });
  for (const x of Object.values(SHAPES)) assert.ok(x.hints.length >= 5); assert.equal(PLAN_TYPES.length, 5);
});

test('the app saves only what changed, folds in what someone else saved, and asks only when both wrote the same thing', async () => {
  const start = { ...EMPTY, logline: 'L', beats: [beat('a', 'A')], version: 1 }; let there = { ...start }; const sent = []; const no = () => {};
  const send = async (b) => { sent.push(b); if (b.baseVersion !== there.version) throw Object.assign(new Error('x'), { data: { code: 'conflict', plan: { ...there, updatedByName: 'Ana' } } }); const { baseVersion, ...f } = b; there = { ...there, ...f, version: there.version + 1 }; return { plan: { ...there } }; };
  const p = makePlan({ load: async () => ({ plan: { ...start }, item: {} }), send, set: no, clear: no }); await p.d.reload();
  p.d.change({ premise: 'P' }); await p.d.save(); assert.deepEqual(sent, [{ premise: 'P', baseVersion: 1 }]);
  there = { ...there, logline: 'Ana\'s', version: 3 }; p.d.change({ angle: 'mine' }); await p.d.save(); assert.deepEqual([p.d.get().now.logline, p.d.get().now.angle, there.angle, p.d.get().dirty], ['Ana\'s', 'mine', 'mine', false]);
  there = { ...there, logline: 'Ana again', premise: 'Ana too', version: 9 }; p.d.change({ logline: 'mine' }); await p.d.save(); const u = p.d.get(); assert.deepEqual([u.ui.clash.fields, u.ui.clash.by, u.now.logline, u.now.premise, there.logline], [['logline'], 'Ana', 'mine', 'Ana too', 'Ana again'], 'nothing is overwritten yet');
  await p.settle(true); assert.deepEqual([there.logline, there.premise, p.d.get().ui.clash], ['mine', 'Ana too', null]);
  there = { ...there, logline: 'Ana wins', version: 20 }; p.d.change({ logline: 'mine 2' }); await p.d.save(); await p.settle(false); assert.deepEqual([there.logline, p.d.get().now.logline, p.d.get().dirty], ['Ana wins', 'Ana wins', false]);
});
