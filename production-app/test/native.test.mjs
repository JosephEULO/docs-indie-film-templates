// The React Native app's own rules: which layout a window gets, the schedule strip, and which screens a project opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickLayout, startOpen, docks } from '../native/src/lib/layout.js';
import { scheduleOf, day, span } from '../native/src/lib/schedule.js';
import { openScreens, SCREENS, ABOUT } from '../native/src/lib/screens.js';
import { callTo, draftOf, foldersOf as gotFolders, fromThem, sourceLine, studioBar } from '../native/src/lib/youGot.js';
import { stepMonth, todayIs, weeksOf } from '../native/src/lib/dates.js';
import * as cast from '../native/src/lib/cast.js';
import { CATS, draftLine, GROUPS, pageOf, pagesOf, stripOf, withCamera, withGroup } from '../native/src/lib/scenes.js';
import * as calls from '../native/src/lib/calls.js';
import { makeDraft, savedWord } from '../native/src/lib/draft.js';
import * as cot from '../native/src/lib/cot.js';
import * as pay from '../native/src/lib/money.js';
import * as ed from '../native/src/lib/editor.js';
import { makeScripts } from '../preview/editor.js';
import { howFar } from '../native/src/lib/review.js';
import { makeMoney } from '../preview/money.js';
import { makePeople } from '../preview/people.js';
import { checkPerson, ITEM_STATUSES, ITEM_CATEGORIES } from '../worker/src/cotChecks.js';
import { reportBlocks, sheetBlocks } from '../native/src/lib/paper.js';
import { pageHtml } from '../native/src/lib/paperHtml.js';
import { onNapkin, onPlan, wentTo } from '../native/src/lib/guide.js';
import { makeGuide } from '../preview/guide.js';
import { cleanReply } from '../web/src/lib/guide.js';
import { DEFAULT_DATA, SECTIONS as SERVER_SECTIONS } from '../worker/src/modules/production.js';
import { buildScenes, classifyText } from '../web/src/lib/scriptParse.js';
import { deliveryPlan, personState, STAGES } from '../worker/src/delivery.js';
import { cleanDeal } from '../worker/src/modules/people.js';
import { TRIGGERS } from '../worker/src/modules/studios.js';
import { PAGES } from '../web/src/lib/pages.js';
import { blankOf, foldersOf, joinWords, makeSaver, nameOf } from '../native/src/lib/story.js';

