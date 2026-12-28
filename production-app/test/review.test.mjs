// Reviewing and locking a script: the score, the loop, who locks, and what a locked script lets anyone do. The AI services are played by
// stand-ins, so this proves what the app sends and how it reads the answer, not that a real service answers. The key is made up.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { METHODS } from '../web/src/lib/guide.js';
import { cleanCheck, cleanReview, isShut, NOTES, REVIEW, SCENE_CHECK, SCORED, totalOf, verdictOf } from '../web/src/lib/review.js';
import { REVIEW_KNOWS, scriptText } from '../worker/src/modules/review.js';
import * as SP from '../web/src/lib/screenplay.js';

const KEY = `sk-ant-${'not-a-real-key-'.repeat(2)}AAAA`;
const scores = (n) => Object.fromEntries(Object.keys(SCORED).map((k, i) => [k, { score: n + i * 2, why: `Because of scene 1 (${k}).` }]));
const SAID = (n = 57, more = {}) => ({ method: 'nutshell', sum: 'A small story about waiting.', scores: scores(n), since: '', notes: [{ part: 'fixes', points: [{ scene: '2', text: 'Let June ask for something.' }] }, { part: 'working', points: [{ scene: 'Scene 1', text: 'The empty dock says it all.' }, { scene: '99', text: 'The ending holds.' }] }], tropes: [{ scene: '1', trope: 'It was a dark and stormy night', yours: 'Let the ferry bring the weather with it.' }], ...more });
const CHECK = { fits: 'partly', story: 'June and the ferry', beat: 'She misses it on purpose', why: 'June waits, but we don\'t learn why.', fixes: ['Give her something to lose.'], tropes: [] };
let w, S; let says = () => SAID(); const asked = [];
const el = (type, text) => SP.makeElement(type, text);
const docOf = (els) => ({ titlePage: SP.emptyTitlePage(), elements: els });
async function service(req) {
  const u = new URL(req.url); if (u.host !== 'api.anthropic.com') return undefined; if (req.method === 'GET') return Response.json({ data: [] });
  const b = JSON.parse(await req.text()); asked.push(b); const out = says(b); if (out instanceof Response) return out;
  return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out) }] });
}
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const api = (method, path, body, who = S.eli) => w.call(method, `/api/editor/${S.doc}${path}`, body, who);
const now = async (who = S.eli) => (await api('GET', '', undefined, who)).data.doc;
const save = async (change, who = S.eli) => { const d = await now(who); return api('PUT', '', { baseVersion: d.version, content: { ...d.content, elements: change(d.content.elements) } }, who); };

