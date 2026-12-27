// Story Department and the pages along the bottom: the Worker runs locally with an in-memory database.
// Covers the switches (all off), roles and studio privacy, ideas with nothing filled in, imported scripts kept apart,
// saves that clash, turning either into a project, the guide's place, and which page opens which screen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { PAGES, placeFor, roomsOf } from '../web/src/lib/pages.js';

let w, S;
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const scenes = [
  { number: '1', heading: 'EXT. FERRY DOCK - NIGHT', intExt: 'EXT', location: 'FERRY DOCK', timeOfDay: 'NIGHT', eighths: 9, summary: 'Nobody gets off.', characters: ['IRIS'], body: 'EXT. FERRY DOCK - NIGHT\n\nNobody gets off.' },
  { number: '2', heading: 'INT. WHEELHOUSE - NIGHT', intExt: 'INT', location: 'WHEELHOUSE', timeOfDay: 'NIGHT', eighths: 12, characters: ['IRIS', 'CAPTAIN'], body: 'IRIS\nWho is steering?' },
];

before(async () => {
  w = await startWorker('story');
  S = await seedProduction(w);
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park');
  S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno');
  for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  S.kira = await w.community('tok-member-kira-000000000000');
});
after(async () => { await w?.dispose(); });

test('all three switches start off, and nothing else changes until they are on', async () => {
  const mods = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules;
  for (const m of ['pages', 'story_dept', 'story_guide']) assert.equal(mods.find((x) => x.id === m).on, false, m);
  assert.deepEqual((await w.call('GET', `/api/studios/${S.studio}`, undefined, S.joey)).data.apps, { pages: false, story_dept: false, studio_list: false });
  for (const [method, path] of [['GET', `/api/studios/${S.studio}/story`], ['POST', `/api/studios/${S.studio}/story`], ['GET', '/api/story/x'], ['PATCH', '/api/story/x'], ['POST', '/api/story/x/project'], ['POST', '/api/story/x/guide'], ['GET', `/api/projects/${S.project}/story`]]) {
    assert.equal((await w.call(method, path, method === 'GET' ? undefined : {}, S.joey)).data.code, 'module_off', `${method} ${path}`);
  }
});

test('the code is safe on a database that does not have the new table and switches yet', async () => {
  const old = await startWorker('story-old');
  const O = await seedProduction(old);
  await old.db.prepare("delete from app_modules where id in ('pages', 'story_dept', 'story_guide')").run();
  await old.db.prepare('drop table story_items').run();
  assert.equal((await old.call('GET', `/api/studios/${O.studio}`, undefined, O.joey)).status, 200);
  assert.equal((await old.call('GET', `/api/projects/${O.project}`, undefined, O.joey)).status, 200);
  assert.equal((await old.call('GET', `/api/studios/${O.studio}/story`, undefined, O.joey)).data.code, 'module_off');
  await old.dispose();
});

test('a napkin idea needs nothing; words keep their line breaks; scripts are kept apart', async () => {
  await on('story_dept');
  const a = await w.call('POST', `/api/studios/${S.studio}/story`, {}, S.eli);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  S.idea = a.data.id;
  const words = 'A ferry that only runs at night.\n\nNobody gets off.';
  const s = await w.call('PATCH', `/api/story/${S.idea}`, { title: '', body: words, baseVersion: 1 }, S.eli);
  assert.deepEqual([s.status, s.data.version], [200, 2]);
  const none = await w.call('POST', `/api/studios/${S.studio}/story`, { kind: 'script', filename: 'x.pdf', scenes: [] }, S.eli);
  assert.equal(none.status, 400);
  const b = await w.call('POST', `/api/studios/${S.studio}/story`, { kind: 'script', filename: 'Night Ferry.fdx', format: 'fdx', pageCount: 3, scenes }, S.eli);
  assert.equal(b.status, 200, JSON.stringify(b.data));
  S.script = b.data.id;
  const l = (await w.call('GET', `/api/studios/${S.studio}/story`, undefined, S.vic)).data;
  assert.deepEqual([l.napkins.map((i) => i.id), l.scripts.map((i) => i.id), l.canEdit], [[S.idea], [S.script], false]);
  assert.equal(l.scripts[0].title, 'Night Ferry');
  assert.equal(l.scripts[0].sceneCount, 2);
  const one = (await w.call('GET', `/api/story/${S.idea}`, undefined, S.vic)).data;
  assert.equal(one.item.body, words);
  assert.equal(one.item.title, '');
});

