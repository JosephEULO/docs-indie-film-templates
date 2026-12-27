// The director's vision book: its switch, saving, pictures, two people at once, and which scene gets which look.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import * as V from '../web/src/lib/visionBook.js';
import { columns, makeVision, stripOf } from '../native/src/lib/vision.js';
import { fit, within } from '../native/src/lib/pictureSize.js';
import { openScreens } from '../native/src/lib/screens.js';

let w, S; const JPEG = `/9j/${'A'.repeat(200)}`;
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const at = (id, more = '') => `/api/story/${id}/vision${more}`; const read = async (id, who = S.eli) => (await w.call('GET', at(id), undefined, who)).data; const save = (id, b, who = S.eli) => w.call('PATCH', at(id), b, who);
const book = (more = {}) => ({ ...V.EMPTY, ...more }); const look = (id, more = {}) => ({ id, name: '', feel: '', colors: [], light: '', camera: '', pics: [], ...more });
const scenes = [{ number: '1', heading: 'EXT. ROOF - DUSK', eighths: 12 }, { number: '2A', heading: 'INT. DINER - NIGHT', eighths: 4 }];

before(async () => {
  w = await startWorker('visionbook'); S = await seedProduction(w); S.eli = await w.emailSignIn('eli@example.com', 'Eli Park'); S.stranger = await w.emailSignIn('far@example.com', 'Far Away');
  await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'eli@example.com', role: 'editor' }, S.joey); await on('story_dept'); S.idea = (await w.call('POST', `/api/studios/${S.studio}/story`, { title: 'Night Ferry' }, S.eli)).data.id;
});
after(async () => { await w?.dispose(); });

