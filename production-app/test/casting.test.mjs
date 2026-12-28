// Casting and the union check (modules 'casting' and 'union_check'): the roles and pages from the script, the notice, who may see and
// write what, which union agreement fits a film, and what happens when the union's pages change or won't open.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../web/src/lib/casting.js';
import * as U from '../web/src/lib/unionCheck.js';
import { answerOf, inviteFor, latestLine, makeCasting, minutesIn, onList, priceIn, sidesPage } from '../native/src/lib/casting.js';
import { noticePaper, rolesPaper, unionPaper } from '../native/src/lib/binderPapers.js';
import { openScreens } from '../native/src/lib/screens.js';
import { startWorker, seedProduction } from './harness.mjs';

const scene = (number, eighths, body, characters = [], more = {}) => ({ id: `s${number}`, number: String(number), heading: `INT. ROOM ${number} - DAY`, eighths, characters, body, ...more });
const SCENES = [scene(1, 12, 'INT. ROOM 1 - DAY\n\nAna waits.\n\nANA\nI said six words right here.\n\nBEN (O.S.)\nNo.', ['ANA', 'BEN']), scene(2, 30, 'INT. ROOM 2 - DAY\n\nANA (CONT\'D)\n(quietly)\nThis one is by far the longest speech in the whole film.', ['ANA']), scene(3, 4, 'INT. ROOM 3 - DAY\n\nBEN\nYes.', ['BEN', 'CLERK']), scene(4, 4, 'OMITTED', ['GHOST'], { heading: 'OMITTED' })];
const film = { title: 'Six Words', type: 'Short', studio: 'Lantern', logline: '', dates: { start: '2027-01-15', end: '2027-01-17' } };