test('every size in the device standard gets the layout it asks for, and a Mac window gets the desk', () => {
  const sizes = [[382, 580, 'compact'], [594, 368, 'short'], [669, 867, 'wide'], [951, 585, 'two-pane'], [867, 669, 'two-pane'], [385, 571, 'compact'], [416, 657, 'compact'], [816, 616, 'two-pane'], [616, 816, 'wide'], [802, 802, 'two-pane'],
    [360, 780, 'compact'], [780, 360, 'short'], [440, 956, 'compact'], [956, 440, 'short'], [756, 1158, 'wide'], [1158, 756, 'two-pane'], [820, 1180, 'two-pane'], [834, 1210, 'two-pane'], [1376, 1032, 'desk'], [1440, 800, 'desk'], [1728, 1000, 'desk']];
  for (const [width, height, want] of sizes) assert.equal(pickLayout({ width, height }), want, `${width} x ${height}`);
});
test('panels start open only where they fit beside the work', () => {
  assert.deepEqual(startOpen('desk', 800), { left: true, right: true, schedule: true });
  assert.deepEqual(startOpen('compact', 900), { left: false, right: false, schedule: false });
  assert.equal(docks('two-pane', 'left'), true); assert.equal(docks('two-pane', 'right'), false); assert.equal(docks('compact', 'left'), false);
  assert.equal(docks('desk', 'right'), true); assert.equal(docks('desk', 'account'), false);
});
const film = { created_at: '2026-12-27T17:04:34Z', dates: { shootStart: '2027-01-15', shootEnd: '2027-01-17', lock: '2027-03-15' }, settings: { delivery: { actor: { fullTrigger: 'picture_lock', fullDays: 30 } } } };
test('the schedule is made only from the project\'s own dates', () => {
  const s = scheduleOf(film, Date.parse('2027-01-02T12:00:00Z'));
  assert.deepEqual(s.clips.map((c) => [c.track, c.days]), [['prep', 19], ['shoot', 3], ['post', 56], ['delivery', 30]]);
  assert.ok(s.clips.every((c) => c.x >= 0 && c.x + c.w <= 1)); assert.ok(s.today > s.clips[0].x && s.today < s.clips[1].x);
  assert.deepEqual(s.ticks.map((t) => t.label), ['Jan 2027', 'Feb', 'Mar', 'Apr']);
  assert.equal(scheduleOf({ dates: {} }), null); assert.equal(scheduleOf(null), null);
  assert.deepEqual(scheduleOf({ dates: { shootStart: '2027-01-15' } }).clips.map((c) => [c.track, c.days]), [['shoot', 1]]);
  assert.equal(scheduleOf(film, Date.parse('2029-01-02')).today, null); assert.equal(day('2027-01-15'), 'Jan 15, 2027'); assert.equal(day(''), '');
  assert.equal(span('2027-01-15', '2027-01-17'), 'Jan 15 to 17, 2027'); assert.equal(span('2027-01-30', '2027-02-02'), 'Jan 30 to Feb 2, 2027'); assert.equal(span('2026-12-30', '2027-01-02'), 'Dec 30, 2026 to Jan 2, 2027'); assert.equal(span('2027-01-15', null), 'Jan 15, 2027');
});
test('a project opens the screens whose module is on, and Settings only for producers', () => {
  const mods = [{ id: 'cast', on: true }, { id: 'timecards', on: true }, { id: 'script', on: false }];
  assert.deepEqual(openScreens(mods, true), ['cast', 'pay', 'modules', 'settings']); assert.deepEqual(openScreens(mods, false), ['cast', 'pay', 'modules']);
  for (const r of PAGES.flatMap((p) => p.rooms)) { assert.ok(SCREENS.some((s) => s.id === r), r); assert.ok(ABOUT[r], r); }
});
test('a screen can keep its right panel beside the work when there is room for one', () => {
  assert.deepEqual(startOpen('two-pane', 700, 'right'), { left: false, right: true, schedule: false });
  assert.equal(docks('two-pane', 'right', 'right'), true); assert.equal(docks('two-pane', 'left', 'right'), false); assert.equal(docks('wide', 'right', 'right'), false);
});
const napkin = (x) => ({ id: 'a', kind: 'napkin', title: '', body: '', version: 1, project: null, ...x });
test('ideas are named from what is written, and a blank one is found again', () => {
  assert.equal(nameOf(napkin({ body: '\n  A ferry nobody gets off\nmore' })), 'A ferry nobody gets off'); assert.equal(nameOf(napkin()), 'Untitled idea'); assert.equal(nameOf(napkin({ kind: 'script' })), 'Imported script');
  assert.equal(blankOf([napkin({ id: 'b', body: 'x' }), napkin({ id: 'c' })]).id, 'c'); assert.equal(blankOf([napkin({ project: { id: 'p' } })]), undefined);
  assert.deepEqual(foldersOf({ napkins: [], scripts: [], away: [] }).map((x) => x.id), ['napkins', 'scripts']); assert.equal(foldersOf({ napkins: [], scripts: [], away: [1] }).length, 3);
  assert.equal(joinWords('one', 'two'), 'one two'); assert.equal(joinWords('one\n', 'two'), 'one\ntwo'); assert.equal(joinWords('', 'two'), 'two');
});
test('words save one at a time, and what is typed meanwhile goes with the next save', async () => {
  const sent = []; let let1; const seen = [];
  const s = makeSaver({ item: napkin(), wait: 1e6, onChange: (x) => seen.push(x.status), send: (b) => { sent.push(b); return sent.length === 1 ? new Promise((r) => { let1 = () => r({ version: 2 }); }) : Promise.resolve({ version: 3 }); } });
  await s.flush(); assert.equal(sent.length, 0);
  s.change({ body: 'one' }); const a = s.flush(); s.change({ body: 'one two' }); const b = s.flush(); await Promise.resolve(); assert.equal(sent.length, 1);
  let1(); await a; await b;
  assert.deepEqual(sent, [{ title: '', body: 'one', baseVersion: 1 }, { title: '', body: 'one two', baseVersion: 2 }]); assert.equal(s.now().status, 'saved');
});
test('nothing is overwritten when someone else changed the idea, until the writer picks', async () => {
  const theirs = { title: 'T', body: 'theirs', version: 5 }; const no = () => Promise.reject(Object.assign(new Error('x'), { data: { code: 'conflict', item: theirs } }));
  let answer = no; const sent = []; const make = () => makeSaver({ item: napkin(), wait: 1e6, onChange() {}, send: (b) => { sent.push(b); return answer(); } });
  const mine = make(); mine.change({ body: 'mine' }); await mine.flush(); assert.equal(mine.now().status, 'conflict'); mine.change({ body: 'mine too' }); await mine.flush(); assert.equal(sent.length, 1);
  answer = () => Promise.resolve({ version: 6 }); await mine.settle(true); assert.deepEqual(sent[1], { title: '', body: 'mine too', baseVersion: 5 }); assert.equal(mine.now().status, 'saved');
  answer = no; const other = make(); other.change({ body: 'mine' }); await other.flush(); await other.settle(false); assert.deepEqual([other.now().body, other.now().title, other.now().status], ['theirs', 'T', 'saved']);
  answer = () => Promise.reject(new Error('offline')); const off = make(); off.change({ body: 'x' }); await off.flush(); assert.deepEqual([off.now().status, off.now().why], ['error', 'offline']); answer = () => Promise.resolve({ version: 2 }); await off.flush(); assert.equal(off.now().status, 'saved');
});
test('every name the app imports from its own files is really there', () => {   // the bundler only warns by failing on the screen that uses it
  const root = fileURLToPath(new URL('../native/src', import.meta.url)); const files = readdirSync(root, { recursive: true }).map(String).filter((f) => /\.jsx?$/.test(f)).map((f) => join(root, f));
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/import\s+(?:\w+\s*,\s*)?\{([^}]+)\}\s+from '(\.[^']+)'/g)) {
    const at = resolve(dirname(f), m[2]); const p = [at, `${at}.js`, `${at}.jsx`].find((x) => existsSync(x) && statSync(x).isFile()); assert.ok(p, `${f} imports ${m[2]}`);
    for (const n of m[1].split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean)) assert.match(readFileSync(p, 'utf8'), new RegExp(`export (?:async )?(?:const|let|function|class) ${n}\\b|export \\{[^}]*\\b${n}\\b[^}]*\\} from`), `${f}: ${n}`);
  }
});
test('a month is laid out in weeks from Sunday, and days stay plain text', () => {
  const w = weeksOf(2027, 1); assert.equal(w.length, 5); assert.deepEqual(w[0], [null, '2027-02-01', '2027-02-02', '2027-02-03', '2027-02-04', '2027-02-05', '2027-02-06']);
  assert.equal(weeksOf(2028, 1).flat().filter(Boolean).length, 29); assert.ok(weeksOf(2026, 11).every((x) => x.length === 7));
  assert.deepEqual(stepMonth([2026, 11], 1), [2027, 0]); assert.deepEqual(stepMonth([2027, 0], -1), [2026, 11]); assert.equal(todayIs(new Date(2026, 11, 27, 23, 59)), '2026-12-27');
});
test('What You Got opens a card with their own words, and says plainly what came from somewhere else', () => {
  assert.deepEqual(draftOf('gear', null).count, '1'); assert.equal(draftOf('gear', { name: 'FX6', count: 2, owner: 'x' }).count, '2');
  const card = { name: 'Dana', email: 'd@x.co', phone: '555 0100', roles: ['Gaffer'], notes: 'hi', typed: { roles: [], phone: '', imdb: '', available: '' } };
  assert.deepEqual([draftOf('person', card).phone, draftOf('person', card).roles, draftOf('person', card).notes, fromThem(card, 'phone'), fromThem(card, 'imdb'), fromThem(card, 'name')], ['', [], 'hi', '555 0100 (from them)', undefined, undefined]);
  assert.equal(sourceLine({ source: 'rent', from: 'Lens House' }), 'Rented from Lens House'); assert.equal(sourceLine({ source: 'own' }), ''); assert.equal(callTo('+1 (555) 010-0100'), 'tel:+15550100100');
  const to = studioBar('s1', { story: true, list: true }); assert.deepEqual(['story', 'prep', 'shoot'].map(to), ['/studio/s1/story', '/studio/s1/list', null]); assert.equal(studioBar('s1', { story: true, list: false })('prep'), null);
  assert.deepEqual(gotFolders({ people: [1], places: [], gear: [], away: [] }).map((x) => x.id), ['person', 'place', 'gear']);
});
test('Cast & Crew says the same things the server does', () => {
  assert.deepEqual(cast.STAGES, STAGES); assert.equal(cast.STAGE_TRACK.length, STAGES.length);
  const all = { compensation: cast.COMP.map(([k]) => k), roles: cast.CREW_ROLES, payoutSchedule: 'annually', laborValue: '1200', kitValue: '400.5' }; const kept = cleanDeal('crew', all);
  assert.deepEqual(kept.compensation, all.compensation); assert.deepEqual(kept.roles, all.roles); assert.equal(cast.totalOf(kept), kept.totalContribution);
  assert.equal(cast.totalLine(kept), `Total contribution $1,600.50. Investment payout at 1.3 times: $${kept.investmentPayout.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  for (const [k] of cast.PAYOUTS) assert.equal(cleanDeal('crew', { payoutSchedule: k }).payoutSchedule, k);
  assert.deepEqual(cast.TRIGGERS.map(([k]) => k), TRIGGERS);
});
test('what is owed is said in words, soonest first', () => {
  const project = { settings: '{}' }; const row = { kind: 'actor', status: 'Wrapped', delivery: '{}', credit: '{}' }; const on = (d, events, got = []) => { const plan = deliveryPlan(row, project, events, got, d); return { ...row, ...personState(row, plan), delivery: plan }; };
  assert.equal(cast.nextDue(on('2027-02-01', [])), null);
  const cut = [{ kind: 'scene_cut', happened_on: '2027-02-01' }, { kind: 'picture_lock', happened_on: '2027-03-01' }];
  assert.deepEqual(cast.nextDue(on('2027-02-14', cut)), { what: 'Scenes', when: 'Feb 15, 2027, tomorrow', late: false }); assert.equal(cast.nextDue(on('2027-02-16', cut)).late, true);
  const late = on('2027-02-16', cut); assert.equal(cast.FILTERS.find((f) => f.id === 'late').of(late), true); assert.equal(cast.owedLine(late.delivery.items[0]), 'Was due Feb 15, 2027');
  const given = [{ kind: 'scenes', delivered_at: '2027-02-10T10:00:00Z', received_at: '2027-02-11T10:00:00Z' }, { kind: 'full', delivered_at: '2027-02-10T10:00:00Z' }];
  const got = on('2027-02-16', cut, given); assert.equal(got.status, 'Delivered'); assert.equal(cast.nextDue(got), null); assert.deepEqual(cast.nextDue({ ...got, status: 'Signed' }), { what: 'Delivered', when: '' });
  const after = ['Awaiting release', 'Delivery due', 'Delivered', 'Received', 'Credit submitted', 'Complete']; assert.equal(new Set(after.map((status) => cast.afterWrap({ status }, true))).size, after.length); assert.match(cast.afterWrap({ status: 'Received' }, false), /producer/);
  assert.equal(cast.owedLine(on('2027-02-16', cut, given).delivery.items[0]), 'Delivered Feb 10, 2027, and they have it');
  assert.equal(cast.offsetLine(-90), '1 hr 30 min earlier'); assert.equal(cast.offsetLine(0), 'With the general call'); assert.ok(cast.offsets(-20).some(([m]) => m === -20)); assert.equal(cast.offsets().length, 33);
  assert.deepEqual(cast.memoLines({ kind: 'crew', deal: { compensation: ['credit', 'deferred'], deferredAmount: 750, jurisdictionState: 'New York' } }), [['Pay and terms', 'Credit, Deferred pay'], ['Deferred', '$750'], ['Law', 'New York']]);
});
test('a scene shows its page the way a screenplay does, and what a new paragraph is stays clear after a speech', () => {
  const [s] = buildScenes(classifyText('INT. KITCHEN - NIGHT\n\nMara opens the fridge.\nIt hums.\n\nMARA\n(quietly)\nThere you are.\n\nShe shuts it.\n\nCOOK\nWho?\n'));
  assert.deepEqual(pageOf(s.body), [{ kind: 'action', text: 'Mara opens the fridge.\nIt hums.' }, { kind: 'speech', who: 'MARA', text: '(quietly)\nThere you are.' }, { kind: 'action', text: 'She shuts it.' }, { kind: 'speech', who: 'COOK', text: 'Who?' }]);
  assert.equal(pageOf('EXT. ROOFTOP - DUSK\n\nRhea waits.')[0].kind, 'heading'); assert.deepEqual(pageOf(''), []);
  // Final Draft files have no blank lines at all, only named paragraphs.
  const [f] = buildScenes([['heading', 'EXT. ROAD - DAY'], ['action', 'A car.'], ['character', 'JUNE'], ['text', 'Go.'], ['action', 'They go.']].map(([type, text]) => ({ type, text })));
  assert.deepEqual(pageOf(f.body).map((p) => p.kind), ['action', 'speech', 'action']);
});
test('Script & Breakdown and the Shot List use the server\'s own categories, and count pages in eighths', () => {
  const src = readFileSync(new URL('../worker/src/modules/production.js', import.meta.url), 'utf8'); const list = (name) => [...new RegExp(`const ${name} = \\[([^\\]]+)\\]`).exec(src)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(CATS.map(([k]) => k), list('CATEGORIES')); assert.deepEqual(GROUPS.map(([k]) => k), list('GROUPS'));
  assert.deepEqual([4, 8, 12, 0].map(pagesOf), ['4/8', '1', '1 4/8', '0/8']);
  assert.equal(draftLine({}, [{ eighths: 12 }, { eighths: 4 }]), '2 scenes, 2 pages');
  const colours = [['INT', 'DAY'], ['EXT', 'DAY'], ['INT', 'NIGHT'], ['EXT', 'NIGHT'], ['EXT', 'DUSK']].map(([int_ext, time_of_day]) => stripOf({ int_ext, time_of_day })); assert.equal(new Set(colours).size, 5);
});
test('cameras that roll together are filed together, and one camera never is', () => {
  assert.deepEqual(withCamera({ cameras: ['A'], groupKind: 'ots' }, 'C'), { cameras: ['A', 'C'], groupKind: 'abc' });
  assert.deepEqual(withCamera({ cameras: ['A', 'B'], groupKind: 'abc' }, 'A'), { cameras: ['B'], groupKind: 'single' });
  assert.deepEqual(withCamera({ cameras: ['A'], groupKind: 'icu' }, 'A'), { cameras: ['A'], groupKind: 'icu' });
  assert.deepEqual(withGroup({ cameras: ['A'] }, 'abc').cameras, ['A', 'B']); assert.deepEqual(withGroup({ cameras: ['A', 'B'] }, 'icu').cameras, ['A']);
});

test('a clock time reads the way people say it, and past midnight stays after midnight', () => {
  assert.deepEqual([990, 0, 720, 1560, -30].map(calls.clock), ['4:30 PM', '12:00 AM', '12:00 PM', '2:00 AM', '11:30 PM']); assert.equal(calls.clockDay(1560), '2:00 AM, next day'); assert.equal(calls.clockDay(null), '');
  assert.deepEqual(['7', '7p', '7:30 pm', '1930', '12a', '12', '0730', '25', '7:75', 'noon', '13p'].map((t) => calls.readClock(t, 420)), [420, 1140, 1170, 1170, 0, 720, 450, null, null, null, null]);
  assert.equal(calls.readClock('6', 990), 1080); assert.deepEqual(['6', '2', '12', '4:30', '4'].map((t) => calls.roll(calls.readClock(t, 0, 990), 990)), [1080, 1560, 1440, 990, 1680]); assert.deepEqual(['12', '6', '9'].map((t) => calls.readClock(t, 0, 420)), [720, 1080, 540]); assert.equal(calls.roll(120, 990), 1560); assert.equal(calls.roll(120, 420), 120); assert.equal(calls.roll(1080, 990), 1080);
  assert.equal(calls.dayLong('2027-01-15'), 'Friday, January 15, 2027'); assert.equal(calls.dayLong(''), 'Date to be set');
});
const SHEET = { sheet: { id: 'd', dayNumber: 1, totalDays: 3, date: '2027-01-15', status: 'published', version: 1 }, project: { title: 'Static <Bloom>' }, team: [{ id: 't', name: 'Sam', title: 'Owner' }], waiting: [{ name: 'Leo', kind: 'actor', role: 'COOK' }], setups: [{ letter: 'A', scene_number: '2', description: 'Booth' }],
  cast: [{ id: 'r', no: 1, name: 'Rhea', character: 'RHEA', offset: 30 }], crew: [{ id: 'c', name: 'Cal', role: 'DP', department: 'Camera', offset: 0 }], scenes: [{ number: '2', heading: 'INT. DINER', eighths: 15, characters: ['Rhea'] }],
  data: { ...DEFAULT_DATA, precalls: { Camera: 30 }, banner: 'Closed set', notes: { Camera: 'Rain covers' }, schedule: [{ time: 1065, scene: '2', text: 'INT. DINER', setups: 'A', meal: false }, { time: 1260, scene: '', text: 'Meal', setups: '', meal: true }] } };
test('everyone sees their own call, their own scenes, and the day in order', () => {
  const me = calls.lineOf(SHEET, 'r'); assert.equal(calls.clock(me.call), '5:00 PM'); assert.equal(calls.clock(calls.lineOf(SHEET, 'c').call), '4:00 PM'); assert.equal(calls.lineOf(SHEET, 'team:t').name, 'Sam');
  assert.deepEqual(calls.dayPlan(SHEET, me).map((r) => r.mine), [true, false]); assert.deepEqual(calls.dayPlan(SHEET, calls.lineOf(SHEET, 'c')).map((r) => r.mine), [false, false]);
  assert.deepEqual(calls.keyTimes(SHEET, me.call).map((t) => t.label), ['General crew call', 'Your call', 'First shot', 'Meal', 'Estimated wrap']);
  const bare = calls.dayPlan({ ...SHEET, data: DEFAULT_DATA }, me); assert.equal(bare[0].setups, 'A'); assert.equal(bare[0].mine, true);
});
test('the printed call sheet says what the screen says, hides what is hidden, and can\'t be broken by what people type', () => {
  const ids = (p) => sheetBlocks(p).map((b) => b.id); assert.deepEqual(ids(SHEET), ['header', 'banner', 'locations', 'schedule', 'cast', 'crew', 'notes']);   // the walkie channels start hidden, and an empty part isn't drawn
  assert.deepEqual(ids({ ...SHEET, data: { ...SHEET.data, hidden: ['cast', 'banner'], layout: ['header', 'crew', 'cast', 'banner', 'locations', 'schedule', 'notes', 'advance', 'walkie'] } }), ['header', 'crew', 'locations', 'schedule', 'notes']);
  const html = pageHtml('Static <Bloom>', sheetBlocks(SHEET, 'r')); assert.ok(!html.includes('<Bloom>')); for (const w of ['5:00 PM', 'Waiting to sign', 'Closed set', '30 min precall']) assert.ok(html.includes(w), w); assert.match(html, /class="me"><td>1</);
  assert.deepEqual(calls.SECTIONS, SERVER_SECTIONS);
});
test('the production report reads plan against what happened', () => {
  const planned = { title: 'Static Bloom', date: '2027-01-15', dayNumber: 1, totalDays: 3, version: 1, general: 990, shooting: 1065, wrap: 1560, location: '', scenes: [{ number: '2', heading: 'INT. DINER', eighths: 15 }], plannedEighths: 15, setups: [], shotsPlanned: 4, shotsDone: 1, cast: [{ id: 'r', name: 'Rhea', role: 'RHEA', call: 1020 }], crew: [] };
  const b = reportBlocks({ planned, actuals: { firstShot: 1085, meals: [{ start: 1260, end: null }], cameraWrap: 1500, lastOut: null, scenes: [{ number: '2', status: 'partial', note: 'Lost light' }], pagesShot: 9, setupsCompleted: 2, people: [{ id: 'r', name: 'Rhea', status: 'late', note: '' }, { id: 'z', name: 'Gone', status: 'present', note: '' }], injury: true, incidents: '', notes: '' }, report: { status: 'draft' }, events: [{ action: 'unlocked', by_name: 'Sam', reason: 'Meals', at: '2027-01-16T12:00:00Z' }] });
  const words = JSON.stringify(b); for (const w of ['6:05 PM', '9:00 PM to Not filled in', '1:00 AM, next day', 'INT. DINER. Lost light', '1 7/8 planned, 1 1/8 shot', 'Late', 'No longer on the sheet', 'Someone was hurt', 'Unlocked by Sam']) assert.ok(words.includes(w), w);
});
test('a day saves a moment after the last change, keeps what is typed meanwhile, and says when it could not', async () => {
  const sent = []; let fail = false; let release; const timers = []; const d = makeDraft({ load: async () => ({ n: 1 }), pick: (r) => ({ n: r.n }), save: (now) => { sent.push(now); if (fail) return Promise.reject(new Error('Offline')); return new Promise((r) => { release = r; }); }, set: (f) => timers.push(f), clear: () => { timers.length = 0; } });
  await d.reload(); d.change({ n: 2 }); d.change({ n: 3 }); assert.equal(timers.length, 1); assert.equal(savedWord(d.get()), 'Saving'); const first = timers.pop()(); d.change({ n: 4 }); release(); await first;
  assert.deepEqual(sent, [{ n: 3 }]); assert.equal(d.get().dirty, true); const second = d.save(); release(); await second; assert.deepEqual(sent.at(-1), { n: 4 }); assert.equal(savedWord(d.get()), 'Saved');
  fail = true; d.change({ n: 5 }); await d.save(); assert.equal(savedWord(d.get()), 'Not saved'); await d.reload(); assert.equal(d.get().now.n, 5);   // a fresh load never wipes what isn't saved
  fail = false; const third = d.save(); release(); await third; assert.equal(savedWord(d.get()), 'Saved');
});

const DOCS = { crew: { key: 'sweat_equity', title: 'Sweat Equity', sha256: 'abcdef1234567890' } };
const crewCheck = (deal, more = {}) => ({ id: 'd', name: 'Dev', kind: 'crew', role: 'Sound Mixer', signatures: more.signatures ?? [], ...more, ...checkPerson({ person: { kind: 'crew', name: 'Dev', status: more.status ?? 'Profile complete', deal: JSON.stringify(deal), profile: '{"legalName":"Dev Shah"}' }, project: { settings: '{}', dates: '{}' }, defaults: { arbitrationRules: 'AAA' }, documents: DOCS, signatures: more.signatures, overrides: more.overrides }) });
const DEAL = { compensation: ['credit'], productionCompany: 'Lantern', producerName: 'Sam', ipOwner: 'Lantern', jurisdictionState: 'NY', jurisdictionCounty: 'NY', roles: ['Sound Mixer'], scopeOfWork: 'Sound', laborValue: 1, terminationDays: 14, arbitrationRules: 'AAA' };
test('Chain of Title says where each agreement stands, and offers a fix only while the memo can still change', () => {
  assert.deepEqual(cot.agreementState(crewCheck(DEAL)), ['Memo ready to send', 'info']); assert.deepEqual(cot.agreementState(crewCheck(DEAL, { status: 'Memo sent' })), ['Memo sent', 'info']);
  const gap = crewCheck({ ...DEAL, arbitrationRules: '', scopeOfWork: '' }); assert.deepEqual(cot.agreementState(gap), ['Memo has gaps', 'warn']); assert.match(cot.leadLine(gap), /scope of work.* And 1 more\.$/);
  assert.equal(cot.ranked(gap)[0].level, 'blocker'); const fix = gap.issues.find((i) => i.fix); assert.equal(cot.canFill(gap, fix), true); assert.equal(cot.canFill({ ...gap, stage: 'signed' }, fix), false);
  const settled = crewCheck({ ...DEAL, scopeOfWork: '' }, { overrides: [{ check_key: 'missing:scopeOfWork', reason: 'On the call sheet', by_name: 'Sam', at: '' }] }); assert.equal(cot.openIssues(settled).length, 0);
  const minor = { stage: 'signing', waitingOn: ['guardian', 'producer'], guardianName: 'Sun Park' }; assert.equal(cot.waitingFor(minor), 'Waiting for their guardian, Sun Park, to sign and a producer to countersign.'); assert.equal(cot.waitingFor({ ...minor, stage: 'signed' }), '');
});
test('what stands between the film and its delivery reads as one sentence', () => {
  assert.equal(cot.readiness({ people: 6, notSigned: 4, gaps: 0, openItems: 1, expiringSoon: 1 }), '4 people haven\'t signed, 1 outside right is still open and 1 right expires within 60 days.');
  assert.equal(cot.readiness({ people: 0 }), 'Nobody is on the project yet.'); assert.match(cot.readiness({ people: 1, readyForDelivery: true }), /every outside right is in hand\.$/);
});
test('the packet lists who signed which file, what is open, and can\'t be broken by what people type', () => {
  const signatures = [{ document: 'sweat_equity', doc_sha256: 'abcdef1234567890', signer: 'person', signer_name: 'Dev Shah', signed_at: '2027-01-02T10:00:00Z', method: 'docusign' }];
  const d = { defaults: {}, project: { title: 'Static <Bloom>' }, generatedAt: '2027-01-15T10:00:00Z', documents: DOCS, categories: ITEM_CATEGORIES, statuses: ITEM_STATUSES, summary: { people: 1, clear: 0, notSigned: 1, items: 1, openItems: 1 },
    people: [{ ...crewCheck(DEAL, { status: 'Awaiting countersign', signatures }), legalName: 'Dev Shah' }], items: [{ title: 'Song: "Night Bus"', category: 'music', party: 'The Late Shifts', terms: '', status: 'signed', state: 'no_copy', signed_on: '2026-11-12', expires_on: null, link: '' }] };
  const html = pageHtml('x', cot.packetBlocks(d)); assert.ok(!html.includes('<Bloom>')); for (const w of ['Not filled in yet', 'Signed: Dev Shah, Jan 2, 2027, in DocuSign. File abcdef123456', 'Being signed', 'No copy linked', 'SHA-256 abcdef1234567890', '&quot;Night Bus&quot;']) assert.ok(html.includes(w), w);
  assert.ok(pageHtml('x', cot.packetBlocks({ ...d, people: [], items: [] })).includes('None listed yet.'));
});
test('starting a right from a template keeps the words already typed', () => {
  const t = { id: 't', name: 'Location release', category: 'location' }; assert.equal(cot.fromTemplate(cot.itemDraft(), t).title, 'Location release'); assert.equal(cot.fromTemplate({ ...cot.itemDraft(), title: 'Diner' }, t).title, 'Diner'); assert.equal(cot.fromTemplate({ ...cot.itemDraft(), templateId: 't' }, undefined).templateId, '');
});

const RULES = pay.DEFAULT_RULES; const T0 = { call: 900, meal1Out: 1230, meal1In: 1260, meal2Out: 180, meal2In: 210, wrap: 390 };
test('a worked day is drawn as clips that add up to the hours, past midnight too', () => {
  const hours = pay.computeDay(T0, RULES); const card = { ...T0, hours }; const clips = pay.clipsOf(card); const sum = (k) => clips.filter((x) => x.kind === k).reduce((t, x) => t + x.to - x.from, 0);
  assert.deepEqual([sum('regular'), sum('half'), sum('double'), sum('meal')], [hours.regularMin, hours.ot15Min, hours.ot2Min, 60]); assert.equal(clips[0].from, 900); assert.equal(clips.at(-1).to, 1830); clips.forEach((x, i) => i && assert.equal(x.from, clips[i - 1].to));
  const axis = pay.axisOf([card]); assert.ok(axis.from <= 900 && axis.to >= 1830); const p = pay.place(clips[0], axis); assert.ok(p.left >= 0 && p.left + p.width <= 1); assert.equal(pay.axisOf([{ hours: null }]), null);
  assert.match(pay.dayLine(card), /^3:00 PM to 6:30 AM, 14\.5\sh worked, 6\.5\sh overtime/);
});
test('hours typed in the form reach the server as it reads them, and come back the same', () => {
  const f = pay.hoursDraft(T0); assert.equal(f.wrap, 1830); assert.equal(f.second, true); assert.deepEqual(pay.hoursOf(f), T0); const one = pay.hoursOf({ ...f, second: false }); assert.equal(one.meal2Out, null); assert.equal(one.meal2In, null);
  assert.equal(pay.hoursNow(pay.hoursDraft(), RULES), null); assert.ok(pay.hoursNow({ ...f, meal1In: null }, RULES).error); assert.equal(pay.hoursNow(f, RULES).calc.workedMin, 870);
});
test('money reads plainly, and a form says what is still missing', () => {
  assert.equal(pay.cash(120000), '$1,200'); assert.equal(pay.cash(8640), '$86.40'); assert.equal(pay.rateLine({ rateCents: 45000, rateUnit: 'day' }), '$450 a day'); assert.equal(pay.rateLine({ deferred: true }), 'No cash rate (deferred)');
  const f = pay.expenseDraft(null, { paidWith: 'petty_cash' }); assert.equal(pay.expenseNeeds(f, true), 'the amount'); const g = { ...f, amount: '12.50', vendor: 'Deli' }; assert.equal(pay.expenseNeeds(g, true), 'whose petty cash it was'); assert.equal(pay.expenseNeeds(g, false), 'a link to the receipt');
  assert.equal(pay.expenseNeeds({ ...g, noReceipt: true, noReceiptReason: 'Meter' }, false), ''); assert.equal(pay.expenseBody({ ...g, receiptUrl: 'https://a.co/x', noReceipt: true }).receiptUrl, '');
  assert.deepEqual(pay.barOf({ plannedCents: 100, actualCents: 150 }, 200), { plan: 0.5, spent: 0.5, over: 0.25 }); assert.match(pay.budgetLine({ totals: { plannedCents: 100000, actualCents: 120000, remainingCents: -20000 } }), /\$200 over\.$/);
});
test('in the preview, approving hours and expenses moves the budget, and nobody signs in someone else\'s place', async () => {
  const { rec, project, other } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../preview/sample-data.json', import.meta.url), 'utf8')); const copy = (v) => structuredClone(v); const ok = (d, status = 200) => ({ ok: status < 400, status, d: copy(d) });
  const people = makePeople({ rec, project, other, ok, copy }); const go = makeMoney({ rec, project, other, ok, copy, people }); const at = `/api/projects/${project}`; const spent = () => go('GET', `${at}/budget`, {}).d.totals.actualCents; const before = spent();
  const wait = go('GET', `${at}/timecards`, {}).d.cards.filter((k) => k.status === 'submitted'); assert.ok(wait.length >= 2); const gross = wait.reduce((t, k) => t + k.pay.grossCents, 0); assert.equal(go('POST', `${at}/timecards/approve`, { ids: wait.map((k) => k.id) }).d.approved, wait.length); assert.equal(spent(), before + gross);
  const e = go('GET', `${at}/expenses`, {}).d.expenses.find((z) => z.status === 'submitted'); go('POST', `/api/expenses/${e.id}/approve`, {}); assert.equal(spent(), before + gross + e.amountCents); go('POST', `/api/expenses/${e.id}/reject`, { reason: 'Wrong total' }); assert.equal(spent(), before + gross);
  const cal = go('GET', `${at}/rates`, {}).d.people.find((p) => p.name === 'Cal Ortiz'); const body = { ...pay.rateDraft(cal.rate), rate: '500' }; assert.equal(go('PUT', `/api/people/${cal.id}/rate`, body).status, 409); assert.equal(go('PUT', `/api/people/${cal.id}/rate`, { ...body, confirmReset: true }).d.acceptanceReset, true); assert.equal(spent(), before + gross);
  assert.equal(go('GET', `/api/me/work/${cal.id}/pay`, {}), null); const mine = go('GET', '/api/me/work/sam-edits/pay', {}).d; assert.equal(mine.rate.accepted, false); go('POST', '/api/me/work/sam-edits/rate/accept', { version: 1 }); assert.equal(go('GET', '/api/me/work/sam-edits/pay', {}).d.rate.accepted, true);
});

const scriptDesk = async () => {
  const { rec, project } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../preview/sample-data.json', import.meta.url), 'utf8')); const copy = (v) => structuredClone(v); const ok = (d, status = 200) => ({ status, d: copy(d) });
  const go = makeScripts({ rec, ok, copy }); let down = false; const call = (method) => async (path, b = {}) => { if (down) throw Object.assign(new Error('offline'), { status: 0 }); const r = go(method, path, copy(b)); if (r.status >= 400) throw Object.assign(new Error(r.d.error), { status: r.status, data: r.d }); return r.d; };
  const api = { get: call('GET'), put: call('PUT'), post: call('POST'), patch: call('PATCH'), del: call('DELETE') }; const id = (await api.get(`/api/projects/${project}/editor`)).docs[0].id;
  // No timer runs on its own, so a test decides when a save happens. The short waits inside the saving still do.
  const open = async (name = 'Sam Rivera') => ed.makeEditor({ id, first: await api.get(`/api/editor/${id}`), canEdit: true, name, api, set: (fn, ms) => (ms < 100 ? setTimeout(fn, ms) : { fn }), clear: () => {} });
  return { api, id, project, open, offline: (v) => { down = v; } };
};
const words = (e) => e.get().els.map((x) => `${x.type}: ${x.text}`);
test('Enter, Tab and typing lay a scene out the way a screenplay is written', async () => {
  const { open } = await scriptDesk(); const e = await open(); const last = e.get().els.at(-1); e.focus(last.id); e.caret(last.id, last.text.length, last.text.length); const was = e.get().els.length;
  const put = (t) => e.type(e.get().want.id, t); const go = (shift) => { const w = e.get().want.id; const n = e.get().els.find((x) => x.id === w).text.length; e.focus(w); e.caret(w, n, n); e.enter(w, { shift }); };
  e.setType(last.id, 'action'); e.caret(last.id, last.text.length, last.text.length); e.enter(last.id); put('int. '); assert.equal(e.get().els.at(-1).type, 'scene'); put('int. ferry - night'); go(); put('Rain.'); go(); e.setType(e.get().want.id, 'character'); put('mar'); go(); put('('); put('(low)'); go(); put('Hold on.'); go(); go();
  assert.deepEqual(words(e).slice(was), ['scene: int. ferry - night', 'action: Rain.', 'character: mar', 'parenthetical: (low)', 'dialogue: Hold on.', 'action: ']);
  for (let i = 0; i < 30 && e.can().undo; i++) e.undo(); assert.equal(e.get().els.length, was); while (e.can().redo) e.redo(); assert.equal(words(e).at(-2), 'dialogue: Hold on.');
});
test('Enter in the middle of a line splits it, Backspace at the start joins it back, and pasted pages become lines', async () => {
  const { open } = await scriptDesk(); const e = await open(); const a = e.get().els.find((x) => x.type === 'action'); const i = e.get().els.indexOf(a); e.focus(a.id); e.caret(a.id, 4, 4); e.enter(a.id);
  assert.equal(e.get().els[i].text, a.text.slice(0, 4).trim()); const b = e.get().els[i + 1]; assert.equal(b.text, a.text.slice(4).trim()); e.joinUp(b.id); assert.equal(e.get().els[i].text.replace(/ /g, ''), a.text.replace(/ /g, ''));
  const t = e.get().els[i].text; e.type(a.id, `${t}\n\nINT. BARN - DAY\n\nHay.\n\nMAYA\nHello.`); assert.deepEqual(words(e).slice(i + 1, i + 5), ['scene: INT. BARN - DAY', 'action: Hay.', 'character: MAYA', 'dialogue: Hello.']);
  // A phone keyboard that sends a line break instead of a key press still means Enter.
  const h = e.get().els[i + 2]; e.type(h.id, 'Hay.\n'); assert.equal(e.get().els[i + 3].type, 'action'); assert.equal(e.get().els[i + 3].text, ''); e.cut(e.get().els[i + 3].id); assert.equal(words(e)[i + 3], 'character: MAYA');
});
test('a review is there to fix by, a new score stands beside the last, and only a finished scene is asked about, once', async () => {
  const { open } = await scriptDesk(); const e = await open(); await e.loadReview(); const first = e.get().review.reviews; assert.equal(first.length, 1);
  await e.askReview('script', ''); const two = e.get().review.reviews; assert.equal(two.length, 2); assert.ok(two[0].score > two[1].score); assert.equal(e.get().reviewing, '');
  assert.deepEqual(howFar(64, 55), { up: true, same: false, words: '9 up from 55 last time' }); assert.equal(howFar(64), null); assert.equal(howFar(50, 50).words, 'The same as last time, 50');
  const at = (n) => e.get().els.filter((x) => x.type === 'scene')[n]; const inside = (n) => e.get().els[e.get().els.indexOf(at(n)) + 1]; const click = (x) => { e.focus(x.id); e.caret(x.id, 0, 0); };
  click(inside(0)); click(inside(1)); assert.equal(e.get().finished, null, 'reading a scene is not finishing it');
  click(inside(1)); e.type(inside(1).id, `${inside(1).text} Nobody else is in.`); assert.equal(e.get().finished, null, 'nothing is said while they write'); click(inside(0)); assert.equal(e.get().finished, null, 'going back is not finishing');
  click(inside(0)); e.type(inside(0).id, `${inside(0).text} She counts.`); click(inside(1)); assert.equal(e.get().finished, at(0).id); e.later(); click(inside(0)); e.type(inside(0).id, `${inside(0).text} Again.`); click(inside(1)); assert.equal(e.get().finished, null, 'asked once');
  await e.askReview(at(0).id); assert.equal(e.get().check.number, '1'); e.dropCheck(); assert.equal(e.get().check, null);
  await e.asks(false); click(inside(1)); e.type(inside(1).id, `${inside(1).text} Rain.`); click(inside(2)); assert.equal(e.get().finished, null, 'they asked it to stop');
  await e.askReview('no-such-scene'); assert.equal(e.get().trouble.about, 'no-such-scene'); assert.ok(e.get().trouble.message);
});
test('a locked script changes only inside a round of colored pages, and words typed as it locked are kept', async () => {
  const { open, api, id } = await scriptDesk(); const e = await open(); const theirs = await open('Dev Shah'); const line = e.get().els.find((x) => x.type === 'action'); e.type(line.id, `${line.text} One is late.`);
  await e.lockScript(); assert.equal(e.canEdit, false); assert.equal(e.canSay, true); assert.equal(e.get().els.find((x) => x.id === line.id).text, `${line.text} One is late.`, 'what they had typed is in the locked draft');
  e.type(line.id, 'Something else.'); e.cut(line.id); e.undo(); assert.equal(e.get().els.find((x) => x.id === line.id).text, `${line.text} One is late.`);
  // Dev was typing when it locked. Nothing Dev wrote goes in, and nothing is lost: it waits for the colored pages.
  const other = theirs.get().els.filter((x) => x.type === 'action').at(-1); theirs.type(other.id, `${other.text} She stops.`); await theirs.flush(); assert.equal(theirs.canEdit, false); assert.equal(theirs.get().error.status, 423); assert.match(theirs.get().els.find((x) => x.id === other.id).text, /She stops\.$/);
  await e.revise('Pink', false); assert.equal(e.get().meta.revision.current, 'Blue', 'the colors go in order'); assert.equal(e.canEdit, true); e.type(line.id, `${line.text} One never comes on.`); await e.flush(); assert.equal(e.get().els.find((x) => x.id === line.id).revision, 'Blue');
  await e.stopRevising(); assert.equal(e.canEdit, false); const v = (await api.get(`/api/editor/${id}/versions`)).versions.map((x) => x.label); assert.ok(v.includes('White: the locked draft') && v.includes('Blue pages'));
  await assert.rejects(e.lock(false), /stay as they are/); await e.revise(null, false); assert.equal(e.get().meta.revision.current, 'Pink');
});
test('two people saving at once choose what happens, and nothing typed is lost on the way', async () => {
  const { open, api, id } = await scriptDesk(); const mine = await open(); const theirs = await open('Dev Shah'); const [a, b] = mine.get().els.filter((x) => x.type === 'action');
  theirs.type(b.id, 'Theirs.'); assert.equal(await theirs.flush(), true); mine.type(a.id, 'Mine.'); assert.equal(await mine.flush(), false); assert.equal(mine.get().status, 'conflict'); assert.equal(mine.get().els.find((x) => x.id === a.id).text, 'Mine.');
  await mine.resolve('merge'); assert.equal(mine.get().status, 'saved'); const saved = (await api.get(`/api/editor/${id}`)).doc.content.elements; assert.equal(saved.find((x) => x.id === a.id).text, 'Mine.'); assert.equal(saved.find((x) => x.id === b.id).text, 'Theirs.');
  theirs.type(a.id, 'No.'); await theirs.flush(); await theirs.resolve('theirs'); assert.equal(theirs.get().els.find((x) => x.id === a.id).text, 'Mine.'); assert.equal(theirs.unsaved(), false);
});
test('with no connection the words stay put and go in once it is back', async () => {
  const { open, api, id, offline } = await scriptDesk(); const e = await open(); const a = e.get().els.find((x) => x.type === 'action'); e.type(a.id, 'Written on a ferry.'); offline(true); assert.equal(await e.flush(), false); assert.equal(e.get().status, 'offline'); assert.equal(e.unsaved(), true);
  offline(false); assert.equal(await e.flush(), true); assert.equal((await api.get(`/api/editor/${id}`)).doc.content.elements.find((x) => x.id === a.id).text, 'Written on a ferry.');
});
test('locked scenes keep their numbers, an omitted one keeps its place, and changed lines carry the revision color', async () => {
  const { open, api } = await scriptDesk(); const e = await open(); const scenes = () => e.get().els.filter((x) => x.type === 'scene'); await e.lock(true); await e.revise('Blue', false); const two = scenes()[1]; const n = two.sceneNumber;
  const a = e.get().els.find((x) => x.type === 'action'); e.type(a.id, 'New words.'); e.omit(two.id); assert.equal(await e.flush(), true); assert.equal(scenes()[1].omitted, true); assert.equal(scenes()[1].sceneNumber, n); assert.equal(e.get().els.find((x) => x.id === a.id).revision, 'Blue');
  await e.stopRevising(); await e.lock(false); assert.ok(scenes().every((s) => !s.omitted)); assert.deepEqual(scenes().map((s) => s.sceneNumber), scenes().map((_, i) => String(i + 1)));
  await e.keep('Table read'); e.type(a.id, 'Worse.'); await e.flush(); const v = (await api.get(`/api/editor/${e.id}/versions`)).versions[0]; assert.equal(v.label, 'Table read'); await e.look(v); assert.equal(e.get().looking.els.find((x) => x.id === a.id).text, 'New words.'); await e.restore(v); assert.equal(e.get().els.find((x) => x.id === a.id).text, 'New words.');
});
test('names already in the script are offered while one is typed', async () => {
  const { open } = await scriptDesk(); const e = await open(); const who = e.get().els.find((x) => x.type === 'character'); const l = e.get().els.at(-1); e.focus(l.id); e.setType(l.id, 'character'); e.type(l.id, who.text.slice(0, 2).toLowerCase()); assert.ok(e.get().names.items.includes(who.text.toUpperCase()));
  e.pickName(e.get().names.items[0], true); assert.equal(e.get().els.at(-1).type, 'dialogue'); assert.equal(e.get().names, null);
});
test('a line wraps and sits where a printed page puts it, and moves in on a phone', () => {
  assert.deepEqual(ed.boxFor('action', ed.FULL), { left: 0, right: 0 }); const d = ed.boxFor('dialogue', ed.FULL); assert.equal(Math.round(d.left), 96); assert.equal(Math.round(ed.FULL - d.left - d.right), 336); assert.ok(ed.boxFor('dialogue', 300).left < 40);
  assert.deepEqual(ed.rowStarts('one two three', 8), [0, 8]); assert.deepEqual(ed.rowStarts('abcdefghij', 4), [0, 4, 8]); assert.deepEqual(ed.rowOf('one two three', 2, 8 * 9.6), { first: true, last: false }); assert.deepEqual(ed.rowOf('one two three', 9, 8 * 9.6), { first: false, last: true });
  assert.deepEqual(ed.putIn('ab cd', 'ab XX cd'), { from: 3, to: 3, text: 'XX ' });
});

test('words kept from the guide go beside what is there, and never over it', () => {
  const plan = { genres: ['Drama'], angle: 'Mine.', logline: 'My own line.', tries: [], premise: '', beats: [{ id: 'a', name: '', text: 'She leaves.' }] };
  assert.deepEqual(onPlan(plan, { goes: 'angle', text: 'More.' }), { angle: 'Mine.\n\nMore.' });
  assert.deepEqual(onPlan(plan, { goes: 'logline', text: 'Another.' }), { logline: 'Another.', tries: ['My own line.'] });
  assert.deepEqual(onPlan({ ...plan, logline: '' }, { goes: 'logline', text: 'Another.' }), { logline: 'Another.' });
  assert.deepEqual(onPlan(plan, { goes: 'genre', text: 'drama' }), {}); assert.equal(onPlan({ ...plan, genres: ['a', 'b', 'c'] }, { goes: 'genre', text: 'Horror' }), null);
  const b = onPlan(plan, { goes: 'beat', text: 'She comes back.' }).beats; assert.equal(b.length, 2); assert.equal(b[0].text, 'She leaves.'); assert.equal(b[1].text, 'She comes back.');
  assert.equal(onPlan({ ...plan, angle: 'x'.repeat(100000) }, { goes: 'angle', text: 'More.' }), null);
  assert.equal(onNapkin({ goes: 'logline', text: 'A line.' }), 'Logline: A line.'); assert.equal(onNapkin({ goes: 'idea', text: 'A line.' }), 'A line.'); assert.equal(wentTo('beat', 'plan'), 'Added to your beats');
});

test('the sample conversation has the same shape as a real answer, and a key never stays in the preview', async () => {
  const rec = { '/api/me': { user: {} } }; const g = makeGuide({ rec, ok: (d) => d }); assert.equal(rec['/api/me'].user.guideOn, true);
  for (const item of [{ kind: 'napkin', body: 'A ferry at night' }, { kind: 'script', title: 'The Long Table', body: '' }, { kind: 'napkin', body: 'x' }]) for (let n = 1; n < 7; n++) {
    const { reply } = g.answer(item, { talk: Array.from({ length: n }, () => ({ me: true, text: 'hm' })) }); const { reminder, ...said } = reply; assert.deepEqual(cleanReply(said), said);
  }
  const kept = g.keys('PUT', '/api/me/ai/openai', { key: 'typed-here' }); assert.equal(JSON.stringify(kept).includes('typed'), false); assert.equal(kept.keys.filter((k) => k.inUse).length, 1);
  assert.equal(g.keys('DELETE', '/api/me/ai/openai').keys[0].inUse, true); assert.equal(g.keys('GET', '/api/studios'), null);
});
