// Fuller call sheets, the information page and the slate, against the Worker and a local database. The map, hospital and email services
// are stand-ins here: nothing real is asked.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { hospitalsNear, findPlace } from '../worker/src/geo.js';
import { cleanMore, copyDay, hospitalOk, milesBetween, MORE, shiftDay, whatChanged } from '../web/src/lib/callPlus.js';
import { codeFor, dayCount, mergeTakes, nextRoll, nextTake, partsOf, readCode, whoIn } from '../web/src/lib/slate.js';
import { qr } from '../web/src/lib/qr.js';

const asked = []; const mail = [];
const HOSPITALS = [['310001', 'TRINITAS MEMORIAL', '1 FIRST ST', 'ELIZABETH', '07202', 'Acute Care Hospitals'], ['310002', 'FAR AWAY GENERAL', '2 SECOND ST', 'CAPE MAY', '08204', 'Acute Care Hospitals'], ['310003', 'NEWARK BETH', '3 THIRD ST', 'NEWARK', '07112', 'Acute Care Hospitals'], ['310004', 'QUIET MINDS', '4 FOURTH ST', 'ELIZABETH', '07201', 'Psychiatric'], ['310005', 'MIDDLE HOSPITAL', '5 FIFTH ST', 'EDISON', '08817', 'Acute Care Hospitals']];
const SPOTS = { 310001: '-74.21,40.66', 310002: '-74.9,38.95', 310003: '-74.23,40.71', 310005: '-74.36,40.51' };
async function world(req) {
  const u = new URL(req.url); asked.push(u.host + u.pathname);
  if (u.host === 'geocoding-api.open-meteo.com') return Response.json(/elizabeth|jersey/i.test(u.searchParams.get('name')) ? { results: [{ name: 'Elizabeth', admin1: 'New Jersey', country: 'United States', country_code: 'US', latitude: 40.664, longitude: -74.21, timezone: 'America/New_York' }] } : {});
  if (u.pathname.endsWith('/onelineaddress')) return Response.json({ result: { addressMatches: /^12 Main/.test(u.searchParams.get('address')) ? [{ matchedAddress: '12 MAIN ST, ELIZABETH, NJ, 07202', coordinates: { x: -74.2, y: 40.65 }, addressComponents: { zip: '07202', state: 'NJ', city: 'ELIZABETH' } }] : [] } });
  if (u.pathname.endsWith('/addressbatch')) { const t = await req.text(); return new Response(Object.entries(SPOTS).filter(([id]) => t.includes(id)).map(([id, at]) => `"${id}","an address, NJ","Match","Exact","AN ADDRESS","${at}","1","L"`).join('\n')); }
  if (u.host === 'data.cms.gov') return Response.json({ results: HOSPITALS.map(([facility_id, facility_name, address, citytown, zip_code, hospital_type]) => ({ facility_id, facility_name, address, citytown, state: 'NJ', zip_code, hospital_type, telephone_number: '(908) 555-0100' })) });
  if (u.host === 'api.brevo.com') { const b = await req.json(); if (b.to[0].email.startsWith('bounce')) return new Response('{}', { status: 400 }); mail.push(b); return Response.json({ messageId: 'x' }); }
  return undefined;
}
const w = await startWorker('csplus', { outbound: world, bindings: { BREVO_API_KEY: 'stand-in', MAIL_FROM: 'calls@app.test' } });
const S = await seedProduction(w, { modules: ['cast', 'calls', 'script', 'shots'] }); after(() => w.dispose());
const on = (id, enabled = true) => w.call('PUT', `/api/admin/modules/${id}`, { enabled }, S.dana);
const get = (p, t = S.joey) => w.call('GET', p, undefined, t); const post = (p, b = {}, t = S.joey) => w.call('POST', p, b, t); const patch = (data, more = {}) => w.call('PATCH', `/api/callsheets/${S.sheet}`, { data, ...more }, S.joey);
const token = (l) => l.split('/c/')[1]; const day = new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10); const at = () => `/api/callsheets/${S.sheet}`;

test('everything new arrives switched off, and says so', async () => {
  S.sheet = (await post(`/api/projects/${S.project}/callsheets`, { date: day })).data.id;
  for (const m of ['info_page', 'cs_plus', 'slate']) assert.equal((await w.db.prepare('select enabled from app_modules where id = ?1').bind(m).first()).enabled, 0);
  for (const p of [`${at()}/plus`, `/api/projects/${S.project}/info`, `/api/projects/${S.project}/slate`]) assert.equal((await get(p)).data.code, 'module_off', p);
  const s = (await get(at())).data; assert.equal('more' in s.data, false); await patch({ banner: 'Hi', more: { unit: 'Second unit' } }); assert.equal('more' in (await get(at())).data.data, false);
});

