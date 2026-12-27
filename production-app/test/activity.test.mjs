// The activity log: its switch, a sentence for everything the app writes, one studio's log, one account's log, and what a Super Admin hears about.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { startWorker, seedProduction } from './harness.mjs';
import { actionsOf, asAdmin, baseOf, KINDS, kindOf, NEWS, sentence, tell } from '../web/src/lib/activity.js';
import { byDay, foldRows } from '../native/src/lib/activity.js';
import { board, say } from '../native/src/lib/home.js';

let w, S; const on = async (m, enabled = true, who = S.dana) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, who)).status, 200);
const log = async (q = '', who = S.dana) => (await w.call('GET', `/api/admin/log${q}`, undefined, who)).data; const me = async (who) => (await w.call('GET', '/api/me', undefined, who)).data.user; const says = (r) => r.map((x) => sentence(x));
before(async () => { w = await startWorker('activity'); S = await seedProduction(w, { modules: ['cast'] }); });
after(async () => { await w?.dispose(); });

test('it has its own switch, off, no project switches it, and only a Super Admin reads it', async () => {
  const m = (await w.call('GET', '/api/admin', undefined, S.dana)).data.modules.find((x) => x.id === 'activity_log'); assert.deepEqual([m.enabled, m.label], [false, 'Activity log for every studio and account']);
  assert.ok(!(await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.some((x) => x.id === 'activity_log')); assert.equal((await log()).code, 'module_off'); assert.equal((await me(S.dana)).activityNew, null); assert.equal((await me(S.joey)).activityNew, undefined);
  await on('activity_log'); assert.ok((await log()).rows.length > 5); assert.equal((await w.call('GET', '/api/admin/log', undefined, S.joey)).status, 403, 'a studio\'s owner doesn\'t read it'); assert.equal((await w.call('GET', `/api/admin/log?studio=${S.studio}`, undefined, S.joey)).status, 403); assert.equal((await w.call('GET', '/api/admin/log')).status, 401);
});
test('everything the server writes down has its own sentence', () => {
  const src = readdirSync('worker/src/modules').map((f) => readFileSync(`worker/src/modules/${f}`, 'utf8')).join('\n'); const found = new Set();
  for (const m of src.matchAll(/action: (.*?)(?:, detail| \}\))/g)) for (const q of m[1].matchAll(/'([a-z]+(?:_[a-z]+)+)'/g)) found.add(q[1]);
  for (const m of src.matchAll(/(?:const action = |transition\(env, actor, person, project, asAdmin, |note\()([^;\n]*)/g)) for (const q of m[1].matchAll(/'([a-z]+(?:_[a-z]+)+|wrapped)'/g)) found.add(q[1]);
  for (const k of ['person', 'place', 'gear']) found.add(`list_${k}_added`); for (const k of ['let_in', 'dismiss', 'remove']) found.add(`admin_access_${k}`); found.add('admin_story_edited');
  assert.ok(found.size > 100, `${found.size} found`); const known = new Set(KINDS.flatMap(([k]) => actionsOf(k))); assert.deepEqual([...found].filter((a) => !known.has(a)), []);
  for (const a of known) { const s = sentence({ action: a, actor_id: 'x', actor_name: 'Ava', detail: { name: 'N', title: 'T', person: 'P', email: 'e', user: 'e', kind: 'crew', date: '2026-12-01', day: 1, amount: '$5', vendor: 'V', planned: '$5', line: 'L', from: 'F', to: '2026-12-02' } }); assert.ok(!/undefined|NaN|_|  /.test(s), s); }
  for (const a of NEWS) assert.ok(known.has(a), a);
});
test('the sentences read as people would say them', () => {
  const t = (action, detail = {}, more = {}) => sentence({ action, detail, actor_id: 'u', actor_name: 'Sam Rivera', ...more });
  assert.equal(t('timecard_approved', { person: 'Cal Ortiz', date: '2026-12-25' }), 'Sam Rivera approved Cal Ortiz\'s timecard for Dec 25'); assert.equal(t('person_signed', { person: 'Sam Rivera' }), 'Sam Rivera signed their agreement');
  assert.equal(t('admin_invited_person', { name: 'Lu', kind: 'crew' }), 'Sam Rivera invited Lu to the crew'); assert.equal(baseOf('admin_removed_teammate'), 'teammate_removed'); assert.equal(t('teammate_removed', { userId: 'x' }, { about_name: 'Ana Ruiz' }), 'Sam Rivera took Ana Ruiz off the team');
  assert.equal(t('project_edited', ['dates', 'status']), 'Sam Rivera changed the film\'s key dates and where the film stands'); assert.equal(sentence({ action: 'module_switched', detail: { module: 'cast', enabled: false }, actor_id: 'u', actor_name: 'Sam' }, { cast: 'Cast & Crew' }), 'Sam switched Cast & Crew off for the project');
  assert.equal(t('rate_set', { person: 'Cal Ortiz', rate: '$450.00/day' }), 'Sam Rivera set Cal Ortiz\'s rate', 'the figure stays out'); assert.equal(sentence({ action: 'guardian_signed', detail: { person: 'Ivy' }, actor_id: null }), 'A guardian signed for Ivy');
  assert.equal(sentence({ action: 'account_deleted', detail: {}, actor_id: null }), 'An account was deleted on its day'); assert.equal(t('admin_user_changed', { user: 'a@b.co', paidUntil: '2027-03-01' }), 'Sam Rivera let a@b.co start studios until Mar 1, 2027');
  assert.deepEqual([asAdmin({ action: 'admin_cot_fixed', studio_id: 's' }), asAdmin({ action: 'admin_app_module', studio_id: null }), kindOf('admin_published_call_sheet')], [true, false, 'shoot']); assert.equal(tell({ action: 'something_new', detail: {}, actor_id: null }).did, 'something new');
});
test('one studio\'s log, one account\'s log, and one kind at a time', async () => {
  const kira = await w.community('tok-member-kira-000000000000'); const other = (await w.call('POST', '/api/studios', { name: 'Kira Films' }, kira)).data.id; const idOf = async (who) => (await me(who)).id;
  await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'kira@example.com', role: 'editor' }, S.joey); await w.call('DELETE', `/api/studios/${S.studio}/team/${await idOf(kira)}`, undefined, S.joey);
  const one = (await log(`?studio=${other}`)).rows; assert.deepEqual([says(one), one[0].studio_name], [['Kira Santos started a studio, Kira Films'], 'Kira Films']); assert.ok((await log(`?studio=${S.studio}`)).rows.every((r) => r.studio_id === S.studio));
  const hers = says((await log(`?person=${await idOf(kira)}`)).rows); assert.deepEqual(hers, ['Joseph A. Eulo took Kira Santos off the team', 'Joseph A. Eulo added kira@example.com to the team as an editor', 'Kira Santos started a studio, Kira Films'], 'what she did, and what was done to her account');
  assert.equal((await w.call('GET', '/api/admin/log?person=nobody', undefined, S.dana)).status, 404); const people = (await log(`?studio=${S.studio}&kind=people`)).rows; assert.ok(people.length && people.every((r) => kindOf(r.action) === 'people')); assert.ok((await log(`?kind=nonsense`)).rows.length);
  await w.call('PATCH', `/api/projects/${S.project}`, { title: 'Static Bloom' }, S.dana); const r = (await log(`?person=${await idOf(S.dana)}&kind=studio`)).rows[0]; assert.deepEqual([sentence(r), asAdmin(r), r.project_title], ['Dana Admin changed the title', true, 'Static Bloom']);
});
test('long logs come a page at a time', async () => {
  for (let i = 0; i < 70; i += 1) await w.db.prepare('insert into activity_log (studio_id, action, detail) values (?1, \'cot_defaults_saved\', \'{}\')').bind(S.studio).run();
  const a = await log(`?studio=${S.studio}`); assert.deepEqual([a.rows.length, a.more], [60, true]); const b = await log(`?studio=${S.studio}&before=${a.rows.at(-1).id}`); assert.ok(b.rows.length > 10 && !b.more && b.rows[0].id < a.rows.at(-1).id);
});
test('a Super Admin hears about what matters, until they\'ve looked', async () => {
  await on('my_dashboard'); const need = async (who = S.dana) => (await w.call('GET', '/api/me/home', undefined, who)).data.needs.find((n) => n.kind === 'news'); const first = await log(); assert.deepEqual(says(first.news), ['Kira Santos started a studio, Kira Films', 'Joseph A. Eulo started a studio, First Frame Films']);
  assert.equal((await me(S.dana)).activityNew, 2); assert.deepEqual([say(await need()).ask, say(await need()).to], ['Look at 2 new things in the activity log', '/admin/activity']); assert.equal(await need(S.joey), undefined);
  assert.equal((await w.call('PUT', '/api/admin/log/seen', { upTo: 'all' }, S.dana)).status, 400); assert.equal((await w.call('PUT', '/api/admin/log/seen', { upTo: 5 }, S.joey)).status, 403); await w.call('PUT', '/api/admin/log/seen', { upTo: first.newest }, S.dana); assert.equal((await me(S.dana)).activityNew, 0); assert.equal(await need(), undefined);
  const kira = await me(await w.community('tok-member-kira-000000000000')); await w.db.prepare('insert into activity_log (actor_id, action) values (?1, \'account_deletion_requested\')').bind(kira.id).run(); await w.db.prepare('insert into activity_log (actor_id, action) values (?1, \'studio_created\')').bind((await me(S.dana)).id).run();
  const n = say(await need()); assert.deepEqual([n.ask, n.why], ['Kira Santos asked to delete their account', 'New in the activity log'], 'one thing says what it is, and their own doings aren\'t news to them');
  await w.call('PUT', '/api/admin/log/seen', { upTo: 1 }, S.dana); assert.equal((await me(S.dana)).activityNew, 1, 'it never moves back or skips ahead'); await w.call('PUT', '/api/admin/log/seen', { upTo: 99999999 }, S.dana); assert.equal((await me(S.dana)).activityNew, 0);
  await w.db.prepare('insert into activity_log (actor_id, action) values (null, \'account_deleted\')').run(); assert.equal((await me(S.dana)).activityNew, 1); await on('activity_log', false); assert.deepEqual([(await me(S.dana)).activityNew, await need()], [null, undefined]); await on('activity_log');
});
test('the app shows them by day, with a run of the same thing folded into one line', () => {
  const now = new Date(2026, 11, 27, 15); const at = (d, h) => new Date(2026, 11, d, h).toISOString(); const row = (id, action, d, more) => ({ id, action, at: at(d, 12), actor_id: 'a', project_id: 'p', detail: {}, ...more });
  const days = byDay([row(9, 'budget_line_added', 27), row(8, 'budget_line_added', 27), row(7, 'budget_line_added', 27, { actor_id: 'b' }), row(6, 'budget_line_added', 26), row(5, 'memo_sent', 24)], now);
  assert.deepEqual(days.map((d) => [d.name, d.runs.map((r) => r.map((x) => x.id))]), [['Today', [[9, 8], [7]]], ['Yesterday', [[6]]], ['Thursday, Dec 24', [[5]]]]); assert.deepEqual(foldRows([]), []);
  assert.equal(board({ needs: [{ kind: 'news', n: 1, latest: { action: 'studio_created', actor_id: 'x', actor_name: 'Lu', detail: { name: 'Lu Films' } } }] }).needs[0].ask, 'Lu started a studio, Lu Films');
});
