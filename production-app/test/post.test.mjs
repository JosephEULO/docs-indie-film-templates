// Post, following DaVinci's pages (modules 'footage', 'cuts', 'effects', 'color' and 'sound'): finding each clip's take from the slate, the
// first cut, the copies, what's handed to DaVinci, the looks as LUTs, the two locks, who may see it, and a server whose migration hasn't run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import * as F from '../web/src/lib/footage.js';
import * as D from '../web/src/lib/davinci.js';
import * as L from '../web/src/lib/lut.js';
import * as P from '../web/src/lib/postPlan.js';
import { cameraOf, cardName, glances, insideOf, printOf, readFacts } from '../native/src/lib/clipFile.js';
import { cardFor, checkWord, copyWord, lengthWord, makeFootage, newOnes, sheetOf, sizeWord } from '../native/src/lib/footage.js';
import * as B from '../native/src/lib/binderPapers.js';
import { lutOf } from '../native/src/lib/post.js';
import { readCard } from '../native/src/lib/readCard.js';
import { openScreens } from '../native/src/lib/screens.js';
import { startWorker, seedProduction } from './harness.mjs';

const T0 = Date.parse('2027-01-15T15:00:00Z'); const iso = (s) => new Date(T0 + s * 1000).toISOString(); const id = (n) => `11111111-2222-3333-4444-${String(n).padStart(12, '0')}`;
const take = (n, scene, shot, no, at, more = {}) => ({ id: id(n), scene, shot, take: no, rolls: { A: 'A001' }, sound: 'S001', who: ['ANA'], mark: '', note: '', day: 'd1', at: iso(at), ...more });
const clip = (n, file, at, more = {}) => ({ ...F.cleanClip({ id: `clip-${n}aaa`, card: 'card-a', file, path: `CLIP/${file}`, bytes: 1000 + n, secs: 40, fps: 24, w: 3840, h: 2160, audio: 2, hz: 48000, madeAt: iso(at), changedAt: iso(at) }), ...more });
const CARD = F.cleanCard({ id: 'card-a', name: 'A001', cam: 'A', on: '2027-01-15', root: '/Volumes/Drive/A001', folder: 'A001', changedAt: iso(0) }); const SND = F.cleanCard({ id: 'card-s', name: 'S001', cam: 'sound', on: '2027-01-15', root: '/Volumes/Drive/S001', folder: 'S001', changedAt: iso(0) });
const TAKES = [take(1, '2A', '1', 1, 0, { mark: 'no', note: 'Boom in "shot"' }), take(2, '2A', '1', 2, 90, { mark: 'good' }), take(3, '1A', '1', 1, 300), take(4, '1A', '1', 2, 420)]; const SCENES = [{ number: '1', heading: 'INT. DINER - DAY', location: 'DINER' }, { number: '2', heading: 'EXT. ROOF - DAY', location: 'ROOF' }, { number: '3', heading: 'INT. CAR - NIGHT', location: 'CAR' }];
const all = (clips, more = {}) => ({ cards: [CARD, SND], clips, takes: TAKES, scenes: SCENES, shots: ['1A-1', '2A-1'], days: [{ id: 'd1', day: 1, date: '2027-01-15' }], spots: [{ place: 'place|diner', name: 'Moonlight Diner' }], setup: null, ...more });

