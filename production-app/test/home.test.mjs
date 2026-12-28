// A dashboard for each person: its switch, what's waiting on whom, their days, and opening their own call sheet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction, daysAgo } from './harness.mjs';
import { ahead, board, headline, say } from '../native/src/lib/home.js';
import { scheduleAll } from '../native/src/lib/schedule.js';
import { teamNeeds, yourNeeds } from '../worker/src/needs.js';

let w, S; const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const home = async (who) => (await w.call('GET', '/api/me/home', undefined, who)).data; const kinds = (h) => h.needs.map((n) => n.kind).sort(); const soon = daysAgo(-5);
before(async () => { w = await startWorker('home'); S = await seedProduction(w, { modules: ['cast', 'calls'] }); });
after(async () => { await w?.dispose(); });

test('it has its own switch, off, and nothing about signing in changes until it is on', async () => {
  const m = (await w.call('GET', '/api/admin', undefined, S.dana)).data.modules.find((x) => x.id === 'my_dashboard'); assert.deepEqual([m.enabled, m.label], [false, 'A dashboard for each person']); assert.ok(!(await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.some((x) => x.id === 'my_dashboard'), 'it belongs to a person, so no project switches it');
  assert.equal((await home(S.joey)).code, 'module_off'); assert.equal((await w.call('GET', '/api/me', undefined, S.joey)).data.user.homeOn, false);
  await on('my_dashboard'); assert.equal((await w.call('GET', '/api/me', undefined, S.joey)).data.user.homeOn, true); assert.equal((await w.call('GET', '/api/me/home')).status, 401);
});
test('everyone sees their own things and nobody else\'s', async () => {
  const joey = await home(S.joey); assert.deepEqual([joey.studios.map((s) => [s.name, s.role, s.projects.length]), joey.work, joey.projects[0].title], [[['First Frame Films', 'owner', 1]], [], 'Static Bloom']);
  const ava = await home(S.avaTok); assert.deepEqual([ava.studios, ava.work.map((p) => [p.project, p.role, p.status]), kinds(ava)], [[], [['Static Bloom', 'June', 'Signed']], []]);
  assert.deepEqual(ava.projects[0].dates, { shootStart: '2026-12-01' }); assert.equal(ava.projects[0].status, undefined, 'cast see when they shoot, not the studio\'s plan'); assert.ok(!JSON.stringify(ava).includes('Priya'));
  const dana = await home(S.dana); assert.deepEqual([dana.studios, dana.work, dana.projects], [[], [], []], 'a Super Admin\'s own dashboard is only theirs');
  const far = await home(await w.emailSignIn('far@example.com', 'Far Away')); assert.deepEqual([far.needs, far.days, far.work, far.studios, far.projects], [[], [], [], [], []]);
});
test('each step of an invite waits on the right person', async () => {
  const add = await w.call('POST', `/api/projects/${S.project}/people`, { kind: 'actor', name: 'Lu Ray', email: 'lu@example.com', role: 'Bea' }, S.joey); const { id } = add.data; const lu = await w.emailSignIn('lu@example.com', 'Lu Ray');
  await w.call('POST', `/api/invite/${add.data.inviteLink.split('/invite/')[1]}/accept`, {}, lu); assert.deepEqual([kinds(await home(lu)), kinds(await home(S.joey))], [['profile'], []]);
  await w.call('POST', `/api/me/work/${id}/profile`, { legalName: 'Lu Ray', noImdb: true }, lu); assert.deepEqual([kinds(await home(lu)), kinds(await home(S.joey))], [[], ['memo_out']]);
  await w.call('PATCH', `/api/people/${id}`, { deal: { compensation: ['credit'], jurisdictionState: 'New York', jurisdictionCounty: 'Kings', ipOwner: 'FFF', productionCompany: 'FFF', producerName: 'J', workCopyTimeframe: '30 days' } }, S.joey);
  assert.equal((await w.call('POST', `/api/people/${id}/send-memo`, {}, S.joey)).status, 200); assert.deepEqual([kinds(await home(lu)), kinds(await home(S.joey))], [['memo'], []]);
  await w.call('POST', `/api/me/work/${id}/memo`, { comment: 'Two weeks, please' }, lu); const j = await home(S.joey); assert.deepEqual([kinds(j), j.needs[0].names], [['memo_change'], ['Lu Ray']]); assert.ok(!JSON.stringify(j).includes('Two weeks'), 'what they wrote stays on their card');
  await w.call('POST', `/api/me/work/${id}/memo`, { agree: true }, lu); assert.deepEqual([kinds(await home(lu)), kinds(await home(S.joey))], [['sign'], []]);
  await w.call('POST', `/api/me/work/${id}/sign`, { typedName: 'Lu Ray', confirm: true }, lu); assert.deepEqual([kinds(await home(lu)), kinds(await home(S.joey))], [[], ['countersign']]);
  const vi = await w.emailSignIn('vi@example.com', 'Vi Lane'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'vi@example.com', role: 'viewer' }, S.joey); assert.deepEqual(kinds(await home(vi)), [], 'a viewer can\'t countersign, so it isn\'t waiting on them');
  await on('cast', false); assert.deepEqual(kinds(await home(S.joey)), []); await on('cast');
});
test('a call sheet shows to the team while it\'s written, and to cast and crew once it\'s sent, at their own time', async () => {
  const { id } = (await w.call('POST', `/api/projects/${S.project}/callsheets`, { date: soon, totalDays: 2 }, S.joey)).data; await w.call('PATCH', `/api/callsheets/${id}`, { data: { general: 420, precalls: { Camera: 30 }, location: 'The roof' } }, S.joey); await w.call('PATCH', `/api/people/${S.ava}`, { callOffset: 45 }, S.joey);
  const draft = (await home(S.joey)).days[0]; assert.deepEqual([draft.sent, draft.call, draft.opens], [false, null, false]); assert.deepEqual((await home(S.avaTok)).days, []); assert.equal((await w.call('GET', `/api/me/calls/${id}`, undefined, S.avaTok)).status, 404);
  await on('cs_confirm'); const p = await w.call('POST', `/api/callsheets/${id}/publish`, {}, S.joey); assert.equal(p.status, 200, JSON.stringify(p.data));
  const of = async (who) => { const d = (await home(who)).days[0]; return [d.call, d.yours, d.confirmed, d.opens]; }; assert.deepEqual([await of(S.avaTok), await of(S.priyaTok), await of(S.joey)], [[465, true, false, true], [390, true, false, true], [420, false, false, true]]);
  const mine = (await w.call('GET', `/api/me/calls/${id}`, undefined, S.avaTok)).data; assert.deepEqual([mine.you.personId, mine.data.location, 'waiting' in mine], [S.ava, 'The roof', false]); assert.equal((await w.call('GET', `/api/me/calls/${id}`, undefined, S.dana)).status, 404, 'not one of theirs');
  assert.equal((await w.call('POST', `/api/me/calls/${id}/confirm`, {}, S.avaTok)).status, 200); assert.deepEqual([(await of(S.avaTok))[2], (await of(S.priyaTok))[2]], [true, false]);
  const seen = (await w.call('GET', `/api/callsheets/${id}`, undefined, S.joey)).data.recipients.find((r) => r.person_id === S.ava); assert.ok(seen.confirmed_at && seen.first_viewed_at, 'the producer sees both');
  await w.call('POST', `/api/callsheets/${id}/publish`, {}, S.joey); assert.equal((await of(S.avaTok))[2], false, 'a revised sheet is confirmed again');
  await on('calls', false); assert.deepEqual((await home(S.avaTok)).days, []); assert.equal((await w.call('GET', `/api/me/calls/${id}`, undefined, S.avaTok)).data.code, 'module_off'); await on('calls');
});
test('hours and rates show only while their modules are on, on the side they wait on', async () => {
  await on('rates'); await on('timecards'); const day = daysAgo(1); const r = await w.call('PUT', `/api/people/${S.priya}/rate`, { rate: '300', rateUnit: 'day' }, S.joey); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.deepEqual(kinds(await home(S.priyaTok)), ['rate']);
  const t = await w.call('POST', `/api/me/work/${S.priya}/timecards`, { workDate: day, call: 480, wrap: 1020, submit: true }, S.priyaTok); assert.equal(t.status, 200, JSON.stringify(t.data)); assert.ok(kinds(await home(S.joey)).includes('cards'));
  const card = (await w.db.prepare('select id from timecards').first()).id; const back = await w.call('POST', `/api/timecards/${card}/reject`, { reason: 'Add your meal' }, S.joey); assert.equal(back.status, 200, JSON.stringify(back.data));
  assert.deepEqual([kinds(await home(S.priyaTok)), kinds(await home(S.joey)).includes('cards')], [['card_back', 'rate'], false]); await on('rates', false); await on('timecards', false); assert.deepEqual(kinds(await home(S.priyaTok)), []);
});
test('people asking for access wait on a Super Admin, and a project that\'s put away drops off', async () => {
  const ask = await w.emailSignIn('ask@example.com', 'Ask Er'); assert.equal((await w.call('POST', '/api/access/request', { note: 'hi' }, ask)).status, 200); assert.deepEqual((await home(S.dana)).needs, [{ kind: 'access', n: 1 }]); assert.ok(!kinds(await home(S.joey)).includes('access'));
  await w.db.prepare("update projects set archived_at = '2026-12-01'").run(); const j = await home(S.joey); assert.deepEqual([j.projects, j.days, j.needs, (await home(S.avaTok)).work], [[], [], [], []]);
});

