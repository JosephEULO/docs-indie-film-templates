// The AI breakdown and the shooting schedule. The AI service is played by a stand-in, so this proves what the app sends, how it reads the
// answer and that nothing is tagged without a yes, not that a real service answers. The key is made up.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { byKind, cleanFound, FOUND, KINDS, nextBatch, sameThing } from '../web/src/lib/breakdown.js';
import { cleanSchedule, datesFrom, laidOut, moveDay, moveScene, placeOf, planDays, redate, sheetFrom, spanOf, watchFor, whoWorks } from '../web/src/lib/shootPlan.js';

const KEY = `sk-ant-${'not-a-real-key-'.repeat(2)}AAAA`;
const SC = (number, heading, int_ext, location, time_of_day, eighths, cast = []) => ({ number, heading, int_ext, location, time_of_day, eighths, cast });
const FILM = [SC('1', 'EXT. DOCK - DAY', 'EXT', 'DOCK', 'DAY', 12, ['JUNE']), SC('2', 'INT. FERRY - CABIN - DAY', 'INT', 'FERRY - CABIN', 'DAY', 16, ['JUNE', 'OLA']), SC('3', 'EXT. DOCK - NIGHT', 'EXT', 'DOCK', 'NIGHT', 10, ['JUNE']), SC('4', 'INT. FERRY - BRIDGE - LATER', 'INT', 'FERRY - BRIDGE', 'LATER', 12, ['OLA']), SC('5', 'OMITTED', '', '', '', 0), SC('6', 'EXT. SHORE - DAY', 'EXT', 'SHORE', 'DAY', 8, ['JUNE'])];