test('it has its own switch, off, and needs only the Story Department', async () => {
  const m = (await w.call('GET', `/api/projects/${S.project}`, undefined, S.joey)).data.modules.find((x) => x.id === 'vision_book'); assert.deepEqual([m.on, m.label], [false, 'Director\'s vision book']);
  assert.equal((await read(S.idea)).code, 'module_off'); assert.equal((await w.call('GET', at(S.idea, '/pictures'), undefined, S.eli)).data.code, 'module_off'); assert.equal((await w.call('GET', `/api/story/${S.idea}`, undefined, S.eli)).data.visionOn, false);
  await on('vision_book'); const r = await read(S.idea); assert.deepEqual([r.book.looks, r.book.version, r.scenes, r.canEdit], [[], 0, null, true]);
  const mods = (o) => Object.entries(o).map(([id, v]) => ({ id, on: v })); assert.ok(openScreens(mods({ story_dept: true, vision_book: true }), false).includes('vision')); assert.ok(!openScreens(mods({ story_dept: false, vision_book: true }), false).includes('vision'));
});
test('only the team can see it, and only editors can change it', async () => {
  assert.equal((await w.call('GET', at(S.idea), undefined, S.stranger)).status, 404); assert.equal((await w.call('GET', at(S.idea))).status, 401);
  const vi = await w.emailSignIn('vi@example.com', 'Vi Lane'); await w.call('POST', `/api/studios/${S.studio}/team`, { email: 'vi@example.com', role: 'viewer' }, S.joey);
  assert.equal((await read(S.idea, vi)).canEdit, false); assert.equal((await save(S.idea, { feel: 'x', baseVersion: 0 }, vi)).status, 403); assert.equal((await w.call('POST', at(S.idea, '/pictures'), { small: JPEG, large: JPEG }, vi)).status, 403);
});
test('everything is saved and comes back, tidied', async () => {
  const r = await save(S.idea, { baseVersion: 0, feel: 'Awake', statement: 'One\r\nTwo', looks: [look('a', { name: '  Night  ', colors: ['#ABC', 'red', '#aabbcc', '0a0b0c'], pics: ['p', 'p'], junk: 1 }), look('a')], refs: [{ id: 'k', url: 'shotdeck.com/x', note: 'n' }, { id: 'bad', url: 'javascript:alert(1)' }, { id: 'p', w: 900, h: 500, colors: ['#111111'] }], scenes: [{ id: '2A', look: 'a', head: 'INT. DINER' }, { id: '2A', look: 'b' }, { id: '3' }] });
  assert.equal(r.status, 200, JSON.stringify(r.data)); const b = (await read(S.idea)).book;
  assert.deepEqual([b.feel, b.statement, b.looks.length, b.looks[0].name, b.looks[0].colors, b.looks[0].pics, 'junk' in b.looks[0]], ['Awake', 'One\nTwo', 1, 'Night', ['#aabbcc', '#0a0b0c'], ['p'], false]);
  assert.deepEqual(b.refs, [{ id: 'k', note: 'n', url: 'https://shotdeck.com/x' }, { id: 'p', note: '', from: '', w: 900, h: 500, colors: ['#111111'] }]); assert.deepEqual(b.scenes, [{ id: '2A', look: 'a', head: 'INT. DINER' }]);
  assert.equal((await save(S.idea, { statement: 'x'.repeat(12001), baseVersion: 1 })).status, 413); assert.equal((await save(S.idea, { looks: Array(25).fill(look('a')), baseVersion: 1 })).status, 413);
  const old = await save(S.idea, { feel: 'Late', baseVersion: 0 }); assert.deepEqual([old.status, old.data.code, old.data.book.feel], [409, 'conflict', 'Awake']);
});
test('a picture has to be a picture, stays inside its story, and goes a day after it is taken out', async () => {
  const put = (b, who = S.eli) => w.call('POST', at(S.idea, '/pictures'), b, who); for (const bad of ['<svg/>', 'data:text/html,x', `iVBOR${'A'.repeat(200)}`, `/9j/${'A'.repeat(200)}<`]) assert.equal((await put({ small: bad, large: JPEG })).status, 400, bad);
  assert.equal((await put({ small: `/9j/${'A'.repeat(140_000)}`, large: JPEG })).status, 400); const { id } = (await put({ small: JPEG, large: JPEG })).data; assert.equal((await w.call('GET', at(S.idea, '/pictures'), undefined, S.eli)).data.pictures[id], `data:image/jpeg;base64,${JPEG}`);
  assert.equal((await w.call('GET', at(S.idea, `/pictures/${id}`), undefined, S.eli)).status, 200); assert.equal((await w.call('GET', at(S.idea, `/pictures/${id}`), undefined, S.stranger)).status, 404);
  const other = (await w.call('POST', `/api/studios/${S.studio}/story`, { title: 'Other' }, S.eli)).data.id; assert.equal((await w.call('GET', at(other, `/pictures/${id}`), undefined, S.eli)).status, 404);
  const { book: b } = await read(S.idea); const left = async () => Object.keys((await w.call('GET', at(S.idea, '/pictures'), undefined, S.eli)).data.pictures).length; const r = await save(S.idea, { refs: [...b.refs, { id, w: 3, h: 2 }], baseVersion: b.version }); await save(S.idea, { refs: b.refs, baseVersion: r.data.book.version }); assert.equal(await left(), 1, 'still there to undo');
  await w.db.prepare("update vision_pictures set created_at = '2020-01-01T00:00:00.000Z'").run(); await save(S.idea, { refs: [], baseVersion: r.data.book.version + 1 }); assert.equal(await left(), 0);
});
test('it follows the idea into a project, and each scene\'s look shows in the breakdown and the shot list', async () => {
  const id = (await w.call('POST', `/api/story/${S.idea}/project`, { title: 'Night Ferry' }, S.joey)).data.id; for (const m of ['script', 'shots']) await on(m); const imp = await w.call('POST', `/api/projects/${id}/script`, { filename: 'a.fountain', scenes }, S.joey); assert.equal(imp.status, 200, JSON.stringify(imp.data));
  const r = (await w.call('GET', `/api/projects/${id}/vision`, undefined, S.eli)).data; assert.deepEqual([r.item.id, r.project.id, r.scenes.map((s) => s.number)], [S.idea, id, ['1', '2A']]);
  for (const k of ['script', 'shots']) { const { looks } = (await w.call('GET', `/api/projects/${id}/${k}`, undefined, S.eli)).data; assert.deepEqual([looks.scenes, looks.looks[0].name], [{ '2A': 'a' }, 'Night'], k); }
  await on('vision_book', false); assert.equal((await w.call('GET', `/api/projects/${id}/script`, undefined, S.eli)).data.looks, null); await on('vision_book');
  assert.equal((await w.call('GET', `/api/projects/${S.project}/vision`, undefined, S.joey)).data.item, null); assert.ok((await w.call('POST', `/api/projects/${S.project}/vision`, {}, S.joey)).data.item.id);
});
test('without its tables and switch, the breakdown and shot list still work', async () => {
  const old = await startWorker('visionbook-old'); const O = await seedProduction(old); await old.db.prepare("delete from app_modules where id = 'vision_book'").run(); for (const t of ['vision_books', 'vision_pictures']) await old.db.prepare(`drop table ${t}`).run();
  await old.call('PUT', '/api/admin/modules/story_dept', { enabled: true }, O.dana); for (const k of ['script', 'shots']) assert.equal((await old.call('GET', `/api/projects/${O.project}/${k}`, undefined, O.joey)).data.looks, null); await old.dispose();
});