test('roles come from the script and the character bible, once each', () => {
  const o = C.offered({ scenes: SCENES, people: [{ name: 'Ana', about: 'Never late', want: 'To be asked.' }, { name: 'The Aunt', about: '' }] }); assert.deepEqual(o.map((x) => x.name), ['Ana', 'Ben', 'Clerk', 'The Aunt']);
  assert.equal(o[0].about, 'Never late. Wants to be asked.'); assert.equal(o[0].type, 'Lead'); assert.equal(C.typeFor('CLERK', SCENES), 'Supporting', 'in the film without a line, so nobody guesses'); assert.deepEqual(C.offered({ scenes: SCENES }, [C.newRole({ name: 'ana' }), C.newRole({ name: 'The Ben ' })]).map((x) => x.name), ['Clerk'], 'The Ben and Ben are one part'); assert.equal(C.sameName('The', ''), false);
});
test('the pages to read are where they say the most, short enough to learn, and theirs to change', () => {
  assert.deepEqual(C.suggestSides('Ana', SCENES), ['2'], 'the longest one is already near four pages'); assert.deepEqual(C.suggestSides('BEN', SCENES), ['1', '3']); assert.deepEqual(C.suggestSides('Clerk', SCENES), []);
  const r = C.newRole({ name: 'Ana' }); assert.deepEqual(C.sidesOf({ ...r, scenes: ['1', '9'] }, SCENES).map((s) => s.number), ['1'], 'a scene that left the script is left out'); assert.deepEqual(C.sidesOf({ ...r, scenes: [] }, SCENES), []);
  const html = sidesPage(r, C.sidesOf({ ...r, scenes: ['1'] }, SCENES), 'Six Words'); assert.match(html, /six words right here/); assert.doesNotMatch(html, /longest speech/, 'nothing else from the script');
});
test('the notice says what the film says, and leaves a blank where nobody has', () => {
  const now = { ...C.EMPTY, roles: [C.newRole({ name: 'Ana', type: 'Lead', about: 'Never late.' }), C.newRole({ name: 'Ben', who: 't1' })], tries: [C.newTry({ id: 't1', name: 'X' })] }; const t = C.draftNotice(now, film);
  assert.match(t, /Shoots: January 15 to 17, 2027/); assert.match(t, /Ana \(lead\)\nNever late\./); assert.doesNotMatch(t, /Ben/, 'a part that\'s gone isn\'t offered'); assert.match(t, /Actor's Bill of Rights Agreement/); assert.match(t, /indie film collective/); assert.doesNotMatch(t, /\bfree\b/i); assert.equal(C.blanks(t).length, 3);
  assert.deepEqual(C.blanks(C.draftNotice({ ...now, place: 'Newark', pay: '$100 a day', reply: 'cast@example.test' }, film)), []); assert.equal(C.noticeOf({ ...now, notice: 'Mine' }, film), 'Mine'); assert.match(C.draftNotice(now, { ...film, type: 'Documentary', dates: {} }), /A documentary from Lantern[^]*\[shoot dates\]/);
  assert.equal(C.whenLine({ start: '2027-01-30', end: '2027-02-02' }), 'January 30 to February 2, 2027'); assert.equal(C.whenLine({ start: '2026-12-30', end: '2027-01-02' }), 'December 30, 2026 to January 2, 2027');
});
test('someone under 18 is reached through their guardian, and their own phone is never kept', () => {
  const [kid, grown] = C.cleanCasting({ tries: [{ id: 'a', name: 'Kid', minor: true, phone: '555 0100', email: 'kid@example.test', guardian: 'Pat Lee', guardianEmail: 'pat@example.test' }, { id: 'b', name: 'Grown', phone: '555 0101', guardian: 'No one' }] }).tries;
  assert.deepEqual([kid.phone, kid.email, kid.guardian, grown.phone, grown.guardian], ['', '', 'Pat Lee', '555 0101', '']); assert.match(C.askText(kid, { title: 'Six Words', roles: [{ name: 'Ana' }] }), /^Hi Pat,[^]*We'd love Kid to read for Ana/);
});
test('only a web address opens, and nothing odd is kept', () => {
  assert.equal(C.linkOf('drive.google.com/x'), 'https://drive.google.com/x'); for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'nope', 'data:text/html,x']) assert.equal(C.linkOf(bad), '', bad);
  assert.throws(() => C.cleanCasting({ roles: 'x' }), /casting sheet/); assert.throws(() => C.cleanCasting({ tries: Array.from({ length: 601 }, () => ({})) }), /600 people/); const r = C.cleanCasting({ roles: [{ id: 'a', type: 'King' }, { id: 'a' }], until: '2027-13-40' }); assert.equal(r.roles[0].type, 'Supporting'); assert.notEqual(r.roles[0].id, r.roles[1].id); assert.equal(r.until, '');
});
test('opinions, the part, and letting everyone else go', () => {
  const me = { id: 'u1', name: 'Joey' }; let now = { ...C.EMPTY, roles: [C.newRole({ id: 'r', name: 'Ana' })], tries: ['a', 'b', 'c'].map((id) => C.newTry({ id, name: id, roles: ['r'], tape: id === 'c' ? 'x.test/v' : '' })) };
  now = { ...now, ...C.setMark(now, 'b', me, { say: 'yes' }) }; now = { ...now, ...C.setMark(now, 'a', me, { say: 'no', note: 'n' }) }; assert.deepEqual(C.readersOf(now, now.roles[0]).map((t) => t.id), ['b', 'c', 'a']); assert.deepEqual(C.setMark(now, 'b', me, { say: '' }).marks.map((m) => m.id), ['a|u1'], 'an empty answer goes away');
  assert.deepEqual(['a', 'c'].map((id) => C.stateOf(now, now.tries.find((t) => t.id === id), '2027-01-01')), ['seen', 'watch']); now = { ...now, ...C.setRole(now, 'r', { who: 'b' }) }; assert.equal(C.stateOf(now, now.tries[1], ''), 'chosen'); const left = C.clearOthers(now); assert.deepEqual([left.tries.map((t) => t.id), left.marks.map((m) => m.id)], [['b'], ['b|u1']]);
  assert.equal(C.dropTry(now, 'b').roles[0].who, ''); assert.deepEqual(C.dropRole(now, 'r').tries[0].roles, []); assert.equal(onList({ email: 'A@x.test', name: 'q' }, [{ id: 'p', email: 'a@X.test', name: 'z' }]).id, 'p'); assert.deepEqual(inviteFor(C.newTry({ name: 'B', email: 'b@x.test', union: 'yes' }), { name: 'Ana', type: 'Lead' }), { kind: 'actor', name: 'B', email: 'b@x.test', role: 'Ana', roleType: 'Lead', unionStatus: 'SAG-AFTRA' });
  const live = (on, at) => C.newTry({ id: `${on}${at}`, way: 'live', on, at }); assert.deepEqual(C.inOrder(C.EMPTY, [live('2027-01-05', 600), live('2027-01-04', 1100), live('2027-01-04', 95), live('2026-12-01', 5)], '2027-01-01').map((x) => x.t.id), ['2026-12-015', '2027-01-0495', '2027-01-041100', '2027-01-05600']);
});
test('two people casting at once keep both their work', () => {
  const from = { ...C.EMPTY, roles: [C.newRole({ id: 'r', name: 'Ana' })] }; const mine = { ...from, tries: [C.newTry({ id: 'a' })], pay: '$1' }; const theirs = { ...from, tries: [C.newTry({ id: 'b' })], roles: [{ ...from.roles[0], about: 'x' }] };
  const { now, clashes } = C.mergeCasting(from, mine, theirs); assert.deepEqual(clashes, []); assert.deepEqual(now.tries.map((t) => t.id).sort(), ['a', 'b']); assert.equal(now.roles[0].about, 'x'); assert.equal(now.pay, '$1');
});