test('the order to shoot: a place at a time, outside first, the dark last and together', () => {
  assert.deepEqual(planDays(FILM, { perDay: 32 }), [['1', '6'], ['2', '4'], ['3']]); assert.deepEqual(planDays(FILM, { perDay: 12 }), [['1'], ['6'], ['2'], ['4'], ['3']], 'a long scene has a day to itself');
  assert.deepEqual(planDays([], {}), []); assert.deepEqual(planDays([SC('9', 'INT. X - DAY', 'INT', 'X', 'DAY', 90)], { perDay: 8 }), [['9']]); assert.deepEqual(planDays([FILM[0], { ...FILM[1], number: '1' }]).flat(), ['1'], 'two scenes under one number go together');
  assert.equal(placeOf(FILM[1]), 'FERRY'); assert.equal(placeOf({ heading: 'SOMEWHERE', location: '' }), 'SOMEWHERE');
  const every = Array.from({ length: 60 }, (_, i) => SC(String(i + 1), `INT. R${i % 7} - DAY`, i % 3 ? 'INT' : 'EXT', `R${i % 7}`, i % 4 ? 'DAY' : 'NIGHT', 3 + (i % 9))); const p = planDays(every, { perDay: 24 });
  assert.equal(new Set(p.flat()).size, 60, 'every scene, once'); assert.equal(p.flat().length, 60); for (const d of p) assert.ok(d.reduce((n, x) => n + every[x - 1].eighths, 0) <= 24);
});
test('the calendar, moving things, and what each day says', () => {
  assert.deepEqual(datesFrom('2027-01-15', 4, [0]), ['2027-01-15', '2027-01-16', '2027-01-18', '2027-01-19'], 'a Sunday is skipped'); assert.deepEqual(datesFrom('soon', 2), ['', '']);
  let days = redate(planDays(FILM).map((scenes, i) => ({ id: `d${i}`, date: '', note: '', scenes })), '2027-01-15', [0]); assert.deepEqual(spanOf(days), { start: '2027-01-15', end: '2027-01-18' });
  assert.deepEqual(moveScene(days, '6', 'd1', 0).map((d) => d.scenes), [['1'], ['6', '2', '4'], ['3']]); assert.deepEqual(moveScene(days, '2', 'd1', 2)[1].scenes, ['4', '2'], 'lower down its own day'); assert.deepEqual(moveScene(days, '3', null)[2].scenes, []);
  const m = moveDay(days, 'd2', -1); assert.deepEqual(m.map((d) => [d.id, d.date]), [['d0', '2027-01-15'], ['d2', '2027-01-16'], ['d1', '2027-01-18']], 'the dates stay put'); assert.equal(moveDay(days, 'd0', -1), days);
  days = [{ id: 'a', date: '2027-01-15', scenes: ['3'] }, { id: 'b', date: '2027-01-16', scenes: ['1', '6'] }, { id: 'c', date: '2027-01-18', scenes: ['2', '77'] }]; const laid = laidOut(days, FILM); assert.deepEqual(laid.loose.map((s) => s.number), ['4']); assert.deepEqual(laid.days.map((d) => d.eighths), [10, 20, 16]);
  const w = watchFor(laid.days, FILM, { perDay: 16 }); assert.equal(w.get('a').length, 0); assert.equal(w.get('b').length, 2); assert.match(w.get('b')[1], /daylight right after a night/); assert.deepEqual(w.get('c'), []);
  assert.deepEqual(whoWorks(laid.days), [{ name: 'JUNE', cells: ['SW', 'W', 'WF'], work: 3, hold: 0 }, { name: 'OLA', cells: ['', '', 'SWF'], work: 1, hold: 0 }]);
  assert.deepEqual(whoWorks([laid.days[2], laid.days[0], laid.days[2]].map((d, i) => ({ ...d, list: i === 1 ? [FILM[0]] : [FILM[3]] })))[0].cells, ['SW', 'H', 'WF']);
  const s = sheetFrom([FILM[0], FILM[1], FILM[5]], FILM); assert.equal(s.general, 420); assert.ok(s.schedule.some((r) => r.meal && r.time <= s.general + 360)); assert.ok(s.schedule.every((r, i) => !i || r.time >= s.schedule[i - 1].time)); assert.ok(s.wrap <= s.shooting + 13 * 60); assert.equal(sheetFrom([FILM[2]], FILM).general, 960, 'a night starts in the afternoon');
});
test('what can be saved, and what the AI may say', () => {
  assert.deepEqual(cleanSchedule({ days: [{ id: 'a', scenes: ['1', '1', '2'] }, { id: 'a', scenes: ['2', '3'], date: '2027-01-15' }], perDay: 24.4, off: [6, 0, 0, 9] }), { days: [{ id: 'a', date: '', note: '', scenes: ['1', '2'] }, { id: 'ax', date: '2027-01-15', note: '', scenes: ['3'] }], perDay: 24, off: [0, 6] });
  for (const b of [{ days: 'x' }, { days: [{ date: '2027-02-30' }] }, { perDay: 0 }, { off: [0, 1, 2, 3, 4, 5, 6] }]) assert.throws(() => cleanSchedule(b)); assert.deepEqual(cleanSchedule({ nope: 1 }), {});
  const raw = { scenes: [{ scene: 'Scene 2', items: [{ kind: 'props', name: 'Lamp', have: 'arri 300' }, { kind: 'props', name: 'lamp', have: '' }, { kind: 'magic', name: 'x', have: '' }, { kind: 'sfx', name: 'Rain', have: 'A thing that isn\'t on the list' }], flags: [{ what: 'Helicopter', why: 'Costly', instead: 'Only its sound' }, { what: 'x', why: '', instead: '' }] }, { scene: '99', items: [], flags: [] }] };
  const f = cleanFound(raw, ['1', '2'], { skip: new Map([['2', new Set([sameThing('sfx', 'rain')])]]), list: ['Arri 300'] }); assert.deepEqual([...f.keys()], ['2']); assert.deepEqual(f.get('2'), { items: [{ kind: 'props', name: 'Lamp', have: 'Arri 300' }], flags: [{ what: 'Helicopter', why: 'Costly', instead: 'Only its sound' }] });
  assert.equal(cleanFound({ no: 1 }, ['1']), null); const strict = (s) => { if (s.type === 'object') { assert.deepEqual(s.required, Object.keys(s.properties)); assert.equal(s.additionalProperties, false); Object.values(s.properties).forEach(strict); } if (s.items) strict(s.items); }; strict(FOUND);
  assert.equal(nextBatch(Array(40).fill({ body: 'x' })).length, 12); assert.equal(nextBatch(Array(5).fill({ body: 'x'.repeat(15000) })).length, 1); assert.equal(nextBatch([{ body: 'x'.repeat(90000) }]).length, 1);
  const k = byKind([{ number: '1', location: 'DOCK', items: [{ category: 'props', label: 'Lamp' }] }, { number: '2', location: 'Dock', items: [{ category: 'props', label: 'lamp' }, { category: 'props', label: 'Bag' }] }], [['props', 'Props'], ['sfx', 'Effects']]); assert.deepEqual(k.map((g) => [g.id, g.list.map((x) => [x.name, x.scenes.length])]), [['place', [['DOCK', 2]]], ['props', [['Lamp', 2], ['Bag', 1]]]]);
});

