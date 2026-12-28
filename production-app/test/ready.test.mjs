// Getting ready to shoot (module 'ready'): what the film needs from its script, who does which job, what the crew brings, the papers that
// live in Chain of Title, who may see it, two people working at once, and a server whose migration hasn't run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../web/src/lib/ready.js';
import { countdown, headsLine, makeReady, needLine, placeLine, standing, thingLine } from '../native/src/lib/ready.js';
import { papersPaper, placesPaper, rehearsalsPaper, thingsPaper } from '../native/src/lib/binderPapers.js';
import { openScreens } from '../native/src/lib/screens.js';
import { startWorker, seedProduction } from './harness.mjs';

const it = (category, label) => ({ category, label }); const scene = (number, heading, items = []) => ({ id: `s${number}`, number: String(number), heading, int_ext: heading.slice(0, 3), location: heading.slice(5).split(' - ')[0], eighths: 8, items });
const SCENES = [scene(1, 'INT. DINER - NIGHT', [it('cast', 'ANA'), it('props', 'Matchbook'), it('extras', '2 diner patrons')]), scene(2, 'EXT. STREET - DAY', [it('cast', 'ANA'), it('cast', 'BEN'), it('props', 'matchbook'), it('props', 'Prop gun'), it('stunts', 'Ben falls')]), scene(3, 'INT. DINER - DAY', [it('cast', 'BEN'), it('sfx', 'Rain on windows')]), scene(4, 'OMITTED')];
const DAYS = [{ id: 'd1', date: '2027-01-15', scenes: ['1', '3'] }, { id: 'd2', date: '2027-01-16', scenes: ['2'] }];
const cal = { id: 'c1', kind: 'person', name: 'Cal Ortiz', email: 'cal@example.test', phone: '555 0100', roles: ['Cinematographer', 'Gaffer'], available: 'weekends' }; const mo = { id: 'c2', kind: 'person', name: 'Mo Diaz', email: 'mo@example.test', phone: '', roles: ['Sound Mixer'], available: '' };
const LIST = [cal, mo, { id: 'c3', kind: 'person', name: 'Ines', email: '', phone: '', roles: ['Actor'], available: '' }, { id: 'p1', kind: 'place', name: 'Moonlight Diner', source: 'borrow', from: 'Dee', address: '14 Bowery', contact: 'Dee', phone: '555 0101' }, { id: 'g1', kind: 'gear', name: 'Sony camera', type: 'Camera', source: 'own', from: '', count: 1, owner: 'c1', ownerName: 'Cal Ortiz' }];
const all = (more = {}) => ({ scenes: SCENES, days: DAYS, listOn: true, castOn: true, cotOn: true, film: { title: 'Six Words', type: 'Short', logline: '', dates: { start: '2027-01-01', end: '' } }, list: LIST, cast: [], crewList: [], chosen: [], cot: [], ...more }); const E = R.EMPTY; const job = (now, a, id) => R.jobsOf(now, a).find((j) => j.id === id);

