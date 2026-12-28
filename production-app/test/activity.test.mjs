// The activity log: its switch, a sentence for everything the app writes, one studio's log, one account's log, and what a Super Admin hears about.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { startWorker, seedProduction } from './harness.mjs';
import { actionsOf, asAdmin, baseOf, KINDS, kindOf, NEWS, NOT_FOR_STUDIOS, sentence, tell, withOlder } from '../web/src/lib/activity.js';
import { byDay, foldRows } from '../native/src/lib/activity.js';
import { board, say } from '../native/src/lib/home.js';

let w, S; const on = async (m, enabled = true, who = S.dana) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, who)).status, 200);
const log = async (q = '', who = S.dana) => (await w.call('GET', `/api/admin/log${q}`, undefined, who)).data; const me = async (who) => (await w.call('GET', '/api/me', undefined, who)).data.user; const says = (r) => r.map((x) => sentence(x));
before(async () => { w = await startWorker('activity'); S = await seedProduction(w, { modules: ['cast'] }); });
after(async () => { await w?.dispose(); });

test('it has its own switch, off, no project switches it, and only a Super Admin reads all of it', async () => {
  const m = (await w.call('GET', '/api/admin', undefined, S.dana)).data.modules.find((x) => x.id === 'activity_log'); assert.deepEqual([m.enabled, m.label], [false, 'Activity log for every studio and account']);
  assert.ok(!(await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.some((x) => x.id === 'activity_log')); assert.equal((await log()).code, 'module_off'); assert.equal((await me(S.dana)).activityNew, null); assert.equal((await me(S.joey)).activityNew, undefined);
  await on('activity_log'); assert.ok((await log()).rows.length > 5); assert.equal((await w.call('GET', '/api/admin/log', undefined, S.joey)).status, 403, 'a studio\'s owner doesn\'t read the whole log'); assert.equal((await w.call('GET', `/api/admin/log?studio=${S.studio}`, undefined, S.joey)).status, 403); assert.equal((await w.call('GET', '/api/admin/log')).status, 401);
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
test('a studio\'s owner reads their own studio\'s log and nobody else\'s', async () => {
  const kira = await w.community('tok-member-kira-000000000000'); const hers = (await w.call('GET', '/api/studios', undefined, kira)).data.studios.find((s) => s.name === 'Kira Films').id; const at = (id, q = '') => `/api/studios/${id}/log${q}`; const read = async (path, who) => { const r = await w.call('GET', path, undefined, who); return { status: r.status, ...r.data }; };
  const own = await read(at(S.studio), S.joey); assert.equal(own.status, 200); assert.ok(own.rows.length > 5 && own.rows.every((r) => r.studio_id === S.studio)); assert.ok(own.people.some((p) => p.name === 'Joseph A. Eulo') && own.people.every((p) => !('email' in p))); assert.deepEqual(own.projects.map((p) => p.id), [S.project]); assert.equal(own.news, undefined);
  assert.deepEqual(says((await read(at(hers), kira)).rows), ['Kira Santos started a studio, Kira Films']);
  for (const [path, who, status] of [[at(hers), S.joey, 404], [at(S.studio), kira, 404], [at(S.studio), undefined, 401], [at('nobody'), S.joey, 404], ['/api/admin/log', kira, 403], [`/api/admin/log?studio=${hers}`, kira, 403]]) { const r = await read(path, who); assert.deepEqual([r.status, r.rows], [status, undefined], path); }
  // Asking for another studio in the address, another studio's project or another studio's person never widens it.
  assert.ok((await read(at(S.studio, `?studio=${hers}`), S.joey)).rows.every((r) => r.studio_id === S.studio)); assert.deepEqual((await read(at(hers, `?project=${S.project}`), kira)).rows, []); const idOf = async (who) => (await me(who)).id;
  const dana = await idOf(S.dana); assert.deepEqual((await read(at(hers, `?person=${dana}`), kira)).rows, []); assert.deepEqual((await read(at(hers, '?person=nobody'), kira)).rows, [], 'an account that isn\'t there answers the same'); assert.deepEqual((await read(at(hers, `?before=99999999&studio=${S.studio}`), kira)).rows.map((r) => r.studio_id), [hers]);
  // What a Super Admin does in their studio shows, with who it was.
  const by = (await read(at(S.studio, `?person=${dana}`), S.joey)).rows; assert.ok(by.length && by.every((r) => r.actor_id === dana)); assert.ok(by.some((r) => asAdmin(r) && r.actor_name === 'Dana Admin'));
});
test('only the owner: teammates don\'t read it, and being taken off the team ends it', async () => {
  const kira = await w.community('tok-member-kira-000000000000'); const id = (await me(kira)).id; const path = `/api/studios/${S.studio}/log`; const st = async (who) => (await w.call('GET', `/api/studios/${S.studio}`, undefined, who)).data;
  for (const role of ['viewer', 'editor', 'producer']) { await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'kira@example.com', role }, S.joey); const r = await w.call('GET', path, undefined, kira); assert.deepEqual([r.status, r.data.rows], [403, undefined], role); assert.equal((await st(kira)).apps.log, false); }
  await w.db.prepare("update studio_members set role = 'owner' where studio_id = ?1 and user_id = ?2").bind(S.studio, id).run(); assert.equal((await w.call('GET', path, undefined, kira)).status, 200); await w.call('DELETE', `/api/studios/${S.studio}/team/${id}`, undefined, S.joey); assert.equal((await w.call('GET', path, undefined, kira)).status, 404);
  assert.deepEqual([(await st(S.joey)).apps.log, (await st(S.dana)).apps.log, (await w.call('GET', path, undefined, S.dana)).status], [true, true, 200]);
  await on('activity_log', false); assert.deepEqual([(await st(S.joey)).apps.log, (await w.call('GET', path, undefined, S.joey)).data.code], [false, 'module_off']); await on('activity_log');
});
test('a report about something in the studio stays between Super Admins', async () => {
  await w.db.prepare('insert into activity_log (actor_id, studio_id, action, detail) values (?1, ?2, \'admin_report_closed\', \'{"report":"r1","kind":"story","outcome":"removed"}\')').bind((await me(S.dana)).id, S.studio).run(); assert.ok(NOT_FOR_STUDIOS.includes('admin_report_closed'));
  for (const q of ['', '?kind=access', `?person=${(await me(S.dana)).id}`]) assert.ok(!(await w.call('GET', `/api/studios/${S.studio}/log${q}`, undefined, S.joey)).data.rows.some((r) => /report_closed/.test(r.action)), q);
  assert.ok((await log(`?studio=${S.studio}`)).rows.some((r) => r.action === 'admin_report_closed'), 'they still see it themselves');
});
test('long logs come a page at a time', async () => {
  for (let i = 0; i < 70; i += 1) await w.db.prepare('insert into activity_log (studio_id, action, detail) values (?1, \'cot_defaults_saved\', \'{}\')').bind(S.studio).run();
  const a = await log(`?studio=${S.studio}`); assert.deepEqual([a.rows.length, a.more], [60, true]); const b = await log(`?studio=${S.studio}&before=${a.rows.at(-1).id}`); assert.ok(b.rows.length > 10 && !b.more && b.rows[0].id < a.rows.at(-1).id);
  const own = async (q) => (await w.call('GET', `/api/studios/${S.studio}/log${q}`, undefined, S.joey)).data; const c = await own(''); const d = await own(`?before=${c.rows.at(-1).id}`); assert.deepEqual([c.rows.length, c.more, d.more, d.people], [60, true, false, undefined]); assert.ok(d.rows.every((r) => r.studio_id === S.studio));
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

test('Show older is offered from the start, and older entries stay with the filters they were asked for', () => {
  const first = { rows: [{ id: 9 }, { id: 8 }], more: true }; const ids = (x) => x.rows.map((r) => r.id);
  assert.deepEqual(withOlder(undefined, null, ''), { rows: [], more: false });
  assert.equal(withOlder(first, null, '').more, true); assert.equal(withOlder({ ...first, more: false }, null, '').more, false);
  const older = { key: '', rows: [{ id: 7 }], more: false };
  assert.deepEqual(ids(withOlder(first, older, '')), [9, 8, 7]); assert.equal(withOlder(first, older, '').more, false);
  assert.deepEqual(ids(withOlder(first, older, 'kind=money')), [9, 8]); assert.equal(withOlder(first, older, 'kind=money').more, true);
});