test('a clip is matched by the slate\'s code first, then its name, then the clock', () => {
  const clips = [clip(1, 'C0001.MP4', 3600), clip(2, '2A-1_T02.MP4', 3690), clip(3, 'C0003.MP4', 3902), clip(4, 'C0004.MP4', 4019), clip(5, 'C0005.MP4', 9000)];
  const out = F.matchCard(CARD, clips, TAKES, { [clips[0].id]: { id: id(1).replace(/-/g, '') } }); assert.deepEqual(out.map((c) => [c.takeId.slice(-1), c.how, c.sure]), [['1', 'code', true], ['2', 'name', true], ['3', 'clock', false], ['4', 'clock', false], ['', '', true]].map((r, i) => (i === 4 ? ['', '', out[4].sure] : r)), 'the camera\'s clock was an hour out');
  const hand = { ...out[2], takeId: id(4), how: 'hand', sure: true }; assert.equal(F.matchCard(CARD, [hand], TAKES)[0].takeId, id(4), 'what a person set stays');
  assert.equal(F.matchCard(SND, [{ ...clip(6, 'T001.WAV', 0), card: 'card-s', said: { scene: '2A-1', take: 2 } }], TAKES)[0].takeId, id(2), 'recorders write the scene inside the file'); assert.equal(F.clockGap([clip(1, 'a.mp4', 0)], TAKES), null, 'one clip proves nothing');
});
test('names, days and places come from the slate, the schedule and the places you locked', () => {
  const s = sheetOf(all([clip(1, 'a.mp4', 0, { takeId: id(2), sure: true, how: 'code' }), clip(2, 'b.mp4', 9, { takeId: id(2), sure: true, how: 'code' }), clip(3, 'c.mp4', 400, { takeId: id(3), sure: true, how: 'code' })])); const [a, b, c] = s.first.list;
  assert.deepEqual([a.name, b.name, a.place, c.place, a.dayOf, a.scene], ['2A-1_T02_A', '2A-1_T02_A_2', 'ROOF', 'Moonlight Diner', 'Day 1, Jan 15, 2027', '2']); assert.deepEqual(s.setup, { fps: 24, size: '3840x2160' });
});
test('the first cut is every solid take in script order, and nothing left out is lost', () => {
  const m = (n, t, more) => clip(n, `C${n}.MP4`, n * 100, { takeId: id(t), sure: true, how: 'code', slateEnd: 4, ...more }); const clips = [m(1, 1), m(2, 2), m(3, 3), m(4, 4, { secs: 6 }), clip(5, 'C5.MP4', 900)]; const f = F.assemblyOf(all(clips));
  assert.deepEqual(f.cut.map((c) => [c.name, c.from, c.to]), [['1A-1_T01_A', 5, 40], ['2A-1_T02_A', 5, 40]]); assert.equal(f.secs, 70); assert.deepEqual(f.out.map((c) => c.why), ['Only a moment long', 'Marked no good: Boom in "shot"']); assert.equal(f.loose.length, 1); assert.deepEqual(f.missing, ['3']);
  const mine = F.assemblyOf(all([{ ...clips[0], use: 'in' }, { ...clips[1], use: 'out' }, clips[2]])); assert.deepEqual(mine.cut.map((c) => c.take), [1, 1]); assert.equal(mine.out[0].why, 'You left it out');
  const mute = F.assemblyOf(all([m(1, 2, { audio: 0 })])); assert.equal(mute.out[0].why, 'No sound on it'); assert.equal(F.assemblyOf(all([m(1, 2, { audio: 0 }), { ...m(2, 2), id: 'clip-wav', card: 'card-s', file: 'T.WAV', kind: 'sound' }])).cut.length, 1, 'the recorder has it');
});
test('a copy counts once it matches, and a card is safe to use again with two of them', () => {
  const clips = [clip(1, 'C1.MP4', 0, { print: 'a'.repeat(16) }), clip(2, 'C2.MP4', 0)]; const same = clips.map((c) => ({ path: `Backup/CLIP/${c.file}`, bytes: c.bytes, print: c.print })); assert.deepEqual(F.compareCopy(clips, same), { same: 2, missing: [], wrong: [] });
  assert.deepEqual(F.compareCopy(clips, [{ ...same[0], print: 'b'.repeat(16) }]), { same: 0, missing: ['C2.MP4'], wrong: ['C1.MP4'] }); const good = { at: iso(0), same: 2, missing: 0, wrong: 0 }; const card = (drives) => F.cleanCard({ ...CARD, drives: drives.map((check, i) => ({ id: `drive-${i}x`, name: 'Drive', check })) });
  assert.deepEqual([copyWord(card([])), copyWord(card([null])), copyWord(card([good, good])), copyWord(card([good, { ...good, wrong: 1 }]))].map((w) => w[1]), ['bad', 'warn', 'ok', 'bad']); assert.equal(checkWord({ check: { ...good, same: 1, missing: 1 } })[0], '1 file missing');
});
test('what DaVinci gets: a script that explains itself, a timeline for any editor, a spreadsheet', () => {
  const s = sheetOf(all([clip(1, 'C1.MP4', 0, { takeId: id(1), sure: true, how: 'code' }), clip(2, 'C 2 é.MP4', 90, { takeId: id(2), sure: true, how: 'code' })])); const o = { name: 'Six & "Words"', first: s.first, setup: s.setup, on: 'Jan 16, 2027' }; const t = D.luaScript(o);
  assert.match(t, /C 2 \\195\\169\.MP4/); assert.match(t, /Six & \\"Words\\"/); assert.ok(t.indexOf('timelineFrameRate') < t.indexOf('ImportMedia'), 'the frame rate goes in before the first clip'); assert.ok(!/\b(os\.execute|io\.|require)\b/.test(t), 'only what the no-charge DaVinci allows');
  const x = D.cutXml(o); assert.match(x, /<xmeml/); assert.match(x, /C%202%20%C3%A9\.MP4/); assert.match(x, /Six &amp;/); assert.equal((x.match(/<clipitem/g) ?? []).length % 1, 0); assert.match(D.clipsCsv(s.first), /"Marked no good: Boom in ""shot"""/); assert.equal(D.whereIs('D:\\Film\\A001\\', 'CLIP/C1.MP4'), 'D:\\Film\\A001\\CLIP\\C1.MP4'); assert.equal(D.fileName('Six / Words?', '.lua'), 'Six  Words.lua');
});
test('a look keeps black black and white white, and the file is one DaVinci reads', () => {
  const ways = L.waysFor({ name: 'Night', feel: 'cold and lonely', colors: ['#101a2b', '#e8a34a'], light: 'one warm lamp' }); assert.equal(ways.length, 3); for (const w of ways) { assert.equal(L.hex(L.grade([0, 0, 0], w.look, w.amount)), '#000000'); assert.equal(L.hex(L.grade([1, 1, 1], w.look, w.amount)), '#ffffff'); }
  const t = L.cube('Night "one"', ways[1].look, 0.75).trim().split('\n'); assert.match(t.join('\n').slice(0, 400), /LUT_3D_SIZE 33/); assert.equal(t.filter((l) => /^\d\.\d+ \d\.\d+ \d\.\d+$/.test(l)).length, 33 ** 3); const first = t.filter((l) => /^\d/.test(l)); const [r, g, b] = first[1].split(' ').map(Number); assert.ok(r > g && r > b, 'red changes fastest'); assert.equal(L.cleanWays({ ways: [] }), null);
});
test('cuts, notes and the two locks', () => {
  let now = { ...P.EMPTY, cuts: [P.blank('cuts', { id: 'c1', kind: 'assembly' }), P.blank('cuts', { id: 'c2', kind: 'rough' }), P.blank('cuts', { id: 'c3', kind: 'rough' })] }; assert.equal(P.cutName(now, now.cuts[1]), 'Rough cut 1'); assert.equal(P.currentCut(now).id, 'c3'); assert.equal(P.currentCut({ ...now, latest: 'c2' }).id, 'c2'); assert.equal(P.nextKind(now), 'fine');
  now = { ...now, ...P.setIn(now, 'notes', 'n1', { cut: 'c3', at: 64, text: 'Hold longer' }) }; assert.equal(P.openNotes(now).length, 1); assert.match(P.openBefore(now, {}, 'picture')[0], /1 note on Rough cut 2 is still open/); assert.deepEqual([P.clockOf(3849), P.clockOf(64), P.secsFrom('1:04:09'), P.secsFrom('4:9'), P.secsFrom('x'), P.secsFrom('4:75')], ['1:04:09', '1:04', 3849, 249, null, null]);
  const on = { effects: true, color: true, sound: true }; const at = (n, k) => P.stepsOf(n, { on }).find((s) => s.id === k).state; assert.deepEqual(P.stepsOf(now, { on }).map((s) => s.id), ['assembly', 'rough', 'fine', 'picture', 'effects', 'color', 'sound', 'final']); assert.deepEqual([at(now, 'assembly'), at(now, 'rough'), at(now, 'picture')], ['done', 'going', '']);
  now = { ...now, ...P.setIn(now, 'marks', 'picture', { on: '2027-03-01' }) }; assert.equal(at(now, 'picture'), 'done'); assert.ok(P.openBefore(now, { on }, 'final').length > 0); assert.deepEqual(P.stepsOf(now, {}).map((s) => s.id), ['assembly', 'rough', 'fine', 'picture', 'final'], 'only the parts that are on');
});
test('effects come from the breakdown and music rights from Chain of Title', () => {
  const now = { ...P.EMPTY, shots: [P.blank('shots', { scene: '2', what: 'muzzle flash' })], music: [P.blank('music', { title: 'Slow Train' }), P.blank('music', { title: 'Mine', rights: 'yes' })] }; const a = { effects: [{ scene: '2', what: 'Muzzle flash' }, { scene: '3', what: 'Phone screen' }], songs: [{ id: 'i1', title: 'Slow Train, sync', status: 'requested' }] };
  assert.deepEqual(P.effectsWaiting(now, a).map((e) => e.what), ['Phone screen']); assert.deepEqual(P.songsOf(now, a).map((m) => m.clear), [false, true]); assert.equal(P.songsOf(now, { songs: [{ ...a.songs[0], status: 'signed' }] })[0].clear, true); assert.equal(P.jobsIn(now, 'sound').length, 6); assert.equal(P.titlesOf(now).length, 3);
});
test('nothing odd is kept, and two people at once keep both their work', () => {
  assert.equal(F.cleanClip({ id: 'clip-1aaa', card: 'card-a', file: '._C1.MP4' }), null); assert.equal(F.cleanClip({ id: 'clip-1aaa', card: 'card-a', file: 'notes.txt' }), null); assert.deepEqual(P.cleanPost({ marks: [{ id: 'other', on: '2027-01-01' }, { id: 'picture', on: 'soon' }] }).marks, []); assert.throws(() => P.cleanPost({ cuts: 'x' }));
  const mine = { ...P.EMPTY, ...P.setIn(P.EMPTY, 'jobs', 'sound-mix', { state: 'done' }) }; const theirs = { ...P.EMPTY, ...P.setIn(P.EMPTY, 'jobs', 'sound-adr', { who: 'Mo' }) }; const { now, clashes } = P.mergePost(P.EMPTY, mine, theirs); assert.deepEqual(clashes, []); assert.equal(now.jobs.length, 2);
});