let w, S; const asked = []; let says;
async function service(req) {
  const u = new URL(req.url); if (u.host !== 'api.anthropic.com') return undefined; if (req.method === 'GET') return Response.json({ data: [] });
  const b = JSON.parse(await req.text()); asked.push(b); const out = says(b); return out instanceof Response ? out : Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(out) }] });
}
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const at = (p, method = 'GET', body, who = S.joey) => w.call(method, `/api/projects/${S.project}/${p}`, body, who);
const upload = (more = {}) => at('script', 'POST', { filename: 'ferry.fdx', format: 'fdx', scenes: FILM.map((s) => ({ number: s.number, heading: s.heading, intExt: s.int_ext, location: s.location, timeOfDay: s.time_of_day, eighths: s.eighths, characters: s.cast, body: more[s.number] ?? `${s.heading} words.` })) });
const tags = async () => (await at('script')).data.scenes.flatMap((s) => s.items.filter((i) => i.category !== 'cast').map((i) => `${s.number} ${i.category} ${i.label}`));
before(async () => { w = await startWorker('breakdown', { outbound: service }); S = await seedProduction(w, { modules: ['cast'] }); S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'vic@example.com', role: 'viewer' }, S.joey); S.ed = await w.emailSignIn('ed@example.com', 'Ed Ito'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'ed@example.com', role: 'editor' }, S.joey); });
after(async () => { await w?.dispose(); });