const f = (more) => ({ ...U.EMPTY, ...more }); const best = (more) => U.bestFor(f(more)).best?.a.id; const usa = { usa: 'yes', school: 'no' };
test('the simplest union agreement that fits the film', () => {
  const tiny = { ...usa, budget: 1200000, none: 'yes', paid: 'no', shows: ['festivals', 'online'] }; assert.equal(best(tiny), 'micro'); assert.equal(best({ ...tiny, budget: 2000000 }), 'micro', 'twenty thousand is still in'); assert.equal(best({ ...tiny, budget: 2000001, minutes: 40 }), 'short'); assert.equal(best({ ...tiny, minutes: 12, has: ['stunts'], none: '' }), 'short'); assert.equal(best({ ...tiny, minutes: 12, shows: ['sold'] }), 'short'); assert.equal(best({ ...tiny, minutes: 90, paid: 'yes' }), 'ultra');
  assert.equal(best({ ...tiny, school: 'yes', minutes: 34 }), 'student'); assert.equal(best({ ...tiny, school: 'yes', minutes: 35 }), 'micro', 'under 35 minutes means under'); assert.equal(best({ ...usa, budget: 30000000 }), 'ultra'); assert.equal(best({ ...usa, budget: 69999900 }), 'moderate'); assert.equal(best({ ...usa, budget: 70000000, minutes: 80, shows: ['theaters'] }), 'low'); assert.equal(best({ ...usa, budget: 70000000, minutes: 80, shows: ['online'] }), 'basic'); assert.equal(best({ ...usa, budget: 200000000 }), 'basic'); assert.equal(best({ ...tiny, usa: 'no' }), 'basic');
});
test('an open question never pushes anyone to a harder agreement without saying so', () => {
  const r = U.bestFor(f({ ...usa, budget: 1200000, minutes: 10 })); assert.equal(r.best.a.id, 'short'); assert.equal(r.first.a.id, 'micro'); assert.deepEqual(r.ask, ['has', 'shows', 'paid']); const none = U.bestFor(f({})); assert.equal(none.best, null); assert.equal(none.first.a.id, 'student');
  assert.equal(U.chosenFor(f({ picked: 'ultra' }), r).a.id, 'ultra'); assert.equal(U.chosenFor(f({ picked: 'student' }), r).a.id, 'short', 'a pick that can\'t be used any more doesn\'t stand');
});
test('whether the union is needed at all, in words', () => {
  const say = (more, people = []) => answerOf(f(more), people, U.bestFor(f(more))); assert.match(say({}).big, /^Do you want/); assert.match(say({ asked: 'no' }).big, /don't need/); assert.match(say({ asked: 'no' }, [{ name: 'Ines', as: 'reading' }]).say, /^Ines is in SAG-AFTRA, and can't work/, 'a real person outweighs the answer'); assert.match(say({ ...usa, budget: 30000000 }, [{ name: 'Ines', as: 'reading' }]).big, /^Casting Ines means signing the Ultra/); assert.match(say({ ...usa, budget: 30000000 }, [{ name: 'Ines', as: 'chosen' }]).big, /^You need an agreement/);
  const all = { ...usa, asked: 'yes', budget: 30000000 }; assert.match(say(all).big, /Ultra Low Budget/); assert.equal(say(all).ok, undefined); const ok = say({ ...all, done: [{ id: 'ultra:cleared', by: 'Joey', on: '2027-01-01' }] }); assert.equal(ok.ok, true); assert.match(ok.big, /cleared/); assert.equal(say({ ...all, budget: 69000000, done: [{ id: 'ultra:cleared' }] }).ok, undefined, 'cleared for one agreement isn\'t cleared for another');
});
test('pay and the day to apply by follow the shoot', () => {
  const m = U.agreement('moderate'); assert.match(U.payFor(m, '2027-06-30'), /\$449 a day, or \$1,560 a week/); assert.match(U.payFor(m, '2027-07-01'), /\$462/); assert.match(U.payFor(m, '2030-07-01'), /aren't out yet/); assert.match(U.payFor(U.agreement('ultra'), ''), /\$257 a day until June 30, 2027/); const d = { shootStart: '2027-03-15' };
  assert.equal(U.applyBy(f({}), d, m), '2027-02-01'); assert.equal(U.applyBy(f({ firstDay: '2027-03-01' }), d, m), '2027-01-18', 'a rehearsal counts'); assert.equal(U.applyBy(f({}), d, U.agreement('micro')), ''); assert.ok(U.stepsFor(m).length > U.stepsFor(U.agreement('micro')).length);
  assert.throws(() => U.cleanCheck({ budget: 'lots' }), /as a number/); assert.deepEqual([priceIn('$12,000'), priceIn(''), priceIn('x'), minutesIn('12'), minutesIn('1.5')], [1200000, null, undefined, 12, undefined]);
});
const page = (t) => `<html><script>var x="$20,000"</script><body><h1>SAG-AFTRA</h1><p>${t}</p>${'<p>The union has agreements for films of every size.</p>'.repeat(6)}</body></html>`;
test('what a page says now against what\'s written here', () => {
  const micro = U.PAGES.find((p) => p.id === 'micro'); assert.equal(U.readPage(micro, page('Budgets of &#36;20,000 or less')), 'same'); assert.equal(U.readPage(micro, page('Budgets of $25,000 or less')), 'changed', 'a figure inside the page\'s code doesn\'t count'); assert.equal(U.readPage(micro, '<html><body>Loading</body></html>'), 'unread'); assert.equal(U.readPage(micro, 'x'.repeat(900)), 'unread');
  assert.match(latestLine(U.PAGES.map((p) => ({ id: p.id, state: '', triedAt: null }))), /Dec 27, 2026/); assert.match(latestLine([{ state: 'changed', triedAt: 'x', readAt: '2027-01-02T00:00:00Z' }]), /One page has changed/); assert.match(latestLine([{ state: 'unread', triedAt: 'x', readAt: null }]), /None of the pages could be opened/);
});

let w; let S; const asked = []; let answer = () => new Response('no', { status: 403 }); const at = (p) => `/api/projects/${S.project}/${p}`; const on = (id) => w.call('PUT', `/api/admin/modules/${id}`, { enabled: true }, S.dana);
before(async () => { w = await startWorker('casting', { outbound: (req) => { const h = new URL(req.url).hostname; if (!/sagaftra\.org$|sagindie\.org$/.test(h)) return undefined; asked.push(req); return answer(req); } }); S = await seedProduction(w, { modules: ['script', 'cast'] }); }); after(() => w.dispose());
const get = async (p, who = S.joey) => (await w.call('GET', at(p), undefined, who)).data; const put = (p, b, who = S.joey) => w.call('PUT', at(p), b, who);

test('both arrive switched off, and only the right people see them', async () => {
  const mods = (o) => Object.entries(o).map(([id, v]) => ({ id, on: v })); const both = mods({ casting: true, union_check: true }); assert.deepEqual(openScreens(both, true).filter((s) => ['casting', 'union'].includes(s)), ['casting', 'union']); assert.deepEqual(openScreens(both, false, true).filter((s) => ['casting', 'union'].includes(s)), ['casting']); assert.ok(!openScreens(both, false, false).includes('casting'), 'someone who can only look doesn\'t see auditions'); assert.ok(!openScreens([], true).includes('union'));
  for (const p of ['casting', 'union']) assert.equal((await w.call('GET', at(p), undefined, S.joey)).status, 403); await on('casting'); await on('union_check'); assert.equal((await w.call('GET', at('casting'), undefined, S.joey)).status, 200); assert.equal((await w.call('GET', at('casting'))).status, 401);
  const eve = await w.emailSignIn('eve@example.test'); assert.equal((await w.call('GET', at('casting'), undefined, eve)).status, 404, 'a stranger isn\'t told it exists'); const studio = (await w.db.prepare('select studio_id from projects where id = ?1').bind(S.project).first()).studio_id; const user = (await w.db.prepare("select id from users where email = 'eve@example.test'").first()).id; const role = (r) => w.db.prepare('insert into studio_members (studio_id, user_id, role) values (?1, ?2, ?3) on conflict (studio_id, user_id) do update set role = excluded.role').bind(studio, user, r).run();
  await role('viewer'); assert.equal((await w.call('GET', at('casting'), undefined, eve)).status, 403); await role('editor'); assert.equal((await w.call('GET', at('casting'), undefined, eve)).status, 200); assert.equal((await w.call('GET', at('union'), undefined, eve)).status, 403, 'the budget is for producers'); S.eve = eve;
});
test('nobody can write or lose someone else\'s opinion', async () => {
  const c = await get('casting'); const joey = c.me.id; const eve = (await get('casting', S.eve)).me.id; const tries = [C.newTry({ id: 't1', name: 'Ines', email: 'ines@example.test', union: 'yes', roles: ['r1'] })];
  let r = await put('casting', { roles: [C.newRole({ id: 'r1', name: 'Rhea', who: 't1' })], tries, marks: [{ id: `t1|${joey}`, say: 'yes', note: 'Great', by: 'Someone else' }, { id: `t1|${eve}`, say: 'no', note: 'faked' }], baseVersion: 0 }); assert.equal(r.status, 200); assert.deepEqual(r.data.casting.marks.map((m) => [m.id, m.by === c.me.name]), [[`t1|${joey}`, true]]);
  r = await put('casting', { marks: [{ id: `t1|${eve}`, say: 'maybe', note: '' }], baseVersion: 1 }, S.eve); assert.equal(r.data.casting.marks.length, 2, 'theirs is added and Joey\'s stays'); r = await put('casting', { pay: '$1', baseVersion: 1 }); assert.equal(r.status, 409); assert.equal(r.data.code, 'conflict');
  const kept = makeCasting(S.project, { get: async (p) => (await w.call('GET', p, undefined, S.joey)).data, put: async (p, b) => { const x = await w.call('PUT', p, b, S.joey); if (x.status !== 200) throw Object.assign(new Error(x.data.error), { data: x.data }); return x.data; } }); await kept.d.reload(); kept.act({ place: 'Newark' }, 'x'); await kept.d.save(); assert.equal((await get('casting')).casting.place, 'Newark'); assert.equal((await get('casting')).casting.marks.length, 2);
  assert.equal((await put('casting', { roles: 'x' })).status, 400); assert.equal((await w.db.prepare("select count(*) as n from activity_log where action = 'casting_changed'").first()).n, 2, 'one line in the log for each person\'s hour');
});
test('the union check knows who\'s in the union, and clears only when someone says so', async () => {
  const u = await get('union'); assert.deepEqual(u.people, [{ name: 'Ines', as: 'chosen', role: 'Rhea' }]); assert.equal((await get('casting')).cleared, false); const r = await put('union', { budget: 1200000, usa: 'yes', done: [{ id: 'micro:cleared', by: 'Joey', on: '2027-01-02' }], baseVersion: 0 }); assert.equal(r.status, 200); assert.equal(r.data.check.budget, 1200000); assert.equal((await get('casting')).cleared, true); assert.equal((await put('union', { budget: 'lots' })).status, 400);
  const add = await w.call('POST', at('people'), inviteFor(C.newTry({ name: 'Ines', email: 'ines@example.test', union: 'yes' }), { name: 'Rhea', type: 'Lead' }), S.joey); assert.ok(add.data.id, 'casting uses the same way onto the cast list as Cast & Crew'); assert.deepEqual((await get('union')).people, [{ name: 'Ines', as: 'cast', role: 'Rhea' }], 'counted once');
});
test('checking the latest reads the union\'s pages, sends nothing about the film, and is honest when it can\'t', async () => {
  const check = () => w.call('POST', at('union/pages'), {}, S.joey); let r = await check(); assert.equal(r.data.missed, U.PAGES.length); assert.ok(r.data.pages.every((p) => p.state === 'unread' && !p.readAt)); assert.equal(asked.length, U.PAGES.length);
  for (const q of asked) { assert.equal(q.method, 'GET'); assert.ok(U.PAGES.some((p) => p.url === q.url), q.url); assert.equal(q.headers.get('cookie'), null); assert.equal(q.headers.get('authorization'), null); }
  await w.db.prepare("update union_pages set tried_at = '2026-01-01T00:00:00.000Z'").run(); answer = (req) => new Response(page(req.url.includes('/968/') ? 'The limit is now $25,000.' : 'A basic minimum agreement. $35,000 $50,000 $300,000 $700,000 $2,000,000 $257 $449 $834'), { headers: { 'content-type': 'text/html; charset=utf-8' } });
  r = await check(); assert.equal(r.data.missed, 0); assert.deepEqual(r.data.pages.filter((p) => p.state !== 'same').map((p) => [p.id, p.state]), [['micro', 'changed']]); const n = asked.length; await check(); assert.equal(asked.length, n, 'read once a day, whoever asks');
  await w.db.prepare("update union_pages set tried_at = '2026-01-01T00:00:00.000Z'").run(); answer = () => { throw new Error('down'); }; r = await check(); assert.equal(r.data.pages.find((p) => p.id === 'micro').state, 'changed', 'a page that won\'t open keeps the last thing it said');
});
test('the binder gets the roles, the notice and the agreement, and nobody\'s audition', async () => {
  const c = { studio: { name: 'Lantern' }, project: { title: 'Six Words' }, today: '2027-01-01' }; const d = await get('casting'); const text = JSON.stringify([rolesPaper(c, d), noticePaper(c, d)]); assert.match(text, /Ines/); assert.doesNotMatch(text, /Great|maybe|ines@example/); const u = await get('union');
  assert.match(JSON.stringify(unionPaper(c, { ...u, check: { ...u.check, minutes: 10, school: 'no', none: 'yes', paid: 'no', shows: ['festivals'] } })), /Micro-Budget/); assert.equal(unionPaper(c, { ...u, check: U.EMPTY }), null); assert.equal(unionPaper(c, { ...u, people: [], check: f({ asked: 'no' }) }), null);
  await on('binder'); const b = await get('binder'); assert.deepEqual([b.has.roles, b.has.union], [1, 1]);
});
test('code live before its migration: the rest of the app still works, and the binder still opens', async () => {
  const old = await startWorker('casting-old'); try {
    const O = await seedProduction(old, { modules: ['cast', 'binder'] }); for (const t of ['castings', 'union_checks', 'union_pages']) await old.db.prepare(`drop table ${t}`).run(); await old.db.prepare("delete from app_modules where id in ('casting', 'union_check')").run(); const go = (p) => old.call('GET', `/api/projects/${O.project}${p}`, undefined, O.joey);
    assert.equal((await go('')).status, 200); assert.equal((await go('/people')).status, 200); assert.equal((await go('/casting')).data.code, 'module_off'); assert.equal((await go('/union')).data.code, 'module_off'); const b = await go('/binder'); assert.equal(b.status, 200); assert.ok(!b.data.has.roles);
  } finally { await old.dispose(); }
});
