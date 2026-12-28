// Distribution: where a film is headed, the checklist that ticks itself from the rest of the app, captions read into a dialogue list, and
// offers that only producers see.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction, daysAgo } from './harness.mjs';
import * as D from '../web/src/lib/distribution.js';
import * as K from '../web/src/lib/marketing.js';
import { sentence } from '../web/src/lib/activity.js';
import { autoDates } from '../worker/src/dates.js';
import { aboutOf, titleOf } from '../native/src/lib/datesBoard.js';
import { say } from '../native/src/lib/home.js';
import { distributionPaper } from '../native/src/lib/binderPapers.js';
import { fill } from '../native/src/lib/binder.js';
import { openScreens } from '../native/src/lib/screens.js';

const sheet = (o = {}) => ({ ...structuredClone(D.EMPTY), ...D.cleanSheet(o) }); const found = (o = {}) => D.foundFrom({ status: 'Development', ...o }); const get = (id, now, f = found()) => D.itemOf(D.ITEMS.find((i) => i.id === id), now, f);

test('every place asks for things that are on the checklist, and each has short words for what\'s missing', () => {
  const ids = D.ITEMS.map((i) => i.id); assert.equal(new Set(ids).size, ids.length); for (const p of D.PLACES) { assert.ok(p.needs.length && p.needs.every((k) => ids.includes(k) && D.NEED[k]), p.id); if (p.link) assert.equal(D.linkOf(p.link), p.link); }
  for (const i of D.ITEMS) { assert.ok(D.STAGES.some(([k]) => k === i.stage), i.id); assert.ok(!/\bfree\b/i.test(i.name + i.say), i.id); assert.ok(i.any || i.deal || i.only || D.PLACES.some((p) => p.needs.includes(i.id)), `${i.id} can turn up`); }
});
test('what\'s typed is kept clean, and two people can work on it at once', () => {
  const s = sheet({ places: ['tv', 'nowhere', 'festivals'], ticks: [{ id: 'dcp', state: 'maybe', name: 'x', by: '2027-02-30' }, { id: 'own-1', stage: 'moon', name: '  Two \n lines ' }], fps: '12', cues: [{ at: '', secs: 40.4, use: 'x' }], audio: '48-24' });
  assert.deepEqual([s.places, s.fps, s.audio, s.ticks.map((t) => [t.state, t.by, t.name, t.stage]), s.cues[0].at, s.cues[0].secs, s.cues[0].use], [['festivals', 'tv'], '', '48-24', [['', '', undefined, undefined], ['', '', 'Two lines', 'final']], null, 40, '']); assert.throws(() => D.cleanSheet({ ticks: Array(201).fill({}) }), /room for 200/); assert.throws(() => D.cleanSheet({ places: 'x' }), /isn't a list/);
  const base = sheet({ places: ['festivals'], ticks: [{ id: 'dcp' }] }); const mine = { ...base, ...D.flipPlace(base, 'tv'), ...D.setTick(base, 'dcp', { state: 'done' }) }; const theirs = { ...base, ...D.flipPlace(base, 'festivals'), ...D.setTick(base, 'tone', { state: 'done' }) };
  const { now, clashes } = D.mergeSheet(base, mine, theirs); assert.deepEqual([now.places, now.ticks.map((t) => [t.id, t.state]), clashes], [['tv'], [['dcp', 'done'], ['tone', 'done']], []]);
});
test('a place puts its files on the list, and an offer brings the last step', () => {
  const names = (now, f = found()) => D.stagesOf(now, f).flatMap((s) => s.items.map((i) => i.id)); assert.ok(names(sheet()).includes('dcp'), 'nothing picked yet, so the whole list shows'); assert.ok(!names(sheet({ places: ['youtube'] })).includes('dcp')); assert.ok(names(sheet({ places: ['festivals'] })).includes('dcp')); assert.ok(names(sheet({ places: ['youtube'] })).includes('lawyer'));
  const offer = found({ offers: [{ state: 'offer' }] }); assert.equal(D.stageNow(offer), 'offer'); assert.deepEqual(['Development', 'Production', 'Post', 'Delivery'].map((status) => D.stageNow(found({ status }))), ['before', 'shoot', 'edit', 'final']);
  const now = sheet({ places: ['festivals'], ticks: [{ id: 'dcp', state: 'done' }, { id: 'dcpcap', state: 'skip' }] }); const p = D.placeNow('festivals', now, found()); assert.deepEqual([p.done, p.of, p.ready], [1, p.items.length, false]); assert.ok(!p.items.some((i) => i.id === 'dcpcap'), 'not needed, so it isn\'t counted');
  const { id, ticks } = D.addOwn(now, 'final', 'Show Mum'); const own = D.stagesOf({ ...now, ticks }, found()).find((s) => s.id === 'final').items.find((i) => i.id === id); assert.deepEqual([own.name, own.own], ['Show Mum', true]);
});
test('what the app already knows ticks itself, and what a person says wins', () => {
  const kit = { ...K.EMPTY, logline: 'A', short: 'B', trailer: 'https://a.test/t', credits: [{ id: 'c', role: 'Director', name: 'Kim Day' }], pics: [{ id: 'p', kind: 'poster', w: 2, h: 3, colors: [], who: [] }] };
  const cot = { items: [{ category: 'location', status: 'signed', state: 'clear', title: 'Diner' }, { category: 'appearance', status: 'requested', state: 'open', title: 'Man at the bar' }, { category: 'insurance', status: 'received', title: 'E&O policy', expired: false }, { category: 'insurance', status: 'received', title: 'Location insurance' }], summary: { clear: 1, notSigned: 0, gaps: 1, openItems: 1, readyForDelivery: false } };
  const f = found({ marketing: { kit, from: {}, people: [] }, cot, run: { list: Array(5).fill({}), aspect: '1.85:1' }, setup: { fps: '24', size: '3840x2160' } }); const now = sheet({ audio: '48-24' }); const of = (id) => { const i = get(id, now, f); return [i.state, i.seen?.say]; };
  assert.deepEqual(of('settings'), ['done', '24 fps, 4K, 1.85:1']); assert.deepEqual(of('releases'), ['going', '1 of 2 still open']); assert.deepEqual(of('title'), ['going', '2 things still open']); assert.deepEqual(of('insurance'), ['done', 'In your Chain of Title']); assert.equal(of('aims')[0], 'done'); assert.equal(of('trailer')[0], 'done'); assert.equal(of('words')[0], 'done'); assert.equal(of('posters')[0], 'going', 'one poster isn\'t three shapes'); assert.equal(of('stills')[0], '');
  assert.equal(get('title', sheet({ ticks: [{ id: 'title', state: 'done' }] }), f).state, 'done'); assert.equal(get('insurance', now, found({ cot: { ...cot, items: [{ category: 'insurance', status: 'received', title: 'Errors and omissions', expired: true }] } })).state, 'going', 'it ran out');
  assert.equal(get('ailog', sheet({ no_ai: '2027-01-02' })).state, 'done'); assert.equal(get('ailog', sheet({ ai: [{ consent: 'ask' }] })).state, 'going'); const warn = D.headsUp(sheet({ places: ['festivals', 'youtube'], fps: '25', ai: [{ consent: 'ask' }] }), f).map(([t]) => t).join(' '); assert.match(warn, /after the festivals/); assert.match(warn, /25 frames a second, and Footage says 24/); assert.match(warn, /haven't said yes/);
});
test('the cue sheet starts from the music in Sound, and one song never shows twice', () => {
  const f = { songs: [{ id: 'm1', title: 'Low Tide', from: 'June Park', clear: true }, { id: 'm2', title: 'Hum', from: '', clear: false }] }; let now = sheet({ cues: [{ id: 'q', title: 'Radio', at: 10, secs: 5, writer: 'V', use: 'seen' }] }); assert.deepEqual(D.cueRows(now, f).length, 3);
  const row = D.cueRows(now, f).find((r) => r.song === 'm1'); now = { ...now, ...D.setCue(now, row, { at: 249, secs: 45, use: 'under' }) }; const again = D.cueRows(now, f); assert.equal(again.length, 3); assert.deepEqual(D.cueGaps(again.find((r) => r.song === 'm1')), [], 'its title and writer still come from Sound'); assert.equal(get('cues', now, { ...found(), ...f }).seen.say, 'No permission yet for 1 piece');
  const csv = D.cueSheet(again); assert.match(csv, /Low Tide/); assert.match(csv, /4:09/); assert.match(csv, /Playing under a scene/); assert.ok(!/(^|,)"?[=+@]/m.test(D.cueSheet([{ ...again[0], title: '=1+1' }])), 'a spreadsheet never runs a title');
});
test('captions become the dialogue list, with what a viewer would trip over', () => {
  const srt = '\ufeff1\r\n00:00:01,000 --> 00:00:03,000\r\nRHEA: You came\r\nback.\r\n\r\n2\r\n00:00:02,500 --> 00:00:03,000\r\n<i>- This caption is far too long for one line, and it flies past</i>\r\n\r\n3\r\n00:01:00,500 --> 00:01:02,000\r\n- Yes.\r\n- No.\r\n';
  const r = D.readSrt(srt); assert.equal(r.n, 3); assert.deepEqual(r.lines.map((l) => [l.who, l.text]), [['RHEA', 'You came back.'], ['', 'This caption is far too long for one line, and it flies past'], ['', 'Yes.'], ['', 'No.']]); assert.deepEqual(r.notes.map((n) => n.split(' ').slice(0, 3).join(' ')), ['1 caption starts', '1 caption goes', '1 caption has']);
  assert.equal(D.codeOf(60.5, '24'), '00:01:00:12'); assert.match(D.dialogueSheet(r.lines, '24'), /RHEA/); assert.equal(D.readSrt('hello'), null); assert.equal(D.readSrt(''), null);
});
test('an offer: what to ask, what would reach you, and their list against ours', () => {
  const [o] = D.cleanOffers({ offers: [{ id: 'o', who: 'Copper', state: 'offer', fee: 25, costs: 400000, capped: 'no', rights: ['ads', 'moon'], years: 7 }] }).offers; assert.deepEqual(o.rights, ['ads']); const ask = D.askThem(o).join(' '); assert.match(ask, /countries/); assert.match(ask, /most your costs/); assert.ok(!/How many years/.test(ask)); assert.equal(D.yours(o, 1000000), 350000); assert.equal(D.yours(o, 100000), 0); assert.equal(D.yours({ ...o, advance: 150000 }, 100000), 150000);
  const l = D.readList('Deliverables\n1. ProRes 422 HQ master\n- Textless elements\n• M&E tracks\n\n4) Closed captions (SCC)\nE&O certificate\nLab access letter'); assert.deepEqual(l.map((a) => a.item), ['', 'master', 'textless', 'stems', 'captions', 'insurance', '']); assert.equal(l[1].name, 'ProRes 422 HQ master');
});
test('it shows on the dates board, the dashboard and paper', () => {
  const days = D.daysOf(sheet({ ticks: [{ id: 'dcp', by: '2027-01-20' }, { id: 'captions', by: '2027-01-22', state: 'done' }, { id: 'stems', by: '2027-01-22', state: 'skip' }] }), D.cleanOffers({ offers: [{ id: 'o', who: 'Copper', state: 'offer', answer: '2027-01-12' }, { id: 'n', who: 'No', state: 'no', answer: '2027-01-12' }] }).offers);
  const cards = autoDates({ project: { settings: '{}' }, events: [], delivery: days, today: '2027-01-10' }).filter((d) => d.auto === 'deliver'); assert.deepEqual(cards.map((d) => [titleOf(d), d.due, d.state, d.what, d.opens]), [['The cinema file (DCP)', '2027-01-20', 'todo', 'item', 'dcp'], ['Captions in English', '2027-01-22', 'done', 'item', 'captions'], ['Answer Copper', '2027-01-12', 'todo', 'offer', 'o']]); assert.match(aboutOf(cards[2]), /Only producers/);
  const line = say({ kind: 'date', auto: 'deliver', what: 'offer', name: 'Copper', project: 'Doors', projectId: 'p', due: '2027-01-12', late: false }); assert.match(JSON.stringify(line), /Answer Copper.*\/project\/p\/distribution/);
  const paper = JSON.stringify(distributionPaper({ studio: { name: 'S' }, project: { title: 'Doors' }, today: '2027-01-10' }, sheet({ places: ['festivals'], fps: '24', no_ai: '2027-01-01', ticks: [{ id: 'dcp', state: 'done', where: 'Blue drive' }] }), found())); assert.match(paper, /Festivals.*Still|Still missing/); assert.match(paper, /Blue drive/); assert.ok(!/undefined|null,"/.test(paper));
});

let w; let S; let eli; let vic; const at = (p = '') => `/api/projects/${S.project}/distribution${p}`; const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200, m); const put = (b, who = S.joey, p = '') => w.call('PUT', at(p), b, who); const read = (who = S.joey, p = '') => w.call('GET', at(p), undefined, who);
before(async () => {
  w = await startWorker('distribution'); S = await seedProduction(w, { modules: ['cast'] }); for (const m of ['my_dashboard', 'dates_board', 'binder']) await on(m); for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  eli = await w.emailSignIn('eli@example.com', 'Eli Park'); vic = await w.emailSignIn('vic@example.com', 'Vic Low');
});
after(async () => { await w?.dispose(); });
test('one switch, off to start with, and only the team gets in', async () => {
  assert.equal((await read()).data.code, 'module_off'); assert.equal((await w.db.prepare("select enabled from app_modules where id = 'distribution'").first()).enabled, 0); await on('distribution'); const r = await read(); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.deepEqual([r.data.sheet.version, r.data.sheet.places, r.data.found.kit, r.data.found.cot, r.data.found.festivals], [0, [], null, null, null]);
  assert.equal((await read(eli)).status, 200); assert.equal((await read(vic)).status, 403); assert.equal((await read(S.avaTok)).status, 404); assert.ok(openScreens([{ id: 'distribution', on: true }], true, true).map((x) => x.id ?? x).includes('distribution'));
});
test('the checklist saves, and somebody else\'s change comes back instead of being lost', async () => {
  const soon = daysAgo(-3); const r = await put({ baseVersion: 0, places: ['festivals', 'tv'], ticks: [{ id: 'dcp', by: soon, who: 'Priya' }], cues: [{ id: 'q', title: 'Radio' }] }, eli); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.sheet.version, 1); const c = await put({ baseVersion: 0, fps: '24' }); assert.deepEqual([c.status, c.data.code, c.data.sheet.version], [409, 'conflict', 1]); assert.equal((await put({ baseVersion: 1, ticks: 'x' })).status, 400); assert.equal((await put({ baseVersion: 1 }, vic)).status, 403);
  const has = (await w.call('GET', `/api/projects/${S.project}/binder`, undefined, S.joey)).data.has; assert.deepEqual([has.places, has.cues], [2, 1]); const log = (await w.db.prepare("select action, detail from activity_log where action = 'distribution_changed'").all()).results; assert.equal(log.length, 1); assert.match(sentence({ ...log[0], detail: JSON.parse(log[0].detail), actor_name: 'Eli Park' }), /Eli Park worked on/);
});
test('offers and quotes are for producers, on every screen they could turn up', async () => {
  const soon = daysAgo(-2); for (const who of [eli, vic]) { assert.equal((await read(who, '/offers')).status, 403); assert.equal((await put({ baseVersion: 0, offers: [] }, who, '/offers')).status, 403); } const r = await put({ baseVersion: 0, offers: [{ id: 'o', who: 'Copper Lantern', state: 'offer', advance: 150000, answer: soon }], quotes: [{ id: 'i', who: 'Harbor', cost: 420000 }] }, S.joey, '/offers'); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.deals.version, 1);
  const cards = async (who) => (await w.call('GET', `/api/projects/${S.project}/dates`, undefined, who)).data.cards.filter((d) => d.auto === 'deliver').map((d) => d.what).sort(); assert.deepEqual(await cards(S.joey), ['item', 'offer']); assert.deepEqual(await cards(eli), ['item']); assert.equal((await read()).data.found.offer, true); const e = await read(eli); assert.equal(e.data.found.offer, false); assert.ok(!JSON.stringify(e.data).includes('Copper'));
  const needs = async (who) => (await w.call('GET', '/api/me/home', undefined, who)).data.needs.filter((n) => n.auto === 'deliver').map((n) => n.name).sort(); assert.deepEqual(await needs(S.joey), ['Copper Lantern', 'The cinema file (DCP)']); assert.ok(!(await needs(eli)).includes('Copper Lantern')); const log = await w.db.prepare("select detail from activity_log where action = 'offers_changed'").all(); assert.equal(log.results.length, 1); assert.ok(!log.results[0].detail.includes('Copper'), 'the log says something changed, never who offered');
});
test('Chain of Title and the kit tick things here while they\'re on, and the binder gets a paper', async () => {
  await on('cot'); await on('marketing'); const add = await w.call('POST', `/api/projects/${S.project}/cot/items`, { category: 'insurance', title: 'E&O insurance', status: 'received' }, S.joey); assert.ok(add.status < 300, JSON.stringify(add.data)); const r = (await read()).data; assert.equal(r.found.cot.eo.status, 'received'); assert.equal(D.itemOf(D.ITEMS.find((i) => i.id === 'insurance'), r.sheet, r.found).state, 'done'); assert.ok(r.found.kit);
  const api = { get: async (p) => { const x = await w.call('GET', p, undefined, S.joey); if (x.status !== 200) throw Object.assign(new Error('no'), { status: x.status, data: x.data }); return x.data; } }; const b = await fill({ project: { id: S.project, title: 'Doors' }, studio: { name: 'S' }, modules: [{ id: 'distribution', on: true }], today: '2027-01-10', pick: ['delivery'], api }); assert.deepEqual(b.left, []); assert.deepEqual(b.folders[0].files.map((f) => f.path).sort(), ['Distribution checklist.pdf', 'Music cue sheet.csv']);
  await on('distribution', false); assert.equal((await read()).data.code, 'module_off'); assert.deepEqual((await w.call('GET', `/api/projects/${S.project}/dates`, undefined, S.joey)).data.cards.filter((d) => d.auto === 'deliver'), []);
});