test('both are off until they are switched on', async () => {
  const m = (await w.call('GET', '/api/admin', undefined, S.dana)).data.modules.filter((x) => ['ai_breakdown', 'schedule'].includes(x.id)).map((x) => [x.id, x.enabled, x.label, x.phase]).sort(); assert.deepEqual(m, [['ai_breakdown', false, 'AI breakdown, for you to approve', 'phase2'], ['schedule', false, 'Shooting schedule', 'phase2']]);
  await on('script'); assert.equal((await upload()).status, 200); for (const [p, x] of [['breakdown', 'GET'], ['breakdown', 'POST'], ['breakdown', 'PUT'], ['schedule', 'GET'], ['schedule', 'PUT'], ['schedule/dates', 'POST'], ['schedule/sheet', 'POST']]) assert.equal((await at(p, x, x === 'GET' ? undefined : {})).data.code, 'module_off', p);
  await on('ai_breakdown'); await on('schedule');
});
test('it reads the script on their own key, and nothing is a tag until they say yes', async () => {
  let a = (await at('breakdown')).data; assert.deepEqual([a.of, a.unread.length, a.guide.on, a.canEdit], [5, 5, false, true], 'an omitted scene isn\'t read'); assert.equal((await at('breakdown', 'POST', {})).data.code, 'module_off'); await on('story_guide'); assert.equal((await at('breakdown', 'POST', {})).data.code, 'ai_no_key');
  assert.equal((await w.call('PUT', '/api/me/ai/claude', { key: KEY }, S.joey)).status, 200);
  says = () => ({ scenes: [{ scene: '1', items: [{ kind: 'props', name: 'Lantern', have: '' }, { kind: 'cast', name: 'june', have: '' }], flags: [] }, { scene: '2', items: [{ kind: 'sound', name: 'Ship horn', have: '' }], flags: [{ what: 'A real ferry', why: 'Hiring one is costly.', instead: 'A cabin set with moving light.' }] }, { scene: '3', items: [], flags: [] }, { scene: '4', items: [], flags: [] }] });
  const r = await at('breakdown', 'POST', {}); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.slow); a = r.data; assert.deepEqual(a.read, ['1', '2', '3', '4']); assert.deepEqual(a.unread, ['6'], 'a scene it skipped is still to read'); assert.deepEqual(a.ideas.map((i) => [i.scene, i.kind, i.label]), [['1', 'props', 'Lantern'], ['2', 'sound', 'Ship horn'], ['2', 'flag', 'A real ferry']], 'JUNE is tagged already');
  assert.deepEqual(await tags(), []); const sent = asked.at(-1).system[1].text; assert.match(sent, /SCENE 2: INT\. FERRY - CABIN - DAY\nINT\. FERRY - CABIN - DAY words\.\nALREADY TAGGED: cast: JUNE; cast: OLA/); assert.ok(!sent.includes('OMITTED')); for (const k of Object.keys(KINDS)) assert.ok(asked.at(-1).system[0].text.includes(`- ${k}: `), k);
  const id = (l) => a.ideas.find((i) => i.label === l).id; a = (await at('breakdown', 'PUT', { ids: [id('Lantern')], yes: true })).data; assert.deepEqual(await tags(), ['1 props Lantern']); assert.equal(a.ideas.length, 2);
  a = (await at('breakdown', 'PUT', { ids: a.ideas.map((i) => i.id), yes: false })).data; assert.deepEqual(a.ideas.map((i) => [i.label, i.said]), [['A real ferry', 'no']], 'what they can\'t get stays, with the way round it'); assert.deepEqual(await tags(), ['1 props Lantern']);
  assert.equal((await at('breakdown', 'PUT', { ids: [] })).status, 400); assert.equal((await at('breakdown', 'PUT', { ids: ['x'], yes: true }, S.vic)).status, 403); assert.equal((await at('breakdown', 'POST', {}, S.vic)).status, 403); assert.equal((await at('breakdown', 'GET', undefined, S.vic)).data.canEdit, false); assert.equal((await at('breakdown', 'GET', undefined, S.avaTok)).status, 404);
});
test('a new draft keeps what was answered, and only what changed is read again', async () => {
  await upload({ 2: 'June boards. Everything is new.' }); let a = (await at('breakdown')).data; assert.deepEqual([a.changed, a.unread, a.ideas.map((i) => i.label)], [['2'], ['6'], ['A real ferry']]); assert.deepEqual(await tags(), ['1 props Lantern']);
  says = (b) => { const t = b.system[1].text; assert.ok(!t.includes('SCENE 1:') && t.includes('SCENE 2:') && t.includes('SCENE 6:')); return { scenes: [{ scene: '2', items: [{ kind: 'sound', name: 'ship horn', have: '' }, { kind: 'props', name: 'Ticket', have: '' }], flags: [] }, { scene: '6', items: [], flags: [] }] }; };
  a = (await at('breakdown', 'POST', {})).data; assert.deepEqual([a.changed, a.unread, a.ideas.map((i) => i.label)], [[], [], ['Ticket']], 'what they said no to isn\'t suggested again'); const n = asked.length; assert.deepEqual((await at('breakdown', 'POST', {})).data.read, []); assert.equal(asked.length, n, 'nothing left to read costs nothing');
  says = () => ({ hello: 1 }); const bad = await at('breakdown', 'POST', { scene: '1' }); assert.equal(bad.data.code, 'ai_muddled', JSON.stringify(bad.data)); assert.equal((await at('breakdown')).data.ideas.length, 1); assert.ok(!JSON.stringify((await w.db.prepare('select * from breakdown_ideas').all()).results).includes('not-a-real'));
});
test('the studio\'s own list goes along, only while it is on', async () => {
  await on('studio_list'); assert.equal((await w.call('POST', `/api/studios/${S.studio}/list`, { kind: 'gear', name: 'Brass lantern' }, S.joey)).status, 200); says = (b) => { assert.match(b.system[1].text, /ON THE STUDIO'S LIST:\n- Brass lantern/); return { scenes: [{ scene: '3', items: [{ kind: 'set', name: 'Lantern light', have: 'brass lantern' }], flags: [] }] }; };
  const a = (await at('breakdown', 'POST', { scene: '3' })).data; assert.equal(a.ideas.find((i) => i.scene === '3').have, 'Brass lantern');
});
test('a schedule is saved whole, by editors, and never over someone else', async () => {
  await on('calls', false); let a = (await at('schedule')).data; assert.deepEqual([a.plan.version, a.plan.days, a.plan.perDay, a.plan.off, a.canSetDays, a.dates.start, a.callsOn], [0, [], 32, [0], true, '2026-12-01', false]); assert.deepEqual(a.scenes[1].cast, ['JUNE', 'OLA']);
  const days = redate(planDays(a.scenes).map((scenes, i) => ({ id: `d${i + 1}`, note: '', scenes })), '2027-01-15', [0]); a = (await at('schedule', 'PUT', { baseVersion: 0, days }, S.ed)).data; assert.deepEqual([a.plan.version, a.plan.days.map((d) => d.scenes), a.plan.updatedByName], [1, [['1', '6'], ['2', '4'], ['3']], 'Ed Ito']);
  const late = await at('schedule', 'PUT', { baseVersion: 0, days: [] }); assert.equal(late.status, 409); assert.equal(late.data.plan.days.length, 3); assert.equal((await at('schedule', 'PUT', { baseVersion: 1, perDay: 24 })).data.plan.days.length, 3); assert.equal((await at('schedule', 'PUT', { days: [{ date: 'x' }] })).status, 400);
  assert.equal((await at('schedule', 'PUT', { days: [] }, S.vic)).status, 403); assert.equal((await at('schedule', 'GET', undefined, S.vic)).data.canEdit, false); assert.equal((await at('schedule', 'GET', undefined, S.avaTok)).status, 404);
});
test('the shoot dates and a call sheet come from it, and only when asked', async () => {
  const dates = async () => (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.project.dates; assert.equal((await dates()).shootStart, '2026-12-01'); assert.equal((await at('schedule/dates', 'POST', {}, S.ed)).status, 403, 'only a producer sets the shoot dates'); assert.equal((await at('schedule/dates', 'POST', {})).status, 200); assert.deepEqual(await dates(), { shootStart: '2027-01-15', shootEnd: '2027-01-18' });
  assert.equal((await at('schedule/sheet', 'POST', { day: 'd1' })).data.code, 'module_off'); await on('calls'); const r = await at('schedule/sheet', 'POST', { day: 'd2' }); assert.equal(r.status, 200); const s = (await w.call('GET', `/api/callsheets/${r.data.id}`, undefined, S.joey)).data;
  assert.deepEqual([s.sheet.dayNumber, s.sheet.totalDays, s.sheet.date, s.sheet.status, s.data.schedule.filter((x) => !x.meal).map((x) => x.scene)], [2, 3, '2027-01-16', 'draft', ['2', '4']]); const again = await at('schedule/sheet', 'POST', { day: 'd2' }); assert.deepEqual([again.status, again.data.id], [409, r.data.id], 'it never writes over one'); assert.equal((await at('schedule/sheet', 'POST', { day: 'nope' })).status, 404);
  const log = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity.map((x) => x.action); for (const x of ['scenes_read', 'breakdown_approved', 'schedule_changed', 'shoot_dates_set']) assert.ok(log.includes(x), x); assert.equal(log.filter((x) => x === 'schedule_changed').length, 2, 'one line each for an hour of moving things');
});

// --- the board on the screen, the binder's papers and the sample production ----------------------------------------------------------
import { boardOf, dropAt, lineOf, makeShoot, rowsFor } from '../native/src/lib/shoot.js';
import { schedulePaper, whoPaper } from '../native/src/lib/binderPapers.js';
import { mergeSchedules } from '../web/src/lib/shootPlan.js';
import { makeShoots } from '../preview/shoot.js';

const DAYS = [{ id: 'a', date: '2027-01-15', note: '', scenes: ['1', '6'] }, { id: 'b', date: '2027-01-16', note: '', scenes: [] }, { id: 'c', date: '', note: '', scenes: ['3'] }]; const PLAN = { days: DAYS, perDay: 32, off: [0] }; const ROWS = FILM.map((s, i) => ({ id: `s${i}`, ...s }));
test('a strip lands on the day it is let go over, before the scene it is above', () => {
  const b = boardOf(PLAN, ROWS); const { rows, high } = rowsFor(b, { bar: 40, strip: 20, gap: 10 }); assert.equal(rows.at(-1).y + rows.at(-1).h, high); const row = (id) => rows.find((r) => r.id === id); const numbers = new Map(ROWS.map((s) => [s.number, s.id]));
  assert.deepEqual(rows.filter((r) => r.kind !== 'strip').map((r) => r.kind), ['day', 'day', 'empty', 'day', 'tray'], 'a day with nothing on it has somewhere to drop'); const six = row(numbers.get('6'));
  assert.deepEqual([dropAt(rows, 0).day, dropAt(rows, 0).at], ['a', 0]); assert.equal(dropAt(rows, six.y + 5).at, 1, 'above the middle of 6 is before it'); assert.equal(dropAt(rows, six.y + 15).at, 2); const gap = row('~b'); assert.deepEqual([dropAt(rows, gap.y + 5).day, dropAt(rows, gap.y + 5).at], ['b', 0]);
  assert.equal(dropAt(rows, high + 500).day, null, 'past the end is off the schedule'); assert.deepEqual(moveScene(DAYS, '3', 'b', 0).map((d) => d.scenes), [['1', '6'], ['3'], []]);
  assert.match(lineOf(b), /^3 scenes over 2 shoot days, .*Jan 15.*\. 2 scenes still need a day\.$/); assert.equal(b.dayWith('3').id, 'c');
});
test('two people moving different days keep both, and the same day asks', async () => {
  const theirs = { ...PLAN, days: DAYS.map((d) => (d.id === 'c' ? { ...d, date: '2027-01-18' } : d)) }; const mine = { ...PLAN, perDay: 24, days: DAYS.map((d) => (d.id === 'a' ? { ...d, note: 'Tide' } : d)) }; const m = mergeSchedules(PLAN, mine, theirs);
  assert.deepEqual([m.now.perDay, m.now.days.map((d) => [d.date, d.note])], [24, [['2027-01-15', 'Tide'], ['2027-01-16', ''], ['2027-01-18', '']]]); assert.deepEqual(m.clashes, []);
  const both = mergeSchedules(PLAN, { ...PLAN, days: moveScene(DAYS, '6', 'b') }, { ...PLAN, days: moveScene(DAYS, '6', 'c') }); assert.equal((both.clashes.length ? 1 : laidOut(both.now.days, FILM).days.flatMap((d) => d.list).filter((x) => x.number === '6').length), 1, 'a scene two people moved is never on two days');
  const sent = []; const p = makeShoot('x', { wait: 1, get: async () => ({ plan: { ...PLAN, version: 3 }, scenes: ROWS }), put: async (_, b) => { sent.push(b); return { ok: true, plan: { ...PLAN, ...b, version: 4 } }; } }); await p.d.reload();
  p.act({ days: moveScene(DAYS, '3', 'b', 0) }, 'moving scene 3'); await p.d.save(); assert.deepEqual(Object.keys(sent[0]).sort(), ['baseVersion', 'days'], 'only what changed is sent'); p.undo(); assert.deepEqual(p.d.get().now.days.map((d) => d.scenes), DAYS.map((d) => d.scenes));
});
test('the binder prints the schedule, and who works when', () => {
  const c = { studio: { name: 'S' }, project: { title: 'F' }, today: '2027-01-02' }; const s = schedulePaper(c, PLAN, ROWS); assert.deepEqual(s.slice(1).map((x) => x.title.split(',')[0]), ['Day 1', 'Day 3', 'Not on the schedule']); assert.deepEqual(s[1].rows.map((r) => r.cells[0]), ['1', '6']);
  const w1 = whoPaper(c, PLAN, ROWS); assert.equal(w1[1].head.length, 3); assert.ok(w1[1].rows.some((r) => r.cells[0] === 'JUNE'));
});
test('the sample answers the way the server does', async () => {
  const id = 'p'; const rec = { '/api/me': { user: { name: 'Sam' } }, '/api/admin': { modules: [] }, [`/api/projects/${id}`]: { project: { id, dates: {} }, modules: ['vision_book', 'script', 'calls', 'story_guide'].map((m) => ({ id: m, on: true })) }, [`/api/projects/${id}/script`]: { scenes: ROWS.slice(0, 3).map((x) => ({ ...x, body: 'w', items: x.cast.map((label) => ({ id: label, category: 'cast', label })) })) } };
  const made = []; const calls = (m, path, b) => { if (m === 'PATCH') { made.push(b); return null; } return Promise.resolve({ json: () => (m === 'GET' ? { sheets: [{ id: 'one', day_number: 1, shoot_date: '2027-01-15', status: 'draft' }] } : { id: 'new' }) }); };
  const f = makeShoots({ rec, project: id, ok: (d, status = 200) => ({ d, status }), copy: (x) => JSON.parse(JSON.stringify(x)), calls }); const go = async (m, part, b = {}) => f(m, `/api/projects/${id}/${part}`, b); assert.ok(rec[`/api/projects/${id}`].modules.some((m) => m.id === 'schedule' && m.on));
  const real = (await at('schedule')).data; const s = (await go('GET', 'schedule')).d; assert.deepEqual(Object.keys(s).sort(), Object.keys(real).sort()); assert.deepEqual(Object.keys(s.plan).sort(), Object.keys(real.plan).sort()); assert.deepEqual(Object.keys(s.scenes[0]).sort(), Object.keys(real.scenes[0]).sort());
  const rb = (await at('breakdown')).data; let b = (await go('GET', 'breakdown')).d; assert.deepEqual(Object.keys(b).sort(), Object.keys(rb).sort()); assert.equal(b.unread.length, 3); b = (await go('POST', 'breakdown')).d; assert.deepEqual(b.read, ['1']); const real1 = rb.ideas[0]; if (real1) assert.deepEqual(Object.keys(b.ideas[0]).sort(), Object.keys(real1).sort());
  const tag = b.ideas.find((i) => i.kind !== 'flag'); b = (await go('PUT', 'breakdown', { ids: [tag.id], yes: true })).d; assert.ok(!b.ideas.some((i) => i.id === tag.id)); assert.ok(rec[`/api/projects/${id}/script`].scenes[0].items.some((i) => i.label === tag.label));
  assert.equal((await go('POST', 'schedule/sheet', { day: 'd1' })).d.code, 'has_sheet'); assert.equal((await go('POST', 'schedule/sheet', { day: 'd3' })).d.id, 'new'); assert.equal(made[0].totalDays, 3); assert.equal((await go('POST', 'schedule/dates')).d.dates.end, '2027-01-18');
});