test('with everything off, a phone shows what was sent and an old link opens the newest one', async () => {
  await patch({ location: 'Red Hook, Brooklyn' }); const one = (await post(`${at()}/publish`)).data; const ava = token(one.links.find((l) => l.name === 'Ava Lin').link);
  await patch({ location: 'Somewhere else' }); assert.equal((await get(`/api/c/${ava}`, null)).data.data.location, 'Red Hook, Brooklyn', 'a change that hasn\'t been sent stays with the producer');
  await post(`${at()}/publish`); const now = (await get(`/api/c/${ava}`, null)).data; assert.equal(now.data.location, 'Somewhere else'); assert.equal(now.sheet.version, 2);
  assert.equal('changes' in now.you, false); assert.equal('waiting' in now, false); S.ava0 = ava;
});

test('a fuller sheet can\'t go out without a date, a place and a hospital somebody checked', async () => {
  await on('cs_plus'); await on('cs_confirm'); await patch({ location: 'Red\'s Diner, 12 Main St, Elizabeth, NJ 07202' });
  let p = (await get(`${at()}/plus`)).data; assert.deepEqual(p.missing.filter((m) => m.stop).map((m) => m.text), ['There\'s no nearest hospital.']); assert.equal((await post(`${at()}/publish`)).data.code, 'not_ready');
  const h = (await post(`${at()}/hospitals`)).data; assert.equal(h.near, '12 MAIN ST, ELIZABETH, NJ, 07202'); assert.deepEqual(h.hospitals.map((x) => x.name), ['Trinitas Memorial', 'Newark Beth', 'Middle Hospital']); assert.equal(h.hospitals[0].address, '1 First St, Elizabeth, NJ 07202'); assert.ok(h.hospitals[0].miles < 2);
  assert.ok(asked.every((a) => !/ava|priya/i.test(a)));
  const text = `${h.hospitals[0].name}, ${h.hospitals[0].address}`; await patch({ hospital: text, more: { er: { ok: { by: 'Nobody', text, for: 'x' } } } }); p = (await get(`${at()}/plus`)).data; assert.match(p.missing[0].text, /Nobody has checked/, 'the app can\'t say it was checked, only the server');
  const ok = (await post(`${at()}/hospital-ok`, { text })).data; assert.equal(hospitalOk(ok.data), true); assert.equal((await get(`${at()}/plus`)).data.missing.some((m) => m.stop), false);
  await patch({ location: '99 Elsewhere Rd, Newark, NJ' }); assert.match((await get(`${at()}/plus`)).data.missing[0].text, /Nobody has checked/, 'a new location needs a new look'); await patch({ location: 'Red\'s Diner, 12 Main St, Elizabeth, NJ 07202' });
});

test('own times, someone who isn\'t needed, choosing who gets it, and what changed', async () => {
  await patch({ general: 480, more: { people: { [S.ava]: { status: 'work', call: 420, pickup: 390, note: 'Bring the red coat' }, [S.priya]: { status: 'off' } }, banners: [{ text: 'Cold night. Layers.', tone: 'red' }], quote: { text: 'Go slow.', by: 'A grip' }, files: [{ name: 'Map', link: 'https://example.com/map.pdf', who: 'all' }, { name: 'Bad', link: 'javascript:alert(1)', who: 'all' }] } });
  const s = (await get(at())).data; assert.deepEqual(s.crew, []); assert.deepEqual(s.idle.map((x) => x.name), ['Priya Raman']);
  const r = (await post(`${at()}/publish`, { only: [S.ava] })).data; assert.equal(r.sent, 1); const page = (await get(`/api/c/${S.ava0}`, null)).data;
  assert.ok(page.you.changes.some((t) => /Your call moved from .* to 7:00 AM/.test(t)), JSON.stringify(page.you.changes)); assert.equal(page.data.more.people[S.ava].pickup, 390); assert.equal(page.you.kind, 'cast'); assert.equal('idle' in page, false);
  const p = (await get(`${at()}/plus`)).data; assert.equal(p.list.find((x) => x.id === S.ava).state, 'sent'); assert.equal(p.list.find((x) => x.kind === 'team').state, 'old'); assert.equal(p.list.find((x) => x.id === S.ava).call, 420);
  const gone = await get(`/api/c/${S.priya0 ?? 'x'}`, null); assert.equal(gone.status, 404); assert.equal((await post(`${at()}/publish`, { only: ['nobody'] })).status, 400);
});

