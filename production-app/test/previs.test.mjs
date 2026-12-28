// Floor plans, storyboards and previs: the rules for a plan, what a camera sees from it, the order the shots are cut in, and what the
// server keeps. Nothing here uses an AI.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import * as F from '../web/src/lib/floorPlan.js';
import * as B from '../web/src/lib/previs.js';

const SCENE = { number: '2', int_ext: 'INT', time_of_day: 'NIGHT', heading: 'INT. DINER - NIGHT', cast: ['RHEA', 'COOK'] };
const start = () => ({ ...F.EMPTY, ...F.startPlan(F.EMPTY, SCENE) });
const inFrame = (shapes) => shapes.filter((s) => s.oval && s.oval[0] > 0 && s.oval[0] < 160 && s.oval[1] > 0 && s.oval[1] < 90);

test('a plan starts with the room and the scene\'s own cast, and keeps only what it knows', () => {
  const n = start(); assert.deepEqual(n.people.map((p) => p.name), ['RHEA', 'COOK']); assert.equal(n.things.filter((t) => t.kind === 'wall').length, 4); assert.equal(F.startPlan(F.EMPTY, { ...SCENE, int_ext: 'EXT' }).things.length, 0, 'no walls outdoors'); assert.equal(F.isInside({ int_ext: 'INT/EXT' }), true);
  assert.ok(F.hasPlan(n, '2')); assert.ok(!F.hasPlan(n, '3')); assert.deepEqual(F.cleanFloor(n), n, 'what it makes is already clean');
  const c = F.cleanFloor({ things: [{ id: 't1', scene: '2', kind: 'rocket', x: '4', y: 1e9, r: -90, w: 'x', extra: 1 }, { id: 't1', kind: 'wall' }, { kind: 'wall' }], cams: [{ id: 'c', scene: '2', setup: 's', letter: 'Z', high: 99, move: { x: 1, y: 2, r: 400, shot: 'h' } }], people: 'no', rooms: [{ id: '2', w: 1, d: 5000 }, { id: '2' }] });
  assert.equal(c.things.length, 1); assert.deepEqual([c.things[0].kind, c.things[0].y, c.things[0].r, c.things[0].w, 'extra' in c.things[0]], ['box', 250, 270, 3, false]); assert.deepEqual([c.cams[0].letter, c.cams[0].high, c.cams[0].move], ['A', 40, { x: 1, y: 2, r: 40, shot: 'h' }]); assert.deepEqual(c.people, []); assert.deepEqual(c.rooms, [{ id: '2', w: 6, d: 200 }]);
  const two = { ...n, ...F.copyRoom(n, '2', { ...SCENE, number: '5', cast: ['JUNE'] }) }; assert.equal(F.planOf(two, '5').things.length, F.planOf(two, '2').things.length); assert.deepEqual(F.planOf(two, '5').people.map((p) => p.name), ['JUNE']); assert.equal(new Set(two.things.map((t) => t.id)).size, two.things.length);
  assert.deepEqual(F.clearPlan(two, '5'), n);
});
test('two people on one plan: both keep their work, and only the same thing moved twice asks', () => {
  const n = start(); const mine = { ...n, people: n.people.map((p, i) => (i ? p : { ...p, x: 3 })) }; const theirs = { ...n, people: n.people.map((p, i) => (i ? { ...p, y: 4 } : p)), rooms: [{ id: '2', w: 40, d: 30 }] };
  const m = F.mergeFloors(n, mine, theirs); assert.deepEqual(m.clashes, []); assert.equal(m.now.people[0].x, 3); assert.equal(m.now.people[1].y, 4); assert.equal(m.now.rooms[0].w, 40); assert.deepEqual(F.mergeFloors(n, mine, { ...n, people: n.people.map((p, i) => (i ? p : { ...p, x: 9 })) }).clashes, ['people']);
  assert.deepEqual(Object.keys(F.changesIn(n, mine)), ['people']);
});
test('what a camera sees: framed on the face, longer lenses closer, and nobody behind it', () => {
  const n = start(); const cam = { ...F.newCam(n, '2', 's1'), id: 'c1' }; const plan = F.planOf({ ...n, cams: [cam] }, '2'); const rhea = plan.people[0].id; assert.ok(Math.abs(cam.r) < 40 || cam.r > 320, 'it looks up the page, at them');
  const of = (shot) => F.aimOf(plan, cam, shot); assert.ok(of({ size: 'CU', aim: rhea }).tall < of({ size: 'MS', aim: rhea }).tall); assert.ok(of({ lens: '85mm', aim: rhea }).tall < of({ lens: '24mm', aim: rhea }).tall); assert.equal(of({ lens: '35mm' }).mm, 35); assert.equal(F.lensOf('24-70mm'), 24); assert.equal(F.lensOf('Zoom'), 0); assert.equal(F.lensOf(''), 0);
  const face = (shot) => inFrame(F.seenBy(plan, cam, shot)); const cu = face({ size: 'CU', aim: rhea }); assert.equal(cu.length, 1); assert.ok(Math.abs(cu[0].oval[0] - 80) < 2); assert.ok(cu[0].oval[1] > 15 && cu[0].oval[1] < 45); assert.equal(face({ size: '2-shot' }).length, 2, 'both of them');
  assert.equal(inFrame(F.seenBy(plan, { ...cam, r: cam.r + 180, at: '' }, { size: 'WS' })).length, 0, 'turned away, it sees no one');
  assert.equal(F.reallyIs(plan, cam, { size: 'CU', lens: '18mm', aim: rhea }), 'MWS'); assert.equal(F.reallyIs(plan, cam, { size: 'CU', aim: rhea }), '', 'no lens, nothing to say');
  const end = F.aimOf(plan, cam, { size: 'MS', aim: rhea, movement: 'Slow push' }, 1); assert.ok(end.tall < of({ size: 'MS', aim: rhea }).tall); assert.ok(end.y < cam.y);
  for (const s of F.seenBy(plan, { ...cam, x: 9.5, y: 9.4 }, { size: 'WS' })) for (const v of (s.pts ?? [s.oval]).flat()) assert.ok(Number.isFinite(v), 'standing right on someone breaks nothing');
  const ots = { ...plan, cams: [], people: [{ ...plan.people[0], x: 6, y: 9 }, { ...plan.people[1], x: 12, y: 9 }] }; const over = { ...cam, x: 14.5, y: 10, r: 270 }; assert.ok(Math.abs(F.aimOf(ots, over, { size: 'OTS', aim: rhea, lens: '50mm' }).r - F.bearing(over, ots.people[0])) > 1, 'it leans toward the shoulder');
});
test('people move in their own shot, and stay where they got to', () => {
  const n = start(); const p = { ...n.people[0], moves: [{ x: 20, y: 4, r: 0, shot: 'h2' }] }; const cam = { ...F.newCam(n, '2', 's1'), move: { x: 2, y: 2, r: 90, shot: 'h2' } }; const plan = F.planOf({ ...n, people: [p, n.people[1]], cams: [cam] }, '2'); const at = (shot, t) => F.during(plan, ['h1', 'h2', 'h3'], shot, t).people[0].x;
  assert.equal(at('h1', 1), p.x); assert.equal(at('h2', 0), p.x); assert.ok(at('h2', 0.5) > p.x && at('h2', 0.5) < 20); assert.equal(at('h2', 1), 20); assert.equal(at('h3', 0), 20); assert.equal(F.during(plan, ['h1', 'h2', 'h3'], 'h3', 0).cams[0].x, cam.x, 'the camera starts over'); assert.equal(F.during(plan, ['h1', 'h2'], 'h2', 1).cams[0].x, 2);
});
test('dragging: a person, the end of a move, the knob that turns, and a camera that follows someone', () => {
  let now = start(); const [rhea, cook] = now.people; now = { ...now, cams: [{ ...F.newCam(now, '2', 's1'), id: 'c1', at: cook.id }] }; const go = (key, at, o) => { now = { ...now, ...F.dragTo(now, F.planOf(now, '2'), key, at, o) }; }; const of = (id) => F.partOf(F.planOf(now, '2'), id);
  go(rhea.id, { x: 3.3, y: 4.1 }); assert.deepEqual([of(rhea.id).o.x, of(rhea.id).o.y], [3.5, 4], 'half a foot at a time'); go(rhea.id, { x: 900, y: 1 }); assert.equal(of(rhea.id).o.x, 30, 'not off the page'); assert.equal(Math.round(F.facing(F.planOf(now, '2'), of('c1').o)), Math.round(F.bearing(of('c1').o, of(cook.id).o)));
  go('c1~turn', { x: 40, y: of('c1').o.y }); assert.deepEqual([of('c1').o.r, of('c1').o.at], [90, ''], 'turned by hand, it stops following'); now = { ...now, ...F.setPart(now, rhea.id, (o) => ({ moves: [{ x: o.x, y: o.y, r: 0, shot: '' }] })) }; go(`${rhea.id}#0`, { x: 8, y: 8 }); assert.equal(of(rhea.id).o.moves[0].x, 8); assert.equal(of(rhea.id).o.x, 30); assert.equal(of(`${rhea.id}#4`), null); assert.equal(of('gone'), null);
  const plan = F.planOf(now, '2'); assert.equal(F.hitAt(plan, 8, 8), `${rhea.id}#0`); const k = F.knobOf(plan, 'c1'); assert.equal(F.hitAt(plan, k.x, k.y, { sel: 'c1' }), 'c1~turn'); assert.deepEqual(F.takeOut(now, 'c1').cams, []); assert.deepEqual(F.dragTo(now, plan, 'gone', { x: 1, y: 1 }), {});
});
test('touching the plan finds the thing on top, and drawing it never breaks', () => {
  const n = start(); const cam = F.newCam(n, '2', 's1'); const plan = F.planOf({ ...n, cams: [cam], things: [...n.things, { id: 'tb', scene: '2', kind: 'table', x: 12, y: 9, r: 45, w: 6, d: 4, name: 'Booth' }] }, '2');
  assert.equal(F.hitAt(plan, plan.people[0].x, plan.people[0].y), plan.people[0].id); assert.equal(F.hitAt(plan, 12, 9), 'tb'); assert.equal(F.hitAt(plan, cam.x, cam.y), cam.id); assert.equal(F.hitAt(plan, 4, 4), ''); assert.equal(F.lettersOf([{ id: 'a', setup: 's', letter: 'B' }, { id: 'b', setup: 'gone' }], [{ id: 's', letter: 'C' }]).get('a'), 'C-B');
  const d = F.fromAbove(plan, { letters: new Map([[cam.id, 'A']]), paper: true }); assert.ok(d.some((s) => s.words === 'Booth')); assert.ok(d.some((s) => s.words === 'A')); for (const k of Object.keys(F.KINDS)) assert.ok(F.seenBy({ ...plan, things: [{ id: 'x', kind: k, x: 12, y: 6, r: 20, w: F.KINDS[k].w, d: F.KINDS[k].d }] }, cam, { size: 'WS' }).length > 2, k);
});