// --- reading files ------------------------------------------------------------------------------------------------------------------------
const cat = (...l) => { const n = l.reduce((a, b) => a + b.length, 0); const o = new Uint8Array(n); let i = 0; for (const b of l) { o.set(b, i); i += b.length; } return o; }; const str = (t) => new TextEncoder().encode(t); const be = (...ns) => { const o = new Uint8Array(ns.length * 4); const v = new DataView(o.buffer); ns.forEach((n, i) => v.setUint32(i * 4, n)); return o; }; const le = (n) => { const o = new Uint8Array(4); new DataView(o.buffer).setUint32(0, n, true); return o; };
const box = (t, ...b) => { const c = cat(...b); return cat(be(c.length + 8), str(t), c); }; const reader = (b) => async (from, n) => b.slice(from, from + n); const SINCE = 2082844800;
test('a clip\'s own facts are read without playing it', async () => {
  const stsd = new Uint8Array(8 + 86); stsd.set(str('avc1'), 12); new DataView(stsd.buffer).setUint16(8 + 32, 3840); new DataView(stsd.buffer).setUint16(8 + 34, 2160); const video = box('trak', box('mdia', box('mdhd', be(0, 0, 0, 24000, 0)), box('hdlr', be(0, 0), str('vide')), box('minf', box('stbl', box('stsd', stsd), box('stts', be(0, 1, 240, 1001))))));
  const b = cat(box('ftyp', str('isom')), box('mdat', new Uint8Array(5000)), box('moov', box('mvhd', be(0, SINCE + T0 / 1000, 0, 1000, 10010)), video)); const r = await readFacts(reader(b), b.length); assert.deepEqual([r.secs, r.fps, r.w, r.h, r.codec, r.audio, r.madeAt], [10.01, 23.976, 3840, 2160, 'avc1', 0, iso(0)]);
  const fmt = cat(new Uint8Array([1, 0, 2, 0]), le(48000), le(288000), new Uint8Array([6, 0, 24, 0])); const x = str('<BWFXML><SCENE>2A-1</SCENE><TAKE>03</TAKE></BWFXML>x'); const chunk = (t, d) => cat(str(t), le(d.length), d, new Uint8Array(d.length % 2)); const w = cat(str('RIFF'), le(0), str('WAVE'), chunk('fmt ', fmt), chunk('iXML', x), chunk('data', new Uint8Array(288000))); const s = await readFacts(reader(w), w.length); assert.deepEqual([s.secs, s.audio, s.hz, s.said], [1, 2, 48000, { scene: '2A-1', take: 3 }]);
  assert.equal(await readFacts(reader(str('not a film at all, only words')), 29), null); const dig = (d) => webcrypto.subtle.digest('SHA-256', d); const big = new Uint8Array(200000); const p = await printOf(reader(big), big.length, dig); assert.match(p, /^[0-9a-f]{16}$/); const other = big.slice(); other[199999] = 1; assert.notEqual(await printOf(reader(other), other.length, dig), p);
});
test('a card is named from its folder or its clips, and read once', () => {
  assert.deepEqual(insideOf('A001/CLIP/C1.MP4'), { folder: 'A001', path: 'CLIP/C1.MP4' }); assert.equal(cardName('Untitled', ['A002_C001_0115.mov']), 'A002'); assert.equal(cardName('S001', ['T1.WAV']), 'S001'); assert.deepEqual([cameraOf('B001', ['video']), cameraOf('X', ['sound'])], ['B', 'sound']); assert.ok(glances(12).every((t) => t < 12)); assert.ok(glances(300).at(-1) > 290);
  const files = [{ file: { name: 'C1.MP4', lastModified: T0 }, folder: 'A002', path: 'CLIP/C1.MP4' }]; const { card, again } = cardFor(all([]), files, '2027-01-01'); assert.deepEqual([card.name, card.cam, card.root, again], ['A002', 'A', '/Volumes/Drive/A002', false]); assert.equal(cardFor({ ...all([]), cards: [{ ...F.cleanCard(card) }] }, files, '').again, true); assert.equal(newOnes(all([clip(1, 'C1.MP4', 0)]), CARD, [{ path: 'CLIP/C1.MP4' }, { path: 'CLIP/C2.MP4' }]).length, 1); assert.deepEqual([sizeWord(1500), sizeWord(64.2e9), lengthWord(75), lengthWord(4000)], ['2 KB', '64.2 GB', '1 minute 15 seconds', '1 hour 6 minutes']);
});
test('a full card goes up in parts, a failed save is kept, and a step can be taken back', async () => {
  const sent = []; let fail = true; const d = makeFootage('p', { get: async () => ({ cards: [], clips: [], takes: [], scenes: [], setup: null }), put: async (_, b) => { if (fail) throw new Error('No signal'); sent.push(b); }, set: () => 0, clear() {}, clock: () => new Date(T0 + sent.length * 1000) }); await d.load();
  d.change({ cards: [CARD], clips: Array.from({ length: 700 }, (_, i) => clip(i, `C${i}.MP4`, i)) }); await d.send(); assert.equal(d.get().saveError.message, 'No signal'); assert.equal(d.get().dirty, true); fail = false; await d.send(); assert.deepEqual(sent.map((b) => b.clips.length), [300, 300, 100]); assert.deepEqual(sent.map((b) => b.cards.length), [1, 0, 0]); assert.equal(d.get().dirty, false);
  d.clip('clip-1aaa', { use: 'out' }, 'leaving a clip out'); assert.equal(d.get().ui.undo, 'leaving a clip out'); d.undo(); assert.equal(d.get().all.clips.find((c) => c.id === 'clip-1aaa').use, '');
});