test('what a producer owes shows two weeks ahead, late things say so, and a copy with a problem isn\'t asked about again', () => {
  const p = (name, daysLeft, more = {}) => ({ name, status: 'Signed', items: [{ due: `2027-01-${10 + daysLeft}`, daysLeft, late: daysLeft < 0, deliveredAt: null, ...more }] });
  assert.deepEqual(teamNeeds({ people: [p('A', 14), p('B', 15), p('C', 3), { ...p('D', 1), status: 'Invited' }, p('E', 2, { deliveredAt: 'x' })] }), [{ kind: 'copies', n: 2, names: ['A', 'C'], due: '2027-01-13', late: false }]); assert.equal(teamNeeds({ people: [p('A', -1)] })[0].late, true);
  const d = (kind, at, more) => ({ kind, delivered_at: at, received_at: null, problem: null, ...more }); assert.deepEqual(yourNeeds({ status: 'Wrapped', deliveries: [d('full', '1')] }), [{ kind: 'got_copy' }]);
  assert.deepEqual(yourNeeds({ status: 'Wrapped', deliveries: [d('full', '1', { problem: 'No sound' })] }), []); assert.deepEqual(yourNeeds({ status: 'Wrapped', deliveries: [d('full', '1'), d('full', '2', { received_at: '3' })], credit: { submitted: 1 } }), [{ kind: 'credit_live' }]); assert.deepEqual(yourNeeds({ status: 'Invited', rate: { accepted: false } }), [{ kind: 'profile' }]);
});
test('every kind of thing has words and a place to do it', () => {
  const at = { projectId: 'x', project: 'Static Bloom' }; const names = ['Cal', 'Rhea', 'Mara'];
  for (const kind of ['access', 'own_profile', 'profile', 'memo', 'sign', 'rate', 'card_back', 'receipt_back', 'got_copy', 'credit_live', 'countersign', 'memo_change', 'memo_out', 'copies', 'cards', 'receipts', 'call']) { const s = say({ kind, ...at, n: 5, names, personId: 'p', id: 'c', due: '2027-01-02', date: '2027-01-02', call: 420 }); assert.ok(s.ask && s.why && s.to.startsWith('/') && s.icon, kind); assert.ok(!/undefined|NaN/.test(JSON.stringify(s)), kind); }
  assert.equal(say({ kind: 'countersign', ...at, n: 5, names }).ask, 'Countersign for Cal, Rhea, Mara and 2 more'); assert.equal(say({ kind: 'memo_out', ...at, n: 2, names: ['Cal', 'Rhea'] }).ask, 'Send Cal and Rhea their deal memos'); assert.equal(say({ kind: 'new one' }), undefined);
  assert.deepEqual([headline(0), headline(1), headline(12)], ['Nothing needs you right now', 'One thing needs you', '12 things need you']);
});
test('late things come first, then your own, and the next day you\'re called stands on its own', () => {
  const days = [{ id: 'd0', date: '2027-01-14', sent: false }, { id: 'd1', date: '2027-01-15', sent: true, confirmed: false, call: 420, project: 'A' }, { id: 'd2', date: '2027-01-16', sent: true, confirmed: false, call: 420, project: 'A' }];
  const b = board({ needs: [{ kind: 'cards', n: 1, projectId: 'x', project: 'A' }, { kind: 'copies', n: 1, names: ['C'], due: '2027-01-01', late: true, projectId: 'x', project: 'A' }, { kind: 'memo', personId: 'p', project: 'B' }], days }, { profile: false, now: new Date(2027, 0, 14, 9) });
  assert.deepEqual([b.next.id, b.later.map((d) => d.id), b.needs.map((n) => n.ask)], ['d1', ['d0', 'd2'], ['Send C their copy', 'Confirm your call', 'Read your deal memo', 'Fill in your profile', 'Check 1 timecard']]);
  const night = [{ date: '2027-01-15', wrap: 1560 }, { date: '2027-01-15', wrap: 1200 }]; assert.equal(ahead(night, new Date(2027, 0, 16, 1)).length, 1); assert.equal(ahead(night, new Date(2027, 0, 16, 3)).length, 0);
});
test('every project gets a line on one schedule, the soonest first, and one with no dates isn\'t on it', () => {
  const now = Date.parse('2026-12-27T12:00:00Z'); const p = (id, shootStart, more = {}) => ({ id, title: id, created_at: '2025-01-01', dates: { shootStart, ...more } });
  const s = scheduleAll([p('late', '2027-03-01'), p('soon', '2027-01-15', { lock: '2027-02-15' }), p('none'), p('old', '2026-01-01')], now); assert.deepEqual(s.rows.map((r) => r.key), ['soon', 'late']);
  for (const r of s.rows) for (const k of r.clips) assert.ok(k.x >= 0 && k.x + k.w <= 1.0001, `${r.key} ${k.label} stays on the strip`); assert.ok(s.today > 0 && s.today < 0.45); assert.equal(scheduleAll([p('none')], now), null);
});