test('the crew is the basic one, and the script adds only what it asks for', () => {
  const jobs = R.jobsOf(E, all()); assert.deepEqual(jobs.slice(0, 4).map((j) => j.id), ['director', 'producer', 'dp', 'ad']); assert.ok(jobs.some((j) => j.id === 'art')); assert.deepEqual(jobs.filter((j) => j.group === 'script').map((j) => j.id), ['stunts', 'armorer', 'effects']); assert.match(job(E, all(), 'armorer').why, /gun in scene 2, even if it's a prop/);
  assert.ok(!R.jobsOf(E, all({ scenes: [SCENES[0]] })).some((j) => j.group === 'script')); assert.ok(R.jobsOf(E, all({ cast: [{ id: 'k', name: 'Kid', role: 'BEN', status: 'Signed', minor: true }] })).some((j) => j.id === 'guardian')); assert.equal(R.jobsOf(E, all({ scenes: [] })).length, 13);
});
test('one person can do several jobs, and their card stays the source', () => {
  let now = { ...E, ...R.giveJob(E, 'dp', { card: 'c1', name: 'Cal' }) }; now = { ...now, ...R.giveJob(now, 'gaffer', { card: 'c1', name: 'Cal' }) }; assert.equal(now.people.length, 1); const j = job(now, all(), 'dp'); assert.deepEqual([j.person.name, j.person.phone, j.person.available], ['Cal Ortiz', '555 0100', 'weekends']); assert.deepEqual(R.jobsFor(R.jobsOf(now, all()), j.person).map((x) => x.id), ['dp', 'gaffer']);
  assert.deepEqual(R.couldDo('dp', all()).map((p) => [p.name, p.does]), [['Cal Ortiz', true], ['Mo Diaz', false]], 'actors aren\'t offered crew jobs'); now = { ...now, ...R.freeJob(now, 'dp') }; assert.equal(now.people.length, 1); now = { ...now, ...R.freeJob(now, 'gaffer') }; assert.deepEqual([now.people, now.crew], [[], []]);
  const invite = R.inviteFor(j.person, [{ id: 'dp', name: 'Director of photography' }]); assert.equal(invite.kind, 'crew'); assert.equal(invite.role, 'Cinematographer'); assert.equal(R.missingFor({ name: 'x', email: 'nope' }), 'their email');
});
test('someone already on the crew list fills their job, with the kit on their card', () => {
  const a = all({ crewList: [{ id: 'w', name: 'Cal Ortiz', email: 'CAL@example.test', role: 'Cinematographer', status: 'Signed', minor: false }] }); const j = job(E, a, 'dp'); assert.equal(j.person.card, 'c1'); assert.equal(j.listed.status, 'Signed'); assert.deepEqual(standing(j), ['Signed', 'ok']); assert.deepEqual(R.kitOf(j.person, a).map((g) => g.name), ['Sony camera']);
  const cam = R.thingsOf(E, a).find((t) => t.id === 'gear|camera'); assert.equal(cam.have[0].name, 'Sony camera'); assert.deepEqual(R.takeFrom(cam.have[0]), { source: 'own', from: 'Sony camera, Cal Ortiz' }); assert.equal(R.thingsOf(E, all()).find((t) => t.id === 'gear|camera').have.length, 0, 'someone who isn\'t on the crew isn\'t lending anything');
  const both = R.jobsOf({ ...E, ...R.giveJob(E, 'ad', { card: 'c1', name: 'Cal Ortiz', email: 'cal@example.test' }) }, a); assert.deepEqual(R.jobsFor(both, both.find((x) => x.id === 'dp').person).map((x) => x.id), ['dp', 'ad'], 'one person, not two'); assert.equal(both.find((x) => x.id === 'dp').auto, true); assert.doesNotThrow(() => R.jobsOf(E, all({ crewList: [{ id: 'w', name: 'Al', email: null, role: 'Gaffer', status: 'Invited' }] })));
});
test('the offer carries the shoot dates, or leaves a blank', () => {
  const p = { name: 'Cal Ortiz' }; const t = R.offerText(p, { jobs: [{ id: 'dp', name: 'Director of photography' }], film: all().film, dates: R.datesOf(all()) }); assert.match(t, /^Hi Cal,/); assert.match(t, /January 15 to 16, 2027/); assert.match(t, /indie film collective/); assert.match(R.offerText(p, { jobs: [], film: all().film, dates: { start: '', end: '' } }), /\[shoot dates\]/);
});
test('places come from the script, one is locked at a time, and nothing found is lost', () => {
  const diner = R.placesOf(E, all()).find((p) => p.scenes.includes('1')); assert.deepEqual(diner.scenes, ['1', '3']); assert.equal(placeLine(diner), 'Scenes 1 and 3, shoots Jan 15'); assert.equal(R.placesOf(E, all()).length, 2);
  let now = { ...E, spots: [R.blank('spots', { id: 'a', place: diner.id, card: 'p1', name: 'x' }), R.blank('spots', { id: 'b', place: diner.id, name: 'Other', state: 'locked' })] }; now = { ...now, ...R.lockSpot(now, 'a') }; assert.deepEqual(now.spots.map((s) => s.state), ['locked', 'idea']); assert.equal(R.placesOf(now, all()).find((p) => p.id === diner.id).locked.address, '14 Bowery'); assert.equal(R.listPlaces(now, all(), diner.id).length, 0);
  const gone = R.placesOf(now, all({ scenes: [SCENES[1]] })); assert.equal(gone.at(-1).name, 'Other places'); assert.equal(gone.at(-1).spots.length, 2);
});
test('things are listed once, with when they\'re first needed', () => {
  const t = R.thingsOf(E, all()).filter((x) => x.name.toLowerCase() === 'matchbook'); assert.equal(t.length, 1); assert.equal(needLine(t[0]), 'Scenes 1 and 2, first needed Jan 15'); assert.equal(thingLine(t[0]), 'Nowhere to get it yet'); const now = { ...E, ...R.setIn(E, 'things', t[0].id, { source: 'without' }) }; const after = R.thingsOf(now, all()).find((x) => x.id === t[0].id); const rent = all({ list: [{ id: 'r', kind: 'gear', name: 'Rain tower', source: 'rent', from: 'A shop', owner: '' }], scenes: [scene(1, 'INT. DINER - NIGHT', [it('wardrobe', 'Wet raincoat'), it('sfx', 'Rain on windows')])] }); assert.deepEqual(R.thingsOf(E, rent).filter((x) => x.kind !== 'gear').map((x) => x.have.length), [0, 1], 'a rain tower isn\'t a raincoat'); assert.deepEqual([after.settled, after.open], [true, false]);
});
test('papers: a release for each locked place, read from Chain of Title when it\'s there', () => {
  const now = { ...E, spots: [R.blank('spots', { id: 'a', place: 'place|diner', card: 'p1', name: 'Moonlight Diner', state: 'locked' })] }; const rel = (cot) => R.papersOf(now, all({ cot })).find((p) => p.id === 'rel|a'); assert.equal(rel([]).state, ''); const item = { id: 'i', category: 'location', title: 'Moonlight Diner', party: 'Dee', status: 'signed' }; assert.equal(rel([item]).state, 'done'); assert.equal(rel([item, { ...item, id: 'j', status: 'requested' }]).state, 'asked', 'the one still open counts'); assert.equal(rel([{ ...item, title: 'Our rooftop', party: '' }]).state, '', 'another place\'s release isn\'t this one\'s');
  const ids = (n, a) => R.papersOf(n, a).map((p) => p.id); assert.ok(ids(E, all()).includes('extras')); assert.match(R.papersOf(E, all()).find((p) => p.id === 'permit').why, /about Street\./); assert.ok(!ids(E, all()).includes('minors')); assert.ok(ids({ ...E, ...R.setIn(E, 'things', 'gear|camera', { source: 'rent' }) }, all()).includes('cert')); assert.equal(R.papersOf(E, all()).find((p) => p.id === 'music').later, true);
});
test('food counts everyone once, and rehearsals look out for the under-18s', () => {
  const now = { ...E, ...R.giveJob(E, 'dp', { card: 'c1', name: 'Cal' }) }; const [one, two] = R.mealsOf(now, all()); assert.deepEqual([one.cast, one.extras, one.crew, one.heads], [2, 2, 1, 5]); assert.equal(two.heads, 3); assert.equal(headsLine(one), '5 people: 1 crew member, 2 in the cast and 2 extras');
  const kid = all({ cast: [{ id: 'k', name: 'Leo Park', role: 'BEN', status: 'Signed', minor: true }] }); const r = R.blank('rehearsals', { on: '2027-01-15', who: ['Leo Park'], scenes: ['2'], online: true, where: 'example.test/x' }); assert.equal(R.watchRehearsal(r, kid).length, 2); assert.match(R.rehearsalText(r, { film: kid.film, when: 'Jan 15', minors: true }), /^Hi,[^]*https:\/\/example\.test\/x/);
});
test('what\'s left never blocks, and a film with nothing in it still opens', () => {
  const { rows, dates } = R.leftOf(E, all()); assert.equal(dates.start, '2027-01-15'); assert.deepEqual(rows.map((r) => r.id), ['crew', 'rehearsals', 'places', 'things', 'papers', 'food']); assert.ok(rows.every((r) => !r.done && r.say)); assert.match(rows[0].say, /^Still to find: director, producer, director of photography and 12 more\.$/); assert.doesNotThrow(() => R.leftOf(E, { film: { title: 'x', type: 'Short', dates: {} } }));
  assert.equal(countdown('2027-01-15', '2027-01-01'), '14 days until you shoot'); assert.equal(countdown('2027-01-15', '2027-01-14'), 'You shoot tomorrow'); assert.equal(countdown('2027-01-15', '2027-01-15'), 'You shoot today'); assert.equal(countdown('', '2027-01-01'), '');
});
test('nothing odd is kept', () => {
  const r = R.cleanReady({ people: [{ id: 'a', said: 'maybe', name: ' A  B ' }, { id: 'a' }], rehearsals: [{ on: '2027-13-40', at: 5000 }], spots: [{ state: 'king' }], things: [{ source: 'steal' }], diets: 'x' }); assert.deepEqual([r.people[0].said, r.people[0].name, r.people[1].id, r.rehearsals[0].on, r.rehearsals[0].at, r.spots[0].state, r.things[0].source], ['', 'A B', 'ax', '', null, 'idea', '']); assert.throws(() => R.cleanReady({ crew: 'x' }), /list/); assert.throws(() => R.cleanReady({ papers: Array.from({ length: 301 }, () => ({})) }), /300/);
});
test('two people at once keep both their work', () => {
  const mine = { ...E, ...R.giveJob(E, 'dp', { name: 'Cal' }) }; const theirs = { ...E, ...R.setIn(E, 'things', 'props|x', { got: true }), diets: '1 vegan' }; const { now, clashes } = R.mergeReady(E, mine, theirs); assert.deepEqual(clashes, []); assert.deepEqual([now.crew.length, now.things.length, now.diets], [1, 1, '1 vegan']);
});

let w; let S; const at = (p = 'ready') => `/api/projects/${S.project}/${p}`;
before(async () => { w = await startWorker('ready'); S = await seedProduction(w, { modules: ['script', 'cast'] }); }); after(() => w.dispose());
const get = async (who = S.joey) => (await w.call('GET', at(), undefined, who)); const put = (b, who = S.joey) => w.call('PUT', at(), b, who); const on = (m) => w.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, S.dana);

