// What a phone, an iPad and the sample production do with number 20: the slate with no signal, a person's own times, the paper, and the
// preview answering the way the server does.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startWorker, seedProduction } from './harness.mjs';
import * as slate from '../native/src/lib/slate.js';
import * as info from '../native/src/lib/info.js';
import * as calls from '../native/src/lib/calls.js';
import { sheetBlocks, reportBlocks } from '../native/src/lib/paper.js';
import { paperPdf } from '../native/src/lib/pdfPaper.js';
import { pageHtml } from '../native/src/lib/paperHtml.js';
import { infoPaper, takesPaper } from '../native/src/lib/binderPapers.js';
import { makeCalls } from '../preview/calls.js';
import { makePeople } from '../preview/people.js';
import { makeInfos } from '../preview/info.js';
import { makeSlates } from '../preview/slate.js';
import { readCode, codeFor, mergeTakes, cleanTake } from '../web/src/lib/slate.js';

const copy = (v) => structuredClone(v); const wait = () => new Promise((r) => setTimeout(r, 5));
const w = await startWorker('onset'); const S = await seedProduction(w, { modules: ['cast', 'calls', 'script', 'shots', 'studio_list'] }); after(() => w.dispose?.());
for (const m of ['cs_plus', 'info_page', 'slate', 'cs_confirm', 'cs_report', 'cs_weather']) await w.call('PUT', `/api/admin/modules/${m}`, { enabled: true }, S.dana);

/** A device and a server that can both go away. */
function set() {
  let down = false; let held = null; const box = new Map(); const server = { takes: [], done: {}, puts: 0 }; let n = 0; let full = false;
  const get = async () => { if (down) throw Object.assign(new Error('No signal'), { status: 0 }); return copy({ title: 'Film', takes: server.takes, setups: [{ id: 's', letter: 'A', scene_number: '1', day_id: 'd', description: '', shots: [{ id: 'h1', code: '1A-1', done: false, cameras: ['A', 'B'] }, { id: 'h2', code: '1A-2', done: false, cameras: ['A'] }] }], scenes: [], cast: [], days: [{ id: 'd', day: 1, date: '2027-01-15' }] }); };
  const put = async (_, b) => { if (down) throw Object.assign(new Error('No signal'), { status: 0 }); const mine = copy(b); server.puts += 1; if (held) await held; server.takes = mergeTakes(server.takes, mine.takes); Object.assign(server.done, mine.done); return { takes: copy(server.takes) }; };
  const open = () => slate.makeSlate('p', { get, put, keep: { read: async (k) => copy(box.get(k) ?? null), write: async (k, v) => { if (full) return false; box.set(k, copy(v)); return true; } }, clock: () => new Date(Date.UTC(2027, 0, 15, 12, 0, n += 1)), set: () => 0, clear: () => {} });
  return { open, server, box, down: (v) => { down = v; }, hold: (p) => { held = p; }, fill: (v) => { full = v; } };
}
const take = (n, more) => ({ id: slate.takeId(), shotId: 'h1', scene: '1A', shot: '1', take: n, rolls: { A: 'A001' }, sound: 'S001', who: [], day: 'd', ...more });
test('takes slated with no signal stay on the device, survive the app closing, and arrive once', async () => {
  const d = set(); const a = d.open(); await a.load(); d.down(true); a.slate(take(1)); a.slate(take(2)); a.tick('h1', true); await a.send(); assert.equal(d.server.takes.length, 0); assert.match(slate.sentWord(a.get()), /^2 takes kept on this device/);
  const b = d.open(); await b.load(); assert.equal(b.get().takes.length, 2, 'the app was closed and opened again, still with no signal'); assert.equal(b.get().waiting.length, 2); d.down(false); await b.load(); await b.send(); assert.deepEqual(d.server.takes.map((t) => t.take), [1, 2]); assert.deepEqual(d.server.done, { h1: true }); assert.equal(slate.sentWord(b.get()), 'Every take is saved');
  await a.send(); assert.equal(d.server.takes.length, 2, 'the first copy sends the same two takes, and there are still two'); const c = d.open(); await c.load(); assert.equal(c.get().waiting.length, 0);
});
test('a take changed while it was being sent is sent again with the change', async () => {
  const d = set(); const a = d.open(); await a.load(); let go; d.hold(new Promise((r) => { go = r; })); const t = a.slate(take(1)); const p = a.send(); await wait(); a.edit(t.id, { mark: 'good', note: 'The one' }); go(); await p; assert.deepEqual(a.get().waiting, [t.id]); assert.equal(a.get().takes[0].mark, 'good');
  d.hold(null); await a.send(); assert.equal(d.server.takes[0].mark, 'good'); assert.equal(a.get().waiting.length, 0); a.edit(t.id, { gone: true }); await a.send(); assert.equal(d.server.takes[0].gone, true, 'taken back, never deleted');
});
test('a full device says the takes aren\'t kept, and what\'s on the slate is remembered', async () => {
  const d = set(); const a = d.open(); await a.load(); a.put({ shotId: 'h2', sound: 'S004' }); await wait(); const b = d.open(); await b.load(); assert.equal(b.get().on.shotId, 'h2'); assert.equal(b.get().on.sound, 'S004'); d.fill(true); b.slate(take(1)); await wait(); assert.equal(b.get().unsafe, true); assert.match(slate.sentWord(b.get()), /not saved yet/);
  const shots = slate.shotsOf(b.get().all); assert.equal(slate.nextShot(shots, 'h1').id, 'h2'); assert.equal(slate.nextShot(shots, 'h2').id, 'h1'); assert.equal(slate.dayNow(b.get().all, '2027-01-15'), 'd'); assert.deepEqual(slate.rollsFor(shots[0], { A: 'A003' }), { A: 'A003', B: 'B001' });
  const t = cleanTake({ ...take(4), at: '2027-01-15T12:00:00Z' }); assert.deepEqual(readCode(codeFor(t)), { id: t.id.replace(/-/g, ''), scene: '1A', shot: '1', take: 4, rolls: { A: 'A001' } }, 'the code on the slate names the clip by itself');
});
test('the information page says what a call sheet would miss, and never asks for a child\'s phone', () => {
  assert.equal(info.lacks({ email: '', phone: '', imdb: '' }), 'No email, phone or IMDb link yet'); assert.equal(info.lacks({ email: 'a@b.co', phone: '', imdb: 'x', minor: true }), ''); assert.equal(info.broughtIn({ added: 1, filled: 2, same: 1 }), '1 person added, 2 people filled in, 1 already here');
  assert.deepEqual(info.groupsOf([{ kind: 'crew', department: 'Sound' }, { kind: 'actor' }, { kind: 'crew', department: 'Camera' }]).map(([n]) => n), ['Cast', 'Camera', 'Sound']);
});