before(async () => {
  w = await startWorker('review', { outbound: service }); S = await seedProduction(w, { modules: ['editor', 'story_dept', 'story_plan', 'biz_setup'] });
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park'); S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno'); S.may = await w.emailSignIn('may@example.com', 'May Okoro');
  for (const [email, role] of [['eli@example.com', 'editor'], ['may@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  S.els = [el('scene', 'EXT. DOCK - NIGHT'), el('action', 'June waits. No boat.'), el('scene', 'INT. FERRY - NIGHT'), el('character', 'June'), el('dialogue', 'You came back.'), el('scene', 'EXT. SHORE - DAWN'), el('action', 'She walks home.')];
  S.doc = (await w.call('POST', `/api/projects/${S.project}/editor`, { title: 'Night Ferry', content: docOf(S.els) }, S.eli)).data.id;
});
after(async () => { await w?.dispose(); });

test('the shape and the sums: four parts, one average, the same word every time', () => {
  assert.equal(totalOf(scores(57)), 60); assert.deepEqual([0, 59, 60, 79, 80, 100].map((n) => verdictOf(n).id), ['pass', 'pass', 'consider', 'consider', 'recommend', 'recommend']);
  const r = cleanReview(SAID(), ['1', '2', '3']); assert.deepEqual(r.notes.map((n) => n.part), ['working', 'fixes'], 'the parts come in reading order');
  assert.deepEqual(r.notes[0].points.map((p) => p.scene), ['1', ''], 'a scene that isn\'t there loses its number, not its note'); assert.equal(cleanReview({ ...SAID(), scores: { story: { score: 5 } } }, []), null, 'a missing score is no review');
  assert.equal(cleanReview(SAID(300), ['1']).scores.story.score, 100); assert.equal(cleanCheck({ fits: 'maybe', why: 'x' }), null); assert.equal(cleanCheck(CHECK).fits, 'partly');
  const strict = (s) => { if (s.type === 'object') { assert.deepEqual(s.required, Object.keys(s.properties)); assert.equal(s.additionalProperties, false); Object.values(s.properties).forEach(strict); } if (s.items) strict(s.items); }; strict(REVIEW); strict(SCENE_CHECK);
  for (const m of Object.keys(METHODS)) assert.ok(REVIEW_KNOWS.rules.includes(`- ${m}: `), m); for (const n of Object.keys(NOTES)) assert.ok(REVIEW_KNOWS.rules.includes(n), n);
  assert.match(REVIEW_KNOWS.rules, /never turn it into a different one/); assert.match(REVIEW_KNOWS.scene, /never turn it into a different one/); assert.match(REVIEW_KNOWS.rules, /Don't compare it to films/);
  assert.equal(scriptText(docOf(S.els), false).split('\n')[0], 'SCENE 1 (page 1): EXT. DOCK - NIGHT'); assert.equal(scriptText(docOf(S.els), false, S.els[2].id), 'SCENE 2 (page 1): INT. FERRY - NIGHT\nJUNE\nYou came back.');
});

test('it is off until it is switched on, and the editor works as before', async () => {
  const m = (await w.call('GET', '/api/admin', undefined, S.dana)).data.modules.find((x) => x.id === 'review_lock'); assert.deepEqual([m.enabled, m.label], [false, 'Script review, score and lock']);
  for (const [method, path] of [['GET', '/review'], ['POST', '/review'], ['POST', '/review/scene'], ['PUT', '/review/asks'], ['PUT', '/writer'], ['POST', '/lock']]) assert.equal((await api(method, path, method === 'GET' ? undefined : {})).data.code, 'module_off', path);
  assert.equal((await save((l) => l)).status, 200); assert.equal((await now()).lockedAt, null); await on('review_lock');
});

test('a review needs the guide, their own key, and someone who writes', async () => {
  assert.equal((await api('POST', '/review', {})).data.code, 'module_off'); await on('story_guide'); assert.equal((await api('POST', '/review', {})).data.code, 'ai_no_key'); assert.equal(asked.length, 0);
  assert.equal((await w.call('PUT', '/api/me/ai/claude', { key: KEY }, S.eli)).status, 200);
  const v = (await api('GET', '/review', undefined, S.vic)).data; assert.deepEqual([v.canReview, v.reviews, v.isWriter, v.people, v.writer.name], [false, [], false, [], 'Eli Park']); assert.equal((await api('POST', '/review', {}, S.vic)).status, 403);
  assert.equal((await api('GET', '/review', undefined, 'nobody')).status, 401);
});

test('the review reads the whole script and the plan, and keeps the score', async () => {
  const story = (await w.call('POST', `/api/projects/${S.project}/plan`, {}, S.eli)).data; const itemId = story.item.id;
  await w.call('PATCH', `/api/story/${itemId}/plan`, { baseVersion: 0, logline: 'A woman waits for a boat that never lands.', beats: [{ id: 'b1', text: 'She misses it on purpose' }] }, S.eli);
  const r = await api('POST', '/review', { method: 'story_circle' }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.slow, 'a phone is kept waiting without giving up');
  const x = r.data.reviews[0]; assert.deepEqual([x.score, x.method, x.mine, x.askedByName, x.notes[1].points[0].scene], [60, 'story_circle', true, 'Eli Park', '2']);
  const b = asked.at(-1); const about = b.system[1].text; for (const t of ['SCENE 2 (page 1): INT. FERRY - NIGHT', 'JUNE\nYou came back.', 'A woman waits for a boat', 'She misses it on purpose']) assert.ok(about.includes(t), t);
  assert.ok(!about.includes('THE LAST REVIEW')); assert.match(b.messages[0].content, /Story Circle/); assert.equal(b.output_config.format.schema.required.length, Object.keys(REVIEW.properties).length); assert.ok(!JSON.stringify(b.messages).includes('AAAA'));
  assert.ok(!JSON.stringify((await w.db.prepare('select * from script_reviews').all()).results).includes('not-a-real'));
});

test('they fix it and send it again, and the new score stands beside the old', async () => {
  await save((l) => [...l, el('action', 'A light on the water.')]); says = () => SAID(67, { since: 'Scene 3 has an ending now.' });
  const r = (await api('POST', '/review', {})).data; assert.deepEqual(r.reviews.map((x) => x.score), [70, 60]); assert.equal(r.reviews[0].since, 'Scene 3 has an ending now.'); assert.ok(r.reviews[0].version > r.reviews[1].version);
  const about = asked.at(-1).system[1].text; assert.ok(about.includes('THE LAST REVIEW')); assert.ok(about.includes('Let June ask for something.')); assert.match(asked.at(-1).messages[0].content, /haven't chosen a method/); assert.equal(r.reviews[0].method, 'nutshell');
  // A teammate who writes sees them and can't take them away; whoever asked can.
  const m = (await api('GET', '/review', undefined, S.may)).data; assert.deepEqual([m.reviews.length, m.reviews[0].mine, m.isWriter, m.guide.connected], [2, false, false, false]); assert.equal((await api('DELETE', `/review/${m.reviews[1].id}`, undefined, S.may)).status, 403);
  assert.deepEqual((await api('DELETE', `/review/${m.reviews[1].id}`)).data.reviews.map((x) => x.score), [70]);
});

test('an answer that isn\'t a review is asked for once more and never shown, and trouble with the key is said plainly', async () => {
  const n = asked.length; says = () => 'Great script!'; const r = await api('POST', '/review', {}); assert.deepEqual([r.status, r.data.code, asked.length - n], [502, 'ai_muddled', 2]);
  says = () => Response.json({ error: { type: 'authentication_error', message: `bad key ${KEY}` } }, { status: 401 }); const bad = await api('POST', '/review', {}); assert.deepEqual([bad.status, bad.data.code], [422, 'ai_key']); assert.ok(!JSON.stringify(bad.data).includes('not-a-real'));
  assert.equal((await api('GET', '/review')).data.reviews.length, 1); says = () => SAID();
});

test('one scene at a time, only when asked, and they can stop being asked', async () => {
  says = () => CHECK; const d = await now(); const scene = d.content.elements.filter((e) => e.type === 'scene')[1].id; const r = await api('POST', '/review/scene', { scene }); assert.deepEqual([r.data.check.number, r.data.check.fits, r.data.check.story], ['2', 'partly', 'June and the ferry']);
  assert.ok(asked.at(-1).system[1].text.endsWith('<scene>\nSCENE 2 (page 1): INT. FERRY - NIGHT\nJUNE\nYou came back.\n</scene>')); assert.equal((await api('POST', '/review/scene', { scene: 'gone' })).status, 404);
  assert.equal((await api('GET', '/review')).data.asks, true); assert.equal((await api('PUT', '/review/asks', { scenes: false })).data.asks, false); assert.equal((await api('GET', '/review', undefined, S.may)).data.asks, true, 'it\'s about one person'); assert.equal((await api('PUT', '/review/asks', { scenes: true })).data.asks, true);
  says = () => SAID();
});

test('only the writer locks, and a producer can say who the writer is', async () => {
  const { version } = await now(); for (const who of [S.joey, S.may]) { const r = await api('POST', '/lock', { version }, who); assert.equal(r.status, 403); assert.match(r.data.error, /Only the writer locks a script, and that's Eli Park/); }
  const j = (await api('GET', '/review', undefined, S.joey)).data; assert.ok(j.canName); assert.ok(!j.people.some((p) => p.name === 'Vic Moreno'), 'a viewer can\'t be the writer'); assert.equal((await api('GET', '/review', undefined, S.may)).data.canName, false);
  const may = j.people.find((p) => p.name === 'May Okoro').id; const eli = j.people.find((p) => p.name === 'Eli Park').id; assert.equal((await api('PUT', '/writer', { userId: may }, S.may)).status, 403);
  assert.equal((await api('PUT', '/writer', { userId: may }, S.joey)).data.writer.name, 'May Okoro'); assert.equal((await api('POST', '/lock', { version })).status, 403); assert.equal((await api('PUT', '/writer', { userId: eli }, S.may)).data.writer.name, 'Eli Park', 'the writer can hand it on');
  assert.equal((await api('PUT', '/writer', { userId: 'nobody' }, S.joey)).status, 400);
});

test('locking makes the White draft, sets the scene numbers and says the script is done', async () => {
  const { version } = await now(); assert.equal((await api('POST', '/lock', { version: version - 1 })).data.code, 'moved_on');
  const r = await api('POST', '/lock', { version }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.lockedAt); assert.deepEqual([r.data.lockedByName, r.data.canName, r.data.canColor], ['Eli Park', false, true]);
  const d = await now(); assert.deepEqual([d.scenesLocked, d.revision.active, d.revision.sets, isShut(d)], [true, false, [], true]); assert.deepEqual(d.content.elements.filter((e) => e.type === 'scene').map((e) => e.sceneNumber), ['1', '2', '3']);
  assert.ok((await api('GET', '/versions')).data.versions.some((v) => v.label === 'White: the locked draft')); assert.ok((await w.call('GET', `/api/projects/${S.project}/business`, undefined, S.joey)).data.setup.scriptDoneAt);
  assert.ok((await w.call('GET', `/api/projects/${S.project}/editor`, undefined, S.eli)).data.docs[0].lockedAt); assert.equal((await api('PUT', '/writer', { userId: 'x' }, S.joey)).status, 409);
});

test('after the lock nothing changes without a color, and there is no way to unlock', async () => {
  const s = await save((l) => l.map((e, i) => (i === 1 ? { ...e, text: 'June waits all night.' } : e))); assert.deepEqual([s.status, s.data.code], [423, 'script_locked']); assert.match(s.data.error, /colored pages/);
  const vs = (await api('GET', '/versions')).data.versions; assert.equal((await w.call('POST', `/api/editor/versions/${vs.at(-1).id}/restore`, {}, S.joey)).status, 423);
  assert.equal((await api('PUT', '/lock', { locked: false }, S.joey)).data.code, 'script_locked'); assert.equal((await api('POST', '/revisions', {}, S.may)).status, 403, 'not the writer, not a producer');
  assert.equal((await api('POST', '/comments', { elementId: S.els[0].id, body: 'Still fine to talk about it.' }, S.may)).status, 200);
  await on('review_lock', false); assert.equal((await save((l) => l)).status, 423, 'the lock outlives the switch'); await on('review_lock');
});

test('each round takes the next color, marks what changed, and closes again', async () => {
  const r = await api('POST', '/revisions', { name: 'Green' }); assert.equal(r.data.name, 'Blue', 'the order isn\'t up to anyone');
  assert.equal((await save((l) => { const k = l.map((e, i) => (i === 1 ? { ...e, text: 'June waits all night.' } : e)); k.splice(2, 0, el('scene', 'EXT. ROAD - NIGHT'), el('action', 'Headlights.')); return k; }, S.may)).status, 200, 'anyone who writes can, while the round is open');
  let d = await now(); assert.deepEqual(d.content.elements.filter((e) => e.type === 'scene').map((e) => e.sceneNumber), ['1', '1A', '2', '3']); assert.deepEqual(d.content.elements.filter((e) => e.revision).map((e) => e.text), ['June waits all night.', 'EXT. ROAD - NIGHT', 'Headlights.']);
  assert.equal((await api('DELETE', '/revisions')).status, 200); d = await now(); assert.ok(d.revision.sets[0].finishedAt); assert.ok(isShut(d)); assert.equal((await save((l) => l)).status, 423); assert.ok((await api('GET', '/versions')).data.versions.some((v) => v.label === 'Blue pages'));
  assert.equal((await api('POST', '/revisions', {}, S.joey)).data.name, 'Pink');
  const white = (await api('GET', '/versions')).data.versions.find((v) => v.label === 'White: the locked draft'); assert.equal((await w.call('POST', `/api/editor/versions/${white.id}/restore`, {}, S.joey)).status, 200);
  d = await now(); const by = (n) => d.content.elements.find((e) => e.sceneNumber === n); assert.ok(by('1A').omitted, 'a scene that\'s gone keeps its number'); assert.equal(by('1A').revision, 'Pink'); assert.equal(d.content.elements[1].revision, 'Pink'); assert.equal(d.content.elements[1].text, 'June waits. No boat.');
  assert.ok((await w.db.prepare(`select count(*) as n from activity_log where action in ('script_locked', 'script_writer_named', 'script_reviewed')`).first()).n >= 5);
});