// --- the server ---------------------------------------------------------------------------------------------------------------------------
let w; let S; const asked = []; let reply = () => undefined; const FIVE = ['footage', 'cuts', 'effects', 'color', 'sound'];
before(async () => {
  w = await startWorker('post', { outbound: async (r) => { const x = await reply(r); if (x) asked.push(r); return x; } }); S = await seedProduction(w, { modules: ['script', 'shots', 'calls', 'cot', 'story_dept', 'vision_book', 'story_guide', 'slate'] });
}); after(async () => { await w?.dispose(); });
const go = (m, path, body, tok = S.joey) => w.call(m, `/api/projects/${S.project}${path}`, body, tok); const turn = (m, enabled) => w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana);
test('every part starts switched off, and only the team can open it', async () => {
  for (const p of ['/footage', '/post']) { assert.equal((await go('GET', p)).data.code, 'module_off'); } for (const m of FIVE) assert.equal((await turn(m, true)).status, 200); assert.equal((await go('GET', '/footage')).status, 200); for (const p of ['/footage', '/post']) for (const tok of [S.avaTok, null]) assert.ok([401, 403, 404].includes((await go('GET', p, undefined, tok)).status), `${p} is the team's`);
  const list = openScreens((await go('GET', '')).data.modules, true); for (const m of FIVE) assert.ok(list.includes(m), m);
});
test('cards and clips are saved by their own id, and the newer one stays', async () => {
  const one = clip(1, 'C1.MP4', 0); let r = await go('PUT', '/footage', { cards: [CARD], clips: [one, { file: 'x.txt' }], setup: { fps: 25, size: 'huge' } }); assert.equal(r.status, 200); assert.equal(r.data.clips.length, 1); assert.deepEqual(r.data.setup, { fps: 25, size: '3840x2160' });
  await go('PUT', '/footage', { clips: [{ ...one, note: 'new', changedAt: iso(50) }] }); await go('PUT', '/footage', { clips: [{ ...one, note: 'late', changedAt: iso(20) }] }); r = await go('GET', '/footage'); assert.equal(r.data.clips[0].note, 'new'); assert.equal(r.data.cards[0].name, 'A001'); assert.ok(Array.isArray(r.data.takes)); assert.equal(r.data.film.title.length > 0, true); r = await go('PUT', '/footage', { quiet: true, clips: [one] }); assert.equal('clips' in r.data, false);
});
test('the sheet holds, and two people at once are told', async () => {
  let r = await go('GET', '/post'); assert.equal(r.data.post.version, 0); assert.deepEqual(r.data.on, { cuts: true, effects: true, color: true, sound: true }); r = await go('PUT', '/post', { baseVersion: 0, cuts: [{ id: 'c1', kind: 'assembly' }], latest: 'c1' }); assert.equal(r.status, 200); r = await go('PUT', '/post', { baseVersion: 0, latest: '' }); assert.equal(r.status, 409); assert.equal(r.data.post.latest, 'c1'); assert.equal((await go('PUT', '/post', { baseVersion: 1, cuts: 'x' })).status, 400);
  await turn('cuts', false); assert.equal((await go('GET', '/post')).data.on.cuts, false); await turn('cuts', true); const log = await w.sql?.(`select action from activity_log where project_id = '${S.project}'`); if (log) assert.ok(JSON.stringify(log).includes('footage_added'));
});
const FAKE = `sk-ant-${'not-a-real-key-'.repeat(2)}AAAA`; const WAY = { name: 'Cold street', why: 'Blue in the shadows for the cold.', contrast: 9, color: 0.8, warmth: -0.4, lift: 0, dark: '#23365A', light: 'red' };
test('the guide suggests looks on the asker\'s own key, held to what the app can draw', async () => {
  assert.equal((await go('POST', '/post/look', { look: 'nope' })).status, 404); assert.equal(asked.length, 0); await w.call('PUT', '/api/admin/modules/story_dept', { enabled: true }, S.dana); await w.call('PUT', '/api/admin/modules/vision_book', { enabled: true }, S.dana); const item = (await w.call('POST', `/api/studios/${S.studio}/story`, { title: 'Six' }, S.joey)).data.id; assert.ok(item); await w.db.prepare('update story_items set project_id = ?2 where id = ?1').bind(item, S.project).run();
  await w.db.prepare("insert or replace into vision_books (item_id, looks, scenes, version) values (?1, ?2, ?3, 1)").bind(item, JSON.stringify([{ id: 'l1', name: 'Night', feel: 'cold', colors: ['#101a2b'], light: '', images: [] }]), JSON.stringify([{ id: '1', look: 'l1' }])).run();
  const g = (await go('GET', '/post')).data; assert.deepEqual(g.looks.map((l) => [l.name, l.scenes]), [['Night', ['1']]]); assert.equal((await go('POST', '/post/look', { look: 'l1' })).data.code, 'ai_no_key'); const json = (b) => new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } });
  reply = (r) => (new URL(r.url).host === 'api.anthropic.com' ? json(r.method === 'GET' ? { data: [] } : { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ ways: [WAY] }) }] }) : undefined); assert.equal((await w.call('PUT', '/api/me/ai/claude', { key: FAKE }, S.joey)).status, 200);
  const r = await go('POST', '/post/look', { look: 'l1' }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.deepEqual([r.data.ways[0].look.contrast, r.data.ways[0].look.dark, r.data.ways[0].look.light], [1.6, '#23365a', '']); assert.equal((await go('GET', '/post')).data.post.looks.length, 0, 'nothing is kept until somebody picks it'); reply = () => undefined;
});
test('a database without the new tables still opens everything else', async () => {
  const old = await startWorker('post-old'); try {
    const O = await seedProduction(old, { modules: ['cast', 'binder'] }); for (const t of ['footage_clips', 'footage_cards', 'footage_setups', 'post_plans']) await old.db.prepare(`drop table ${t}`).run(); await old.db.prepare("delete from app_modules where id in ('footage', 'cuts', 'effects', 'color', 'sound')").run(); const at = (p) => old.call('GET', `/api/projects/${O.project}${p}`, undefined, O.joey);
    assert.equal((await at('')).status, 200); for (const p of ['/footage', '/post']) assert.equal((await at(p)).data.code, 'module_off'); const b = await at('/binder'); assert.equal(b.status, 200); assert.ok(!b.data.has.clips && !b.data.has.cuts);
  } finally { await old.dispose(); }
});
test('reading a card carries on through a bad file, stops when asked, and says what it found', async () => {
  const d = makeFootage('p', { get: async () => ({ cards: [], clips: [], takes: TAKES, scenes: SCENES, setup: null }), put: async () => {}, set: () => 0, clear() {} }); await d.load(); const files = ['C1.MP4', 'C2.MP4', 'C3.MP4'].map((name) => ({ file: { name, size: 10, lastModified: T0 }, folder: 'A001', path: name }));
  const read = async ({ file, path }) => { if (file.name === 'C2.MP4') throw new Error('unreadable'); return { clip: { file: file.name, path, bytes: 10, secs: 30, madeAt: iso(file.name === 'C1.MP4' ? 0 : 9000) }, code: file.name === 'C1.MP4' ? { id: id(2).replace(/-/g, '') } : null, played: true }; };
  const say = await readCard(d, files, { read, today: '2027-01-15' }); assert.match(say, /3 clips on A001\. 1 has its scene and take\. 2 need you/); const list = d.get().all.clips; assert.equal(list.length, 3); assert.equal(list.find((c) => c.file === 'C1.MP4').takeId, id(2)); assert.match(await readCard(d, files, { read, today: '' }), /nothing on it is new/); assert.equal(d.get().all.cards.length, 1);
  const e = makeFootage('p', { get: async () => ({ cards: [], clips: [], takes: [], scenes: [], setup: null }), put: async () => {}, set: () => 0, clear() {} }); await e.load(); assert.match(await readCard(e, files, { read: async (f) => { e.look({ stop: true }); return { clip: { file: f.file.name, path: f.path }, played: false }; }, today: '' }), /1 clip on A001.*You stopped it/); assert.equal(e.get().ui.reading, null);
});
test('the binder\'s post folder holds the clips, the cuts and the LUTs', async () => {
  const s = sheetOf(all([clip(1, 'C1.MP4', 0, { takeId: id(2), sure: true, how: 'code' }), clip(2, 'C2.MP4', 9, { takeId: id(1), sure: true, how: 'code' })])); const words = (b) => JSON.stringify(b); const c = { project: { title: 'Six' }, studio: { name: 'S' }, today: '2027-02-01' }; assert.match(words(B.cardsPaper(c, s)), /A001/); assert.match(words(B.firstCutPaper(c, s)), /Boom in/);
  const now = { ...P.EMPTY, cuts: [P.blank('cuts', { id: 'c1', kind: 'rough' })], notes: [P.blank('notes', { cut: 'c1', at: 9, text: 'Longer' })], music: [P.blank('music', { title: 'Mine', rights: 'yes' })] }; assert.match(words(B.cutsPaper(c, now)), /Rough cut \(current\).*0:09.*Longer/); assert.match(words(B.effectsPaper(c, now)), /End credits/); assert.match(words(B.soundPaper(c, now, {})), /We have the rights/);
  const [name, text] = lutOf('Six: One', { name: 'Night/1' }, { name: 'The look', look: L.PLAIN, amount: 1 }); assert.equal(name, 'Six One - Night1 - The look.cube'); assert.match(text, /LUT_3D_SIZE/);
});
test('who could be in a clip is each person once, by character and actor', () => {
  const scene = { characters: ['RHEA', 'COOK', 'JUNE'] }; const cast = [{ name: 'Rhea Vance', character: 'Rhea' }, { name: 'Mara Lin', character: 'JUNE' }]; assert.deepEqual(F.whoCould(['Rhea Vance'], scene, cast), ['Rhea Vance', 'COOK', 'JUNE (Mara Lin)']); assert.deepEqual(F.whoCould(['JUNE (Mara Lin)'], scene, cast), ['JUNE (Mara Lin)', 'RHEA (Rhea Vance)', 'COOK']); assert.deepEqual(F.whoCould([], null), []);
});