const sample = async () => {
  const { rec, project, other } = JSON.parse(await readFile(new URL('../preview/sample-data.json', import.meta.url), 'utf8')); const ok = (d, status = 200) => ({ ok: status < 400, status, d: copy(d) });
  const people = makePeople({ rec, project, other, ok, copy }); const got = { list: { people: [], places: [], gear: [] }, add(x) { this.list.people.push(x); } };
  const infos = makeInfos({ rec, project, ok, copy, got, ask: async (x) => { const r = people('GET', x, {}); return r?.ok ? r.d : null; } }); let slates; const sheets = makeCalls({ rec, ok, copy, people: people.on, places: infos.places, takes: (p) => slates.takes(p) }); slates = makeSlates({ rec, project, ok, copy, calls: sheets, people: people.on });
  const go = async (m, path, b = {}) => (await (infos(m, path, copy(b)) ?? slates(m, path, copy(b)) ?? sheets(m, path, copy(b)))); const id = (await go('GET', `/api/projects/${project}/callsheets`)).d.sheets[0].id; return { rec, project, go, id };
};
const shape = (x) => Object.keys(x).sort();
test('the sample production answers in the same shape as the server', async () => {
  const p = await sample(); const at = `/api/projects/${S.project}`; await w.call('POST', `${at}/callsheets`, {}, S.joey); const real = (await w.call('GET', `${at}/callsheets`, undefined, S.joey)).data.sheets; assert.deepEqual(shape((await p.go('GET', `/api/projects/${p.project}/callsheets`)).d.sheets[0]), shape(real[0]));
  const same = async (mine, theirs, part = (x) => x) => { const a = await p.go('GET', mine); const b = await w.call('GET', theirs, undefined, S.joey); assert.equal(a.status, 200, JSON.stringify(a.d)); assert.equal(b.status, 200, JSON.stringify(b.data)); assert.deepEqual(shape(part(a.d)), shape(part(b.data)), mine); return [a.d, b.data]; };
  await same(`/api/callsheets/${p.id}`, `/api/callsheets/${real[0].id}`); const [a, b] = await same(`/api/callsheets/${p.id}/plus`, `/api/callsheets/${real[0].id}/plus`); assert.deepEqual(shape(a.list.find((x) => x.kind === 'crew')), shape(b.list.find((x) => x.kind === 'crew')));
  await same(`/api/projects/${p.project}/info`, `${at}/info`); await same(`/api/projects/${p.project}/info`, `${at}/info`, (x) => x.people.find((q) => !q.minor)); await same(`/api/projects/${p.project}/slate`, `${at}/slate`); await same(`/api/callsheets/${p.id}/report`, `/api/callsheets/${real[0].id}/report`, (x) => x.planned);
});
test('in the sample, a sheet waits for a checked hospital, goes to who was picked, and an old link opens the newest', async () => {
  const { go, id } = await sample(); const cs = `/api/callsheets/${id}`; const first = (await go('POST', `${cs}/publish`)).d; const link = first.links.find((l) => /Rhea/.test(l.name)).link.split('/c/')[1]; const opened = (await go('GET', `/api/c/${link}`)).d; assert.equal(opened.plusOn, true); assert.equal(opened.you.kind, 'cast'); assert.equal(opened.waiting, undefined, 'who hasn\'t signed is the producer\'s business');
  await go('PUT', cs, { data: { hospital: 'Somewhere else' } }); const no = await go('POST', `${cs}/publish`); assert.equal(no.status, 400); assert.match(no.d.error, /hospital/i); assert.notEqual((await go('GET', `/api/c/${link}`)).d.data.hospital, 'Somewhere else', 'a phone never shows changes that weren\'t sent');
  await go('POST', `${cs}/hospital-ok`, { text: 'Somewhere else' }); const plus = (await go('GET', `${cs}/plus`)).d; assert.ok(plus.changes.length); const rhea = plus.list.find((x) => /Rhea/.test(x.name)); const r = await go('POST', `${cs}/publish`, { only: [rhea.id] }); assert.equal(r.d.sent, 1); assert.equal((await go('GET', `/api/c/${link}`)).d.data.hospital, 'Somewhere else');
  assert.equal((await go('POST', `/api/c/${link}/answer`, { reason: '' })).status, 400); await go('POST', `/api/c/${link}/answer`, { reason: 'Flu' }); assert.equal((await go('GET', `${cs}/plus`)).d.list.find((x) => x.id === rhea.id).declined.reason, 'Flu'); await go('POST', `/api/c/${link}/confirm`); assert.equal((await go('GET', `/api/c/${link}`)).d.you.declined, null);
});
test('someone\'s own times and note reach their sheet, the paper, the printer and the PDF', async () => {
  const { go, id, project } = await sample(); const x = (await go('GET', `/api/callsheets/${id}`)).d; const rhea = x.cast.find((c) => /Rhea/.test(c.name)); assert.deepEqual(calls.ownTimes(x.data, rhea.id).map((t) => t.k), ['pickup', 'makeup', 'onset']); assert.equal(calls.keyTimes(x, 990, rhea.id).filter((t) => t.own).length, 3);
  const mine = sheetBlocks(x, rhea.id); assert.ok(mine.some((b) => b.title === 'Just for you' && /red scarf/.test(b.text))); assert.ok(!JSON.stringify(sheetBlocks(x)).includes('red scarf'), 'a note for one person isn\'t on everybody\'s sheet'); const html = pageHtml('Day 1', mine); assert.match(html, /last dumpling/); assert.match(html, /#cbdff0/); const pdf = paperPdf('Day 1', mine); assert.ok(pdf.pages >= 1); assert.deepEqual(pdf.missed, []);
  const r = (await go('GET', `/api/callsheets/${id}/report`)).d; assert.equal(r.planned.slate.takes, 3); assert.match(JSON.stringify(reportBlocks({ ...r, actuals: r.report.actuals })), /Good takes/);
  const c = { project: { title: 'Static Bloom' }, studio: { name: 'S' }, today: '2027-01-02' }; const i = (await go('GET', `/api/projects/${project}/info`)).d.info; const z = (await go('GET', `/api/projects/${project}/slate`)).d; assert.ok(paperPdf('Places', infoPaper(c, i)).pages >= 1); const t = takesPaper(c, z.takes, z.days); assert.match(t[1].title, /^Day 1/); assert.equal(t[1].rows.length, 3); assert.ok(paperPdf('Takes', t).pages >= 1);
});
test('the sound roll carries on from the last take, on a device that has just been opened', async () => {
  const d = set(); d.server.takes = [take(1, { id: 'x1', at: '2027-01-15T12:00:00Z' }), take(2, { id: 'x2', sound: 'No sound', at: '2027-01-15T12:05:00Z' })]; const a = d.open(); await a.load(); assert.equal(a.get().on.sound, 'S001'); assert.deepEqual(a.get().on.rolls, { A: 'A001' });
});