test('a typo is fixed quietly, and a new call time isn\'t', async () => {
  const before = (await get(at())).data.sheet.version; await patch({ more: { quote: { text: 'Go slowly.', by: 'A grip' }, safety: ['Drink water.'] } }); const f = await post(`${at()}/fix`); assert.equal(f.status, 200, JSON.stringify(f.data)); assert.equal(f.data.version, before);
  assert.equal((await get(`/api/c/${S.ava0}`, null)).data.data.more.quote.text, 'Go slowly.'); await patch({ general: 500 }); const no = await post(`${at()}/fix`); assert.equal(no.data.code, 'too_big'); assert.match(no.data.error, /new version/); await patch({ general: 480 });
});

test('"I can\'t make it" takes a reason, reaches the producers, and confirming takes it back', async () => {
  assert.equal((await post(`/api/c/${S.ava0}/answer`, { reason: '' }, null)).status, 400); const no = await post(`/api/c/${S.ava0}/answer`, { reason: 'I\'m sick' }, null); assert.equal(no.status, 200, JSON.stringify(no.data));
  assert.equal((await get(`/api/c/${S.ava0}`, null)).data.you.declined.reason, 'I\'m sick'); assert.equal((await get(`${at()}/plus`)).data.list.find((x) => x.id === S.ava).declined.reason, 'I\'m sick');
  const out = (await w.db.prepare("select to_email, subject from outbox where kind = 'call_answer'").all()).results; assert.equal(out.length, 1); assert.match(out[0].subject, /Ava Lin can't make day 1/);
  await post(`/api/c/${S.ava0}/confirm`, {}, null); assert.equal((await get(`/api/c/${S.ava0}`, null)).data.you.declined, null);
});

test('a phone number shows only with that person\'s yes, and never for anyone under 18', async () => {
  await w.db.prepare("update people set phone = '555-0101' where id = ?1").bind(S.ava).run(); assert.deepEqual((await get(`/api/c/${S.ava0}`, null)).data.contacts, {});
  await post(`/api/c/${S.ava0}/contact`, { share: true }, null); assert.equal((await get(`/api/c/${S.ava0}`, null)).data.contacts[S.ava].phone, '555-0101');
  await w.db.prepare('update people set is_minor = 1 where id = ?1').bind(S.ava).run(); const p = (await get(`/api/c/${S.ava0}`, null)).data; assert.deepEqual(p.contacts, {}); assert.equal(p.you.canShare, false); assert.equal((await post(`/api/c/${S.ava0}/contact`, { share: true }, null)).status, 403); await w.db.prepare('update people set is_minor = 0 where id = ?1').bind(S.ava).run();
});

test('a test link shows the draft and never counts as opened; the calendar has the person\'s own call', async () => {
  await patch({ banner: 'Only a draft' }); const t = (await post(`${at()}/test`, { personId: S.ava })).data; const seen = (await get(`/api/c/${token(t.link)}`, null)).data; assert.equal(seen.test, true); assert.equal(seen.data.banner, 'Only a draft'); assert.equal((await get(`/api/c/${S.ava0}`, null)).data.data.banner !== 'Only a draft', true);
  assert.equal((await post(`/api/c/${token(t.link)}/confirm`, {}, null)).status, 404); await w.db.prepare("update cs_tests set expires_at = '2020-01-01T00:00:00Z'").run(); assert.equal((await get(`/api/c/${token(t.link)}`, null)).status, 404);
  const ics = (await get(`/api/c/${S.ava0}/day.ics`, null)).data.raw; assert.match(ics, new RegExp(`DTSTART:${day.replace(/-/g, '')}T070000`)); assert.equal(ics.split('\r\n').every((l) => l.length <= 74), true);
});

test('it can wait for its time, goes out by itself, and says so when it couldn\'t', async () => {
  const later = new Date(Date.now() + 3600e3).toISOString(); assert.equal((await post(`${at()}/later`, { at: later })).data.code, 'no_email'); await on('email'); assert.equal((await post(`${at()}/later`, { at: '2020-01-01T00:00:00Z' })).data.code, 'too_soon');
  assert.equal((await post(`${at()}/later`, { at: later })).data.later.at, later); const run = async () => (await w.mf.getWorker()).scheduled({ cron: '*/10 * * * *' }); const v = async () => (await get(at())).data.sheet.version; const was = await v(); await run(); assert.equal(await v(), was, 'not yet');
  await w.db.prepare("update cs_later set send_at = '2020-01-01T00:00:00.000Z'").run(); await run(); assert.equal(await v(), was + 1); assert.ok(mail.some((m) => /Revised call sheet/.test(m.subject))); assert.equal((await get(`${at()}/plus`)).data.later, null);
  await post(`${at()}/later`, { at: later }); await patch({ hospital: '' }); await w.db.prepare("update cs_later set send_at = '2020-01-01T00:00:00.000Z'").run(); await run(); assert.match((await get(`${at()}/plus`)).data.later.problem, /no nearest hospital/); assert.equal(await v(), was + 1); assert.equal((await w.call('DELETE', `${at()}/later`, undefined, S.joey)).data.later, null); await on('email', false);
});

test('a day copied from another, a second unit, and the studio\'s other films that day', async () => {
  const c = (await post(`/api/projects/${S.project}/callsheets/copy`, { from: S.sheet })).data; assert.equal(c.dayNumber, 2); const d = (await get(`/api/callsheets/${c.id}`)).data; assert.equal(d.sheet.date, ''); assert.deepEqual(d.data.more.people, {}); assert.equal(d.data.general, 480);
  const u = (await post(`/api/projects/${S.project}/callsheets/copy`, { from: S.sheet, sameDay: true })).data; assert.equal(u.dayNumber, 1); assert.equal((await get(`/api/callsheets/${u.id}`)).data.data.more.unit, 'Second unit');
  const other = (await post(`/api/studios/${S.studio}/projects`, { title: 'Paper Boats', type: 'short' })).data; const id = other.id ?? other.project?.id; assert.ok(id); { await post(`/api/projects/${id}/callsheets`, { date: day }); const all = (await get(`/api/projects/${S.project}/shoot-days`)).data.days; assert.deepEqual(all.map((x) => [x.title, x.date, x.both]), [['Paper Boats', day, []]]); }
  const mine = (await get(`/api/me/work/${S.ava}/days`, S.avaTok)).data.days; assert.equal(mine.length, 1); assert.equal(mine[0].call, 420); assert.equal((await get(`/api/me/work/${S.ava}/days`, S.priyaTok)).status, 404);
});

test('the information page: two people at once, a pasted list, and a place on the sheet', async () => {
  await on('info_page'); await on('studio_list'); const p = `/api/projects/${S.project}/info`; assert.equal((await get(p, S.avaTok)).status, 404); const i = (await get(p)).data; assert.deepEqual(i.info.places, []); assert.equal(i.people.length, 2);
  const lot = { id: 'p1', kind: 'parking', name: 'Church lot', address: '20 Main St, Elizabeth, NJ', pin: { lat: 40.65, lon: -74.2 } }; assert.equal((await w.call('PUT', p, { places: [lot], baseVersion: 0 }, S.joey)).status, 200); assert.equal((await w.call('PUT', p, { places: [], baseVersion: 0 }, S.joey)).data.code, 'conflict');
  await patch({ more: { spots: ['p1', 'gone'] } }); const s = (await get(at())).data; assert.equal(s.places.length, 1); assert.equal(s.places[0].text, 'Church lot, 20 Main St, Elizabeth, NJ'); assert.match(s.places[0].map, /40\.65,-74\.2/);
  const b = (await post(`${p}/people`, { text: 'Name,Role,Email,Phone\nNia Cole,Gaffer,nia@example.com,555 010 0000\n,Grip,x@example.com,' })).data; assert.deepEqual([b.added, b.skipped.length], [1, 1]); assert.deepEqual([(await post(`${p}/people`, { text: 'Nia Cole, nia@example.com' })).data.same], [1]);
});

test('the slate keeps every take once, whichever device sent it last', async () => {
  await on('slate'); const p = `/api/projects/${S.project}/slate`; const t = { id: 'take-0001-aaaa', shotId: 's', scene: '2A', shot: '1', take: 1, rolls: { A: 'A001' }, sound: 'S01', who: ['June'], mark: '', day: S.sheet, at: '2026-12-28T10:00:00.000Z', changedAt: '2026-12-28T10:00:00.000Z' };
  assert.equal((await w.call('PUT', p, { takes: [t, { id: 'x' }] }, S.joey)).data.takes.length, 1); await w.call('PUT', p, { takes: [{ ...t, mark: 'good', changedAt: '2026-12-28T10:05:00.000Z' }] }, S.joey); const late = (await w.call('PUT', p, { takes: [{ ...t, mark: 'no', changedAt: '2026-12-28T10:01:00.000Z' }] }, S.joey)).data.takes; assert.deepEqual([late.length, late[0].mark], [1, 'good']);
  assert.equal((await get(p, S.avaTok)).status, 404); await on('cs_report'); const r = (await get(`${at()}/report`)).data; assert.deepEqual(r.planned.slate, { takes: 1, shots: 1, good: 1, rolls: { A: ['A001'] }, sound: ['S01'] });
});

test('the rules on their own', async () => {
  assert.deepEqual(partsOf('12B-3'), { scene: '12B', shot: '3' }); const a = { id: 'aaaaaaaa', scene: '2A', shot: '1', take: 1, rolls: { A: 'A001' }, sound: '', at: '1', changedAt: '1', gone: false, day: 'd', who: [], mark: '' };
  assert.equal(nextTake([a], a), 2); assert.equal(nextTake([{ ...a, gone: true }], a), 1); assert.equal(nextRoll('A009'), 'A010'); assert.equal(mergeTakes([a], [{ ...a, take: 5, changedAt: '0' }])[0].take, 1); assert.deepEqual(readCode(codeFor(a)), { id: 'aaaaaaaa', scene: '2A', shot: '1', take: 1, rolls: { A: 'A001' } }); assert.equal(readCode('hello'), null); assert.equal(dayCount([a], 'x').takes, 0);
  assert.deepEqual(whoIn({ description: 'Over June onto the cook' }, { characters: ['JUNE', 'COOK', 'KID'] }, [{ name: 'Ava', character: 'June' }]), ['JUNE (Ava)', 'COOK']); assert.equal(qr('IFC1').length, 21); assert.equal(qr('x'.repeat(400)), null);
  const d = { general: 480, shooting: 540, wrap: 1080, schedule: [{ time: 540, scene: '1', text: 'x' }, { time: 720, meal: true, text: 'Lunch' }], more: { ...MORE, people: { a: { call: 420 } } } }; const s = shiftDay(d, 30); assert.deepEqual([s.general, s.schedule[1].time, s.more.people.a.call], [510, 750, 450]); assert.equal(copyDay(d).schedule.length, 1);
  assert.equal(cleanMore({ er: { ok: {} } }, {}).er, null); assert.ok(milesBetween({ lat: 40.65, lon: -74.2 }, { lat: 40.71, lon: -74.23 }) < 5); assert.deepEqual(whatChanged(null, {}), []);
  const real = globalThis.fetch; globalThis.fetch = async () => { throw new Error('down'); }; try { await assert.rejects(findPlace('Red Hook, Brooklyn')); assert.equal((await findPlace('anything', { lat: 40, lon: -74 })).timezone, 'America/New_York'); assert.equal(await hospitalsNear({ state: '' }), null); } finally { globalThis.fetch = real; }
});

test('call sheets go out as before when the new tables aren\'t there yet', async () => {
  const old = await startWorker('csplus-old'); const T = await seedProduction(old, { modules: ['cast', 'calls'] });
  try {
    for (const t of ['film_infos', 'cs_sent', 'cs_answers', 'cs_contacts', 'cs_later', 'cs_tests', 'slate_takes']) await old.db.prepare(`drop table ${t}`).run(); await old.db.prepare("delete from app_modules where id in ('info_page', 'cs_plus', 'slate')").run();
    const id = (await old.call('POST', `/api/projects/${T.project}/callsheets`, {}, T.joey)).data.id; const sent = await old.call('POST', `/api/callsheets/${id}/publish`, {}, T.joey); assert.equal(sent.status, 200, JSON.stringify(sent.data));
    const l = token(sent.data.links.find((x) => x.name === 'Ava Lin').link); assert.equal((await old.call('GET', `/api/c/${l}`)).status, 200); await old.call('PUT', '/api/admin/modules/cs_confirm', { enabled: true }, T.dana); assert.equal((await old.call('POST', `/api/c/${l}/confirm`)).status, 200); assert.equal((await old.call('GET', `/api/callsheets/${id}/plus`, undefined, T.joey)).data.code, 'module_off'); await (await old.mf.getWorker()).scheduled({ cron: '*/10 * * * *' });
  } finally { await old.dispose(); }
});