test('it arrives switched off, and only people who can edit the film see it', async () => {
  const mods = [{ id: 'ready', on: true }]; assert.ok(openScreens(mods, false, true).includes('ready')); assert.ok(!openScreens(mods, false, false).includes('ready')); assert.ok(!openScreens([], true).includes('ready')); assert.equal((await get()).data.code, 'module_off'); assert.equal((await on('ready')).status, 200); assert.equal((await get()).status, 200); assert.equal((await w.call('GET', at())).status, 401);
  const eve = await w.emailSignIn('eve@example.test'); assert.equal((await get(eve)).status, 404); const studio = (await w.db.prepare('select studio_id from projects where id = ?1').bind(S.project).first()).studio_id; const user = (await w.db.prepare("select id from users where email = 'eve@example.test'").first()).id; const role = (r) => w.db.prepare('insert into studio_members (studio_id, user_id, role) values (?1, ?2, ?3) on conflict (studio_id, user_id) do update set role = excluded.role').bind(studio, user, r).run();
  await role('viewer'); assert.equal((await get(eve)).status, 403); assert.equal((await put({ diets: 'x', baseVersion: 0 }, eve)).status, 403); await role('editor'); assert.equal((await get(eve)).status, 200);
});
test('it saves, says when someone else got there first, and reads only the parts that are on', async () => {
  let r = await put({ ...R.giveJob(E, 'dp', { name: 'Cal', email: 'cal@example.test' }), baseVersion: 0 }); assert.equal(r.status, 200); assert.equal(r.data.ready.version, 1); r = await put({ diets: 'x', baseVersion: 0 }); assert.equal(r.status, 409); assert.equal(r.data.code, 'conflict'); assert.equal((await put({ crew: 'x', baseVersion: 1 })).status, 400);
  const kept = makeReady(S.project, { get: async (p) => (await w.call('GET', p, undefined, S.joey)).data, put: async (p, b) => { const x = await w.call('PUT', p, b, S.joey); if (x.status !== 200) throw Object.assign(new Error(x.data.error), { data: x.data }); return x.data; } }); await kept.d.reload(); kept.act({ diets: '1 vegan' }, 'x'); await kept.d.save(); const d = (await get()).data; assert.equal(d.ready.diets, '1 vegan'); assert.equal(d.ready.people.length, 1);
  assert.deepEqual([d.listOn, d.cotOn, d.list, d.cot, d.chosen], [false, false, [], [], []]); assert.equal(d.castOn, true); assert.equal(d.film.title, 'Static Bloom'); assert.equal((await w.db.prepare("select count(*) as n from activity_log where action = 'ready_changed'").first()).n, 1);
});
test('someone who says yes goes on the crew list the way Cast & Crew does it, and an under-18\'s phone never comes here', async () => {
  const d = (await get()).data; const jobs = R.jobsOf(d.ready, d); const j = jobs.find((x) => x.id === 'dp'); const add = await w.call('POST', at('people'), R.inviteFor(j.person, R.jobsFor(jobs, j.person)), S.joey); assert.ok(add.data.id); const after = (await get()).data; assert.equal(R.jobsOf(after.ready, after).find((x) => x.id === 'dp').listed.status, 'Invited');
  const kid = await w.call('POST', at('people'), { kind: 'actor', name: 'Leo', role: 'BEN', email: 'leo@example.test' }, S.joey); assert.equal(kid.status, 200, JSON.stringify(kid.data)); await w.db.prepare("update people set is_minor = 1, phone = '555 0109' where id = ?1").bind(kid.data.id).run(); const c = (await get()).data.cast.filter((p) => p.id === kid.data.id); assert.deepEqual(Object.keys(c[0]).sort(), ['id', 'minor', 'name', 'role', 'status']); assert.equal(c[0].minor, true);
});
test('the binder gets the lists', async () => {
  const c = { studio: { name: 'Lantern' }, project: { title: 'Six Words' }, today: '2027-01-01' }; const now = { ...E, spots: [R.blank('spots', { place: 'place|diner', card: 'p1', name: 'x', state: 'locked' })], rehearsals: [R.blank('rehearsals', { on: '2027-01-10', at: 600, where: 'Home', who: ['Ines'], scenes: ['1'] })] }; const d = all({ ready: now });
  assert.match(JSON.stringify(placesPaper(c, d)), /Moonlight Diner/); assert.match(JSON.stringify(thingsPaper(c, d)), /Matchbook/); assert.match(JSON.stringify(papersPaper(c, d)), /Location release for Moonlight Diner/); assert.match(JSON.stringify(rehearsalsPaper(c, d)), /Scene 1/); await on('binder'); assert.equal((await w.call('GET', at('binder'), undefined, S.joey)).data.has.ready, 1);
});
test('code live before its migration: the rest of the app still works, and the binder still opens', async () => {
  const old = await startWorker('ready-old'); try {
    const O = await seedProduction(old, { modules: ['cast', 'binder'] }); await old.db.prepare('drop table readies').run(); await old.db.prepare("delete from app_modules where id = 'ready'").run(); const go = (p) => old.call('GET', `/api/projects/${O.project}${p}`, undefined, O.joey);
    assert.equal((await go('')).status, 200); assert.equal((await go('/people')).status, 200); assert.equal((await go('/ready')).data.code, 'module_off'); const b = await go('/binder'); assert.equal(b.status, 200); assert.ok(!b.data.has.ready);
  } finally { await old.dispose(); }
});