test('only the studio team gets in: viewers read, strangers and signed-out people see nothing', async () => {
  for (const [method, path] of [['PATCH', `/api/story/${S.idea}`], ['POST', `/api/story/${S.idea}/project`], ['POST', `/api/studios/${S.studio}/story`]]) assert.equal((await w.call(method, path, { body: 'x' }, S.vic)).status, 403, path);
  for (const [method, path] of [['GET', `/api/story/${S.idea}`], ['PATCH', `/api/story/${S.idea}`], ['GET', `/api/studios/${S.studio}/story`]]) {
    assert.equal((await w.call(method, path, method === 'GET' ? undefined : {}, S.kira)).status, 404, path);
    assert.equal((await w.call(method, path, method === 'GET' ? undefined : {})).status, 401, path);
  }
  assert.equal((await w.call('GET', `/api/story/${S.idea}`, undefined, S.avaTok)).status, 404, 'cast do not see ideas');
});

test('two people writing at once: the later save gets the other copy and nothing is lost', async () => {
  const j = await w.call('PATCH', `/api/story/${S.idea}`, { title: 'Night Ferry', baseVersion: 2 }, S.joey);
  assert.equal(j.data.version, 3);
  const e = await w.call('PATCH', `/api/story/${S.idea}`, { body: 'Eli\'s words', baseVersion: 2 }, S.eli);
  assert.equal(e.status, 409);
  assert.equal(e.data.code, 'conflict');
  assert.deepEqual([e.data.item.title, e.data.item.version], ['Night Ferry', 3]);
  assert.match((await w.call('GET', `/api/story/${S.idea}`, undefined, S.eli)).data.item.body, /Nobody gets off/);
});

test('put away and bring back; a Super Admin\'s edits are logged once, not on every pause', async () => {
  await w.call('PATCH', `/api/story/${S.idea}`, { away: true }, S.eli);
  let l = (await w.call('GET', `/api/studios/${S.studio}/story`, undefined, S.eli)).data;
  assert.deepEqual([l.napkins.length, l.away.length], [0, 1]);
  await w.call('PATCH', `/api/story/${S.idea}`, { away: false }, S.eli);
  l = (await w.call('GET', `/api/studios/${S.studio}/story`, undefined, S.eli)).data;
  assert.deepEqual([l.napkins.length, l.away.length], [1, 0]);
  for (const t of ['One', 'Night Ferry']) assert.equal((await w.call('PATCH', `/api/story/${S.idea}`, { title: t }, S.dana)).status, 200);
  assert.equal((await w.db.prepare("select count(*) as n from activity_log where action = 'admin_story_edited'").first()).n, 1);
});

test('an idea becomes a project with nothing filled in, once', async () => {
  const blank = (await w.call('POST', `/api/studios/${S.studio}/story`, {}, S.eli)).data.id;
  const u = await w.call('POST', `/api/story/${blank}/project`, {}, S.eli);
  assert.equal(u.status, 200, JSON.stringify(u.data));
  let p = (await w.call('GET', `/api/projects/${u.data.id}`, undefined, S.eli)).data.project;
  assert.deepEqual([p.title, p.type, p.status], ['Untitled idea', 'Other', 'Development']);
  const c = await w.call('POST', `/api/story/${S.idea}/project`, { type: 'Short' }, S.eli);
  p = (await w.call('GET', `/api/projects/${c.data.id}`, undefined, S.eli)).data.project;
  assert.deepEqual([p.title, p.type], ['Night Ferry', 'Short']);
  assert.equal(p.settings.delivery.actor.fullDays, 30, 'same starting settings as the wizard');
  const again = await w.call('POST', `/api/story/${S.idea}/project`, {}, S.joey);
  assert.deepEqual([again.status, again.data.code, again.data.id], [409, 'already_project', c.data.id]);
  const story = (await w.call('GET', `/api/projects/${c.data.id}/story`, undefined, S.vic)).data;
  assert.deepEqual([story.items.map((i) => i.id), story.canEdit], [[S.idea], false]);
  assert.match(story.items[0].body, /only runs at night/);
});