const sh = (id, size, more) => ({ id, code: id, size, group_kind: 'single', position: 1, cameras: ['A'], ...more }); const SETUPS = [{ id: 's1', letter: 'A', scene_number: '2', shots: [sh('ms', 'MS', { group_kind: 'abc' }), sh('ots', 'OTS', { group_kind: 'ots' }), sh('ecu', 'ECU', { group_kind: 'icu' })] }, { id: 's2', letter: 'B', scene_number: '1', shots: [sh('ws', 'WS')] }, { id: 's3', letter: 'C', scene_number: '9', shots: [sh('lost', 'CU')] }];
const SCENES = [{ number: '1', heading: 'EXT. ROOF' }, SCENE];
test('the cut: wide to close until someone moves one, a shot twice, a shot left out', () => {
  let now = { ...B.EMPTY }; let b = B.boardsOf(now, SCENES, SETUPS); const ids = (n) => b.find((x) => x.number === n).entries.map((e) => e.shot); assert.deepEqual(b.map((x) => x.number), ['1', '2', '9']); assert.deepEqual(ids('2'), ['ms', 'ots', 'ecu']); assert.equal(b[1].entries[0].start, 5); assert.equal(B.lengthOf(b), 5 + 4 + 4 + 2 + 3);
  const go = (fn, n = '2') => { now = { ...now, ...B.recut(now, b, n, fn) }; b = B.boardsOf(now, SCENES, SETUPS); }; go((l) => B.stepOf(l, l[2].id, -1)); assert.deepEqual(ids('2'), ['ms', 'ecu', 'ots']); go((l) => [...l, { ...l[0], id: 'again', secs: 2 }]); assert.deepEqual(ids('2'), ['ms', 'ecu', 'ots', 'ms']); assert.deepEqual(ids('1'), ['ws'], 'the other scenes stay'); assert.deepEqual(B.cleanBoards(now).cut, now.cut);
  go((l) => l, '1'); go((l) => B.stepOf(l, 'again', -1)); assert.deepEqual(ids('2'), ['ms', 'ecu', 'ms', 'ots']); assert.deepEqual(ids('1'), ['ws']);
  now = { ...now, ...B.setFrame(now, 'ecu', { out: true }) }; b = B.boardsOf(now, SCENES, SETUPS); assert.deepEqual(ids('2'), ['ms', 'ms', 'ots']); assert.deepEqual(b[1].left.map((h) => h.id), ['ecu']); assert.match([...B.watchFor(b[1].entries).values()][0], /same shot twice/i); now = { ...now, ...B.setFrame(now, 'ecu', { out: false }) }; assert.deepEqual(now.frames, []);
  b = B.boardsOf(now, SCENES, [{ ...SETUPS[0], shots: SETUPS[0].shots.slice(1) }, ...SETUPS.slice(1)]); assert.deepEqual(ids('2'), ['ecu', 'ots'], 'a deleted shot leaves the cut');
  b = B.boardsOf(now, SCENES, [{ ...SETUPS[0], shots: [...SETUPS[0].shots, sh('new', 'WS')] }]); assert.equal(ids('2').at(-1), 'new', 'a new shot goes last once there\'s a cut');
});
test('playing it, and the lines on a frame', () => {
  const e = B.boardsOf(B.EMPTY, SCENES, SETUPS)[1].entries; assert.equal(B.shotAt(e, 0).e.shot, 'ms'); assert.deepEqual([B.shotAt(e, 6).e.shot, B.shotAt(e, 6).t], ['ots', 0.5]); assert.deepEqual([B.shotAt(e, 99).e.shot, B.shotAt(e, 99).t], ['ecu', 1]); assert.equal(B.shotAt([], 1), null); assert.equal(B.clockOf(65.4), '1:05');
  assert.deepEqual(B.cleanLines([{ c: 'javascript:', w: 900, p: [1, 2, 'x', 5000, 7] }, { p: [] }]), [{ c: '#1c1914', w: 60, p: [1, 2, 0, 1020] }]); assert.throws(() => B.cleanLines([{ p: Array(30000).fill(1) }]), /more than a frame/); assert.deepEqual(B.cleanBoards({ way: 'theater', cut: [{ id: 'a', shot: 's', secs: 1.3 }, { id: 'b' }] }), { cut: [{ id: 'a', scene: '', shot: 's', secs: 1.5, say: '' }], way: '' });
});