test('scenes take a look, give it back, and say when the scene at that number has changed', () => {
  let b = book({ looks: [look('a'), look('b')] }); b = { ...b, ...V.giveLook(b, scenes[0], 'a') }; b = { ...b, ...V.giveLook(b, scenes[1], 'b') }; assert.deepEqual(V.withLooks(b, scenes).map((s) => [s.look.id, s.moved]), [['a', false], ['b', false]]);
  assert.equal(V.withLooks(b, [{ ...scenes[0], heading: 'Ext. Roof, dusk' }])[0].moved, false, 'only its spelling changed'); assert.equal(V.withLooks(b, [{ ...scenes[0], heading: 'INT. CAR - DAY' }])[0].moved, true);
  assert.equal(V.scenesWith({ ...b, ...V.giveLook(b, scenes[0], '') }, scenes, 'a').length, 0); const less = { ...b, ...V.dropLook(b, 'a') }; assert.deepEqual([less.looks.length, less.scenes.map((s) => s.id)], [1, ['2A']]);
  assert.deepEqual(stripOf(scenes).map((s) => s.share), [0.75, 0.25]); assert.equal(stripOf([{ eighths: 0 }])[0].share, 1);
});
test('taking out a picture takes it out of its looks, and colors never repeat or run over', () => {
  const b = book({ refs: [{ id: 'p', w: 1, h: 1, colors: [] }], looks: [look('a', { pics: ['p', 'q'] })] }); const c = V.dropRef(b, 'p'); assert.deepEqual([c.refs, c.looks[0].pics], [[], ['q']]);
  assert.deepEqual(V.addColors(look('a', { colors: ['#111111'] }), ['#111111', '#222222']).colors, ['#111111', '#222222']); assert.equal(V.addColors(look('a'), V.chart(10).flat()).colors.length, 8); assert.ok(V.chart(10).flat().every((x) => V.hexOf(x) === x));
});
test('a picture gives up its own colors, dark to light', () => {
  const px = (list) => Uint8Array.from(list.flatMap(([n, c]) => Array.from({ length: n }, () => [...c, 255]).flat())); const p = V.paletteOf(px([[600, [10, 14, 30]], [250, [60, 50, 45]], [100, [230, 150, 40]], [50, [200, 30, 40]]]));
  assert.deepEqual(p, ['#0a0e1e', '#3c322d', '#c81e28', '#e69628']); assert.deepEqual(V.paletteOf(px([[10, [5, 5, 5]]])), ['#050505']); assert.deepEqual(V.paletteOf([]), []); assert.deepEqual([fit(4000, 3000, 1440), fit(100, 50, 1440)], [{ w: 1440, h: 1080 }, { w: 100, h: 50 }]);
  assert.deepEqual([V.linkOf('example.com/a b'), V.linkOf('ftp://a.com'), V.linkOf('https://me:pw@a.com'), V.linkOf('a.com')], ['', '', '', 'https://a.com/']);
  assert.deepEqual(columns([{ id: 1, h: 2 }, { id: 2, h: 1 }, { id: 3, h: 1 }, { id: 4, h: 1 }], 2, (r) => r.h).map((c) => c.map((r) => r.id)), [[1, 4], [2, 3]]);
});
test('a picture that is too heavy is saved a little softer until it fits', async () => {
  const tried = []; const out = await within(50, async (q) => { tried.push(q); return 'x'.repeat(Math.round(q * 100)); }); assert.deepEqual([out.length, tried], [46, [0.78, 0.62, 0.46]]);
});
test('two people can work on it at once', () => {
  const base = book({ looks: [look('a', { name: 'Night', colors: ['#111111'] })], scenes: [{ id: '1', look: 'a', head: '' }] }); const mine = { ...base, looks: [look('a', { name: 'Night', colors: ['#111111', '#222222'] })], scenes: [...base.scenes, { id: '2', look: 'a', head: '' }] }; const theirs = { ...base, looks: [look('a', { name: 'Late night', colors: ['#111111'] })], scenes: [...base.scenes, { id: '3', look: 'a', head: '' }] };
  const { now, clashes } = V.mergeBooks(base, mine, theirs); assert.deepEqual([clashes, now.looks[0].name, now.looks[0].colors, now.scenes.map((s) => s.id).sort()], [[], 'Late night', ['#111111', '#222222'], ['1', '2', '3']]); assert.deepEqual(V.mergeBooks(base, { ...base, feel: 'a' }, { ...base, feel: 'b' }).clashes, ['feel']);
});
test('pictures are added one by one, a bad one is named and the rest go in, and undo takes one back', async () => {
  let n = 0; const sent = []; const v = makeVision('i', { get: async () => ({ book: { ...book({ looks: [look('a')] }), version: 1 } }), patch: async (_p, b) => ({ book: { ...v.d.get().now, version: b.baseVersion + 1 } }), post: async (_p, b) => { sent.push(b); return { id: `p${++n}` }; }, set: () => 0, clear: () => {} }); await v.d.reload();
  const shrink = async (f) => { if (f === 'bad') throw new Error('bad.heic couldn\'t be opened here.'); return { small: 's', large: 'l', w: 3, h: 2, colors: ['#111111'] }; }; await v.bring(['one', 'bad', 'two'], shrink, 'a'); const now = () => v.d.get().now;
  assert.deepEqual([now().refs.map((r) => r.id), now().looks[0].pics, sent.length, v.d.get().ui.trouble, v.d.get().ui.adding], [['p1', 'p2'], ['p1', 'p2'], 2, 'bad.heic couldn\'t be opened here.', null]); assert.equal(v.pictures.now().small.p1, 'data:image/jpeg;base64,s');
  assert.equal(v.undo(), 'adding the picture'); assert.deepEqual([now().refs.map((r) => r.id), now().looks[0].pics], [['p1'], ['p1']]); const id = v.lookFrom(now().refs[0]); assert.deepEqual(now().looks.at(-1), look(id, { colors: ['#111111'], pics: ['p1'] }));
  const full = v.d.get().now; v.d.change({ refs: Array.from({ length: 59 }, (_, i) => ({ id: `r${i}`, w: 1, h: 1, colors: [] })) }); await v.bring(['x', 'y'], shrink); assert.equal(now().refs.length, 60); assert.match(v.d.get().ui.trouble, /1 didn't fit/); assert.ok(full);
});