test('an imported script becomes a project with its scenes and cast tags; with Script & Breakdown off they stay with the script', async () => {
  const c = await w.call('POST', `/api/story/${S.script}/project`, { title: 'The Night Ferry' }, S.eli);
  assert.deepEqual([c.status, c.data.scenes], [200, 2]);
  const s = (await w.call('GET', `/api/projects/${c.data.id}/script`, undefined, S.eli)).data;
  assert.equal(s.script.filename, 'Night Ferry.fdx');
  assert.deepEqual(s.scenes.map((x) => x.items.map((i) => i.label)), [['IRIS'], ['IRIS', 'CAPTAIN']]);
  await on('script', false);
  const again = (await w.call('POST', `/api/studios/${S.studio}/story`, { kind: 'script', filename: 'b.fountain', scenes }, S.eli)).data.id;
  assert.deepEqual((await w.call('POST', `/api/story/${again}/project`, {}, S.eli)).data.scenes, 0);
  assert.equal((await w.call('GET', `/api/story/${again}`, undefined, S.eli)).data.item.scenes.length, 2);
  await on('script');
});

test('the guide has its own switch, says it is not connected, and keeps nothing', async () => {
  assert.equal((await w.call('POST', `/api/story/${S.idea}/guide`, { text: 'hi' }, S.eli)).data.code, 'module_off');
  assert.equal((await w.call('GET', `/api/story/${S.idea}`, undefined, S.eli)).data.guide.on, false);
  await on('story_guide');
  assert.deepEqual((await w.call('GET', `/api/story/${S.idea}`, undefined, S.eli)).data.guide, { on: true, connected: false });
  const r = await w.call('POST', `/api/story/${S.idea}/guide`, { text: 'a secret idea about lighthouses' }, S.eli);
  assert.deepEqual([r.status, r.data.code], [503, 'guide_not_connected']);
  const kept = JSON.stringify([(await w.db.prepare('select * from story_items').all()).results, (await w.db.prepare('select * from activity_log').all()).results]);
  assert.doesNotMatch(kept, /lighthouses/);
});

test('too much text is refused, not cut short', async () => {
  const r = await w.call('PATCH', `/api/story/${S.idea}`, { body: 'x'.repeat(40_001) }, S.eli);
  assert.equal(r.status, 413);
});

test('pages: a switch per project, five pages in workflow order, every screen reachable from at least one', async () => {
  await on('pages');
  const get = async () => (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((m) => m.id === 'pages').on;
  assert.equal(await get(), true);
  await w.call('PUT', `/api/projects/${S.project}/modules`, { module: 'pages', enabled: false }, S.joey);
  assert.equal(await get(), false);
  assert.deepEqual(PAGES.map((p) => p.label), ['Story', 'Prep', 'Shoot', 'Post', 'Delivery']);
  const all = ['cast', 'editor', 'script', 'shots', 'calls', 'cot', 'pay', 'expenses', 'budget', 'idea'];
  assert.deepEqual(all.filter((t) => !PAGES.some((p) => p.rooms.includes(t))), []);
});

test('pages: which page and screen an address opens', () => {
  const open = ['cast', 'script', 'shots', 'calls', 'cot', 'pay', 'modules', 'settings'];
  const at = (tab, last, status = 'Production', o = open) => placeFor({ tab, last, open: o, status });
  assert.deepEqual(at('', ''), { page: 'shoot', tab: 'calls' }, 'the project phase picks the first page');
  assert.deepEqual(at('', 'prep'), { page: 'prep', tab: 'script' }, 'then the page they were last on');
  assert.deepEqual(at('delivery', 'prep'), { page: 'delivery', tab: 'cast' });
  assert.deepEqual(at('pay', 'shoot'), { page: 'shoot', tab: 'pay' }, 'a screen on two pages stays on the page they came from');
  assert.deepEqual(at('pay', 'story'), { page: 'prep', tab: 'pay' });
  assert.deepEqual(at('calls', 'prep'), { page: 'shoot', tab: 'calls' }, 'a link moves the bar to the right page');
  assert.deepEqual(at('modules', 'prep'), { page: null, tab: 'modules' });
  assert.deepEqual(at('post', 'prep'), { page: 'post', tab: null });
  assert.deepEqual(at('budget', 'shoot'), { page: 'shoot', tab: 'calls' }, 'a screen that is off falls back');
  assert.deepEqual(at('settings', '', 'Post', ['cast', 'modules']), { page: 'post', tab: null }, 'settings are for producers');
  assert.deepEqual(roomsOf('story', open), ['cot']);
});