let w; let S; const at = () => `/api/projects/${S.project}`; const JPEG = Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.alloc(120)]).toString('base64');
before(async () => { w = await startWorker('previs'); S = await seedProduction(w, { modules: ['script', 'shots'] }); }); after(() => w.dispose());
const on = async (...ids) => { for (const id of ids) await w.call('PUT', `/api/admin/modules/${id}`, { enabled: true }, S.dana); }; const shots = async () => (await w.call('GET', `${at()}/shots`, undefined, S.joey)).data.setups;
let setup; let shot;
test('they arrive off, one switch each', async () => {
  const mods = (await w.call('GET', '/api/admin', undefined, S.dana)).data.modules; assert.deepEqual(['floor_plans', 'storyboards', 'previs'].map((id) => mods.find((m) => m.id === id)?.enabled), [false, false, false]);
  assert.equal((await w.call('GET', `${at()}/floors`, undefined, S.joey)).data.code, 'module_off'); assert.equal((await w.call('GET', `${at()}/boards`, undefined, S.joey)).data.code, 'module_off');
  setup = (await w.call('POST', `${at()}/setups`, { sceneNumber: '2', description: 'Booth' }, S.joey)).data.id; for (const size of ['MS', 'CU', 'ECU']) shot = (await w.call('POST', `/api/setups/${setup}/shots`, { size }, S.joey)).data; assert.equal(shot.code, '2A-3');
});
test('shot names: never the same one twice, and they follow the scene until they\'re filmed', async () => {
  const list = (await shots())[0].shots; await w.call('DELETE', `/api/shots/${list[0].id}`, undefined, S.joey); assert.equal((await w.call('POST', `/api/setups/${setup}/shots`, { size: 'WS' }, S.joey)).data.code, '2A-4');
  await w.call('PATCH', `/api/shots/${list[1].id}`, { done: true }, S.joey); await w.call('PATCH', `/api/setups/${setup}`, { sceneNumber: '3' }, S.joey); assert.deepEqual((await shots())[0].shots.map((h) => h.code), ['2A-2', '3A-3', '3A-4']); await w.call('PATCH', `/api/setups/${setup}`, { sceneNumber: '2' }, S.joey); assert.deepEqual((await shots())[0].shots.map((h) => h.code), ['2A-2', '2A-3', '2A-4']);
});
test('a floor plan saves in parts, keeps versions, and is only for the project\'s own people', async () => {
  await on('floor_plans'); const g = (await w.call('GET', `${at()}/floors`, undefined, S.joey)).data; assert.deepEqual([g.plan.version, g.setups.length, g.canEdit, g.boardsOn], [0, 1, true, false]); const n = start();
  const a = await w.call('PUT', `${at()}/floors`, { rooms: n.rooms, things: n.things, people: n.people, baseVersion: 0 }, S.joey); assert.equal(a.data.plan.version, 1); assert.deepEqual(a.data.plan.people, n.people);
  const b = await w.call('PUT', `${at()}/floors`, { cams: [F.newCam(n, '2', setup)], baseVersion: 1 }, S.joey); assert.equal(b.data.plan.version, 2); assert.deepEqual(b.data.plan.things, n.things, 'the rest stays'); const c = await w.call('PUT', `${at()}/floors`, { people: [], baseVersion: 1 }, S.joey); assert.equal(c.status, 409); assert.equal(c.data.plan.people.length, 2);
  assert.ok([403, 404].includes((await w.call('GET', `${at()}/floors`, undefined, await w.emailSignIn('out@example.com', 'Out Sider'))).status)); assert.equal((await w.call('GET', `${at()}/floors`)).status, 401);
  assert.equal((await w.db.prepare("select count(*) as n from activity_log where action = 'floor_plans_changed'").first()).n, 1, 'one line an hour');
});
test('the storyboard: the shots, the plans when they\'re on, drawings, a picture, and the way it goes', async () => {
  await on('storyboards'); let g = (await w.call('GET', `${at()}/boards`, undefined, S.joey)).data; assert.equal(g.floors.cams.length, 1); assert.equal(g.previsOn, false); const id = g.setups[0].shots[0].id;
  assert.equal((await w.call('PUT', `${at()}/boards`, { way: 'ai', baseVersion: 0 }, S.joey)).data.code, 'module_off', 'the choice comes with previs'); await on('previs'); assert.equal((await w.call('PUT', `${at()}/boards`, { way: 'mix', baseVersion: 0 }, S.joey)).data.boards.way, 'mix');
  assert.equal((await w.call('PUT', `/api/shots/${id}/frame`, { lines: [{ c: '#c0392b', w: 5, p: [1, 1, 9, 9] }] }, S.joey)).status, 200); assert.equal((await w.call('PUT', `/api/shots/${id}/frame`, { small: 'nope', large: 'nope' }, S.joey)).status, 400); assert.equal((await w.call('PUT', `/api/shots/${id}/frame`, { small: JPEG, large: JPEG }, S.joey)).status, 200);
  g = (await w.call('GET', `${at()}/boards`, undefined, S.joey)).data; assert.equal(g.drawn[id].picture, true); assert.equal(g.drawn[id].lines.length, 1, 'the picture leaves the drawing'); assert.ok((await w.call('GET', `${at()}/boards/pictures`, undefined, S.joey)).data.pictures[id].startsWith('data:image/jpeg')); assert.ok((await w.call('GET', `/api/shots/${id}/frame`, undefined, S.joey)).data.picture);
  await w.call('PUT', `/api/shots/${id}/frame`, { small: '', large: '' }, S.joey); assert.equal((await w.call('GET', `/api/shots/${id}/frame`, undefined, S.joey)).status, 404); assert.equal((await w.call('GET', `/api/shots/${id}/frame`)).status, 401);
  await w.call('DELETE', `/api/shots/${id}`, undefined, S.joey); assert.equal((await w.db.prepare('select count(*) as n from shot_frames').first()).n, 0, 'it goes with its shot'); assert.equal((await w.call('PUT', '/api/shots/none/frame', { lines: [] }, S.joey)).status, 404);
});
test('without its tables the rest of the app is untouched', async () => {
  const old = await startWorker('previs-old'); const O = await seedProduction(old, { modules: ['shots'] }); for (const t of ['shot_frames', 'storyboards', 'floor_plans']) await old.db.prepare(`drop table ${t}`).run(); await old.db.prepare("delete from app_modules where id in ('floor_plans', 'storyboards', 'previs')").run();
  assert.equal((await old.call('GET', `/api/projects/${O.project}/shots`, undefined, O.joey)).status, 200); assert.equal((await old.call('GET', `/api/projects/${O.project}/boards`, undefined, O.joey)).data.code, 'module_off'); await old.dispose();
});
test('the binder gets each floor plan and the storyboard as papers, drawn in a PDF', async () => {
  const { boardsPaper, floorsPaper } = await import('../native/src/lib/binderPapers.js'); const { paperPdf } = await import('../native/src/lib/pdfPaper.js'); const { pageHtml } = await import('../native/src/lib/paperHtml.js'); const { unzlibSync } = await import('fflate');
  const now = start(); const c = { project: { title: 'Static Bloom' }, studio: { name: 'Lantern' }, today: '2027-01-02' }; const setups = [{ id: 's1', letter: 'A', scene_number: '2', description: 'Booth', rig: 'Sticks', shots: [{ id: 'h1', code: '2A-1', size: 'MS', lens: '35mm', cameras: ['A'], description: 'Rhea waits', movement: '', group_kind: 'abc', position: 1 }] }];
  const plan = { ...now, cams: [F.newCam(now, '2', 's1')] }; const scene = { number: '2', heading: 'INT. DINER - NIGHT', int_ext: 'INT', time_of_day: 'NIGHT', location: 'DINER', cast: ['RHEA'] };
  const floors = floorsPaper(c, { plan, setups, scenes: [scene] }); assert.equal(floors[1].kind, 'drawings'); assert.match(floors[1].items[0].note, /A: Booth, Sticks/); assert.equal(floorsPaper(c, { plan: F.EMPTY, setups, scenes: [scene] }), null);
  const boards = boardsPaper(c, { boards: { ...B.EMPTY, way: 'mix' }, setups, scenes: [scene], floors: plan, previsOn: true, drawn: { h1: { lines: [{ c: '#c0392b', w: 5, p: [10, 10, 200, 200] }], picture: false } } }, new Map());
  const [one] = boards[1].items; assert.ok(one.shapes.length > 3); assert.match(one.name, /2A-1 {3}MS, 35mm/); assert.match(one.note, /Rhea waits\n4 seconds, live/);
  for (const blocks of [floors, boards]) { const pdf = paperPdf('Test', blocks); assert.equal(pdf.pages, 1); const raw = Buffer.from(pdf.bytes).toString('latin1'); const at = raw.indexOf('stream\n', raw.indexOf('/FlateDecode')) + 7; const page = Buffer.from(unzlibSync(pdf.bytes.subarray(at, raw.indexOf('\nendstream', at)))).toString('latin1'); assert.match(page, / re W n/); assert.ok(!/NaN|undefined|null/.test(page)); assert.equal((page.match(/^q |\nq /g) ?? []).length + (page.match(/ W n/g) ?? []).length * 0, (page.match(/Q(\n|$)/g) ?? []).length); assert.ok(!/NaN|undefined/.test(pageHtml('Test', blocks))); }
});
