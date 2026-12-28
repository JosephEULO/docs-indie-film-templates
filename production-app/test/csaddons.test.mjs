// The five call sheet add-ons: each on and off, resends, texting consent and the Twilio adapter (faked),
// production reports, weather from Open-Meteo (faked) and studio templates. Nothing here calls a real service.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { normalizePhone, geocodeQueries, sunTimes, sendViaTwilio } from '../worker/src/modules/csaddons.js';

const plusDays = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const calls = { geo: [], forecast: [], twilio: [] };

function fakeOutside(req) {
  const u = new URL(req.url);
  if (u.host === 'geocoding-api.open-meteo.com') {
    const name = u.searchParams.get('name');
    calls.geo.push(name);
    if (name === 'Red Hook') return Response.json({ results: [{ name: 'Red Hook', latitude: 40.6759, longitude: -74.0093, country: 'United States', admin1: 'New York', timezone: 'America/New_York' }] });
    return Response.json({ generationtime_ms: 0.2 }); // Open-Meteo leaves out "results" when nothing matches
  }
  if (u.host === 'api.open-meteo.com') {
    calls.forecast.push(Object.fromEntries(u.searchParams));
    const d = u.searchParams.get('start_date');
    return Response.json({ daily: { time: [d], weathercode: [2], temperature_2m_max: [48.4], temperature_2m_min: [35.6], precipitation_probability_max: [20], sunrise: [`${d}T07:05`], sunset: [`${d}T16:31`] } });
  }
  return undefined;
}

let w, S;
const on = (m, v = true) => w.call('PUT', `/api/admin/modules/${m}`, { enabled: v }, S.dana);

before(async () => {
  w = await startWorker('csaddons', { outbound: fakeOutside });
  S = await seedProduction(w);
  S.sheet = (await w.call('POST', `/api/projects/${S.project}/callsheets`, { dayNumber: 1, totalDays: 3, date: plusDays(3) }, S.joey)).data.id;
});
after(async () => { await w?.dispose(); });

test('all five add-ons start off: the server refuses and the sheet says so', async () => {
  const sheet = (await w.call('GET', `/api/callsheets/${S.sheet}`, undefined, S.joey)).data;
  for (const k of ['confirmOn', 'smsOn', 'reportOn', 'weatherOn', 'templatesOn']) assert.equal(sheet[k], false, k);
  const tries = [
    ['GET', `/api/callsheets/${S.sheet}/confirmations`], ['POST', `/api/callsheets/${S.sheet}/resend`, { who: 'unopened' }],
    ['GET', `/api/callsheets/${S.sheet}/texts`], ['POST', `/api/callsheets/${S.sheet}/texts`, {}],
    ['GET', `/api/callsheets/${S.sheet}/report`], ['PUT', `/api/callsheets/${S.sheet}/report`, { actuals: {} }], ['POST', `/api/callsheets/${S.sheet}/report/lock`, {}],
    ['POST', `/api/callsheets/${S.sheet}/weather`, {}],
    ['GET', `/api/projects/${S.project}/cs-templates`], ['POST', `/api/callsheets/${S.sheet}/templates`, { name: 'Nights' }],
  ];
  for (const [m, p, b] of tries) {
    const r = await w.call(m, p, b, S.joey);
    assert.equal(r.status, 403, `${m} ${p}`);
    assert.equal(r.data.code, 'module_off', `${m} ${p}`);
  }
  const consent = await w.call('GET', `/api/me/work/${S.priya}/text-consent`, undefined, S.priyaTok);
  assert.equal(consent.data.code, 'module_off');
  // Publishing still works and queues no texts while texting is off.
  const pub = await w.call('POST', `/api/callsheets/${S.sheet}/publish`, {}, S.joey);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.texts, undefined);
  assert.equal(calls.geo.length + calls.forecast.length, 0, 'no outside calls while weather is off');
});

test('confirmations: who opened and confirmed, resend to the unopened and unconfirmed, send log, revised version starts over', async () => {
  assert.equal((await on('cs_confirm')).status, 200);
  const pub = await w.call('POST', `/api/callsheets/${S.sheet}/publish`, {}, S.joey);
  assert.equal(pub.data.version, 2);
  const link = (name) => pub.data.links.find((l) => l.name === name).link.split('/c/')[1];
  let c = (await w.call('GET', `/api/callsheets/${S.sheet}/confirmations`, undefined, S.joey)).data;
  assert.deepEqual(c.counts, { total: 3, opened: 0, confirmed: 0 }, 'Ava, Priya and Joey from the team');

  assert.equal((await w.call('GET', `/api/c/${link('Ava Lin')}`)).status, 200);
  c = (await w.call('GET', `/api/callsheets/${S.sheet}/confirmations`, undefined, S.joey)).data;
  assert.equal(c.counts.opened, 1);
  assert.ok(c.recipients.find((r) => r.name === 'Ava Lin').firstViewedAt);

  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/resend`, { who: 'everyone' }, S.joey)).status, 400);
  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/resend`, { who: 'unopened' }, S.priyaTok)).status, 404, 'cast and crew cannot resend');
  const r1 = await w.call('POST', `/api/callsheets/${S.sheet}/resend`, { who: 'unopened' }, S.joey);
  assert.equal(r1.status, 200, JSON.stringify(r1.data));
  assert.equal(r1.data.emailed, false);
  assert.deepEqual(r1.data.links.map((l) => l.name).sort(), ['Joseph A. Eulo', 'Priya Raman']);
  const priyaNew = r1.data.links.find((l) => l.name === 'Priya Raman').link.split('/c/')[1];
  assert.notEqual(priyaNew, link('Priya Raman'), 'a resend is a new link');
  const viaNew = await w.call('GET', `/api/c/${priyaNew}`);
  assert.equal(viaNew.status, 200);
  assert.equal(viaNew.data.you.name, 'Priya Raman');
  assert.equal((await w.call('GET', `/api/c/${link('Priya Raman')}`)).status, 200, 'the first link keeps working');

  assert.equal((await w.call('POST', `/api/c/${link('Ava Lin')}/confirm`)).status, 200);
  const r2 = await w.call('POST', `/api/callsheets/${S.sheet}/resend`, { who: 'unconfirmed' }, S.joey);
  assert.deepEqual(r2.data.links.map((l) => l.name).sort(), ['Joseph A. Eulo', 'Priya Raman']);
  assert.equal((await w.call('POST', `/api/c/${priyaNew}/confirm`)).status, 200, 'confirming from a resent link counts');

  c = (await w.call('GET', `/api/callsheets/${S.sheet}/confirmations`, undefined, S.joey)).data;
  assert.deepEqual(c.counts, { total: 3, opened: 2, confirmed: 2 });
  const priya = c.recipients.find((r) => r.name === 'Priya Raman');
  assert.deepEqual(priya.sends.filter((s) => s.version === 2).map((s) => s.kind), ['publish', 'resend_unopened', 'resend_unconfirmed']);
  assert.ok(priya.sends.every((s) => s.channel === 'link'), 'email is off, so links were handed over to copy');
  const act = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity;
  assert.ok(act.some((a) => a.action === 'call_sheet_resent'));

  // A revised version: a link somebody already has opens the new one, and opens and confirmations start over.
  const v3 = await w.call('POST', `/api/callsheets/${S.sheet}/publish`, {}, S.joey);
  assert.equal(v3.data.version, 3);
  c = (await w.call('GET', `/api/callsheets/${S.sheet}/confirmations`, undefined, S.joey)).data;
  assert.deepEqual(c.counts, { total: 3, opened: 0, confirmed: 0 });
  for (const t of [priyaNew, link('Ava Lin')]) { const old = await w.call('GET', `/api/c/${t}`); assert.equal(old.status, 200); assert.equal(old.data.sheet.version, 3); }
  S.v3Links = v3.data.links;
  assert.equal((await on('cs_confirm', false)).status, 200);
  assert.equal((await w.call('GET', `/api/callsheets/${S.sheet}/confirmations`, undefined, S.joey)).data.code, 'module_off');
});

test('texts: only people who said yes on their own page get one; ready but not sent without a provider', async () => {
  assert.equal((await on('cs_sms')).status, 200);
  let mine = await w.call('GET', `/api/me/work/${S.priya}/text-consent`, undefined, S.priyaTok);
  assert.equal(mine.status, 200);
  assert.deepEqual([mine.data.optedIn, mine.data.phone], [false, '+15555550123']);
  assert.equal((await w.call('GET', `/api/me/work/${S.priya}/text-consent`, undefined, S.avaTok)).status, 404, 'only the person themselves');
  assert.equal((await w.call('PUT', `/api/me/work/${S.priya}/text-consent`, { optIn: true }, S.joey)).status, 404, 'not even the producer');

  // No one has said yes: publishing queues nothing.
  let pub = await w.call('POST', `/api/callsheets/${S.sheet}/publish`, {}, S.joey);
  assert.deepEqual(pub.data.texts, { queued: 0, sent: 0, providerReady: false });

  assert.equal((await w.call('PUT', `/api/me/work/${S.priya}/text-consent`, { optIn: true, phone: '123' }, S.priyaTok)).status, 400);
  const yes = await w.call('PUT', `/api/me/work/${S.priya}/text-consent`, { optIn: true, phone: '(555) 555-0123' }, S.priyaTok);
  assert.equal(yes.status, 200);
  assert.equal(yes.data.phone, '+15555550123');
  assert.ok(yes.data.consentedAt);

  const t = await w.call('POST', `/api/callsheets/${S.sheet}/texts`, {}, S.joey);
  assert.equal(t.status, 200, JSON.stringify(t.data));
  assert.deepEqual([t.data.queued, t.data.sent, t.data.providerReady], [1, 0, false]);
  assert.deepEqual(t.data.optedIn, ['Priya Raman']);
  assert.ok(t.data.notOptedIn.includes('Ava Lin'));
  const text = t.data.texts[0];
  assert.equal(text.name, 'Priya Raman');
  assert.equal(text.status, 'queued');
  assert.match(text.body, /Static Bloom, day 1 .*your call is \d+:\d\d (AM|PM)\. Call sheet: https:\/\/app\.test\/#\/c\/\S+ Reply STOP to opt out\./);
  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/texts`, {}, S.joey)).data.queued, 0, 'one text per person per version');
  assert.equal((await w.call('GET', `/api/callsheets/${S.sheet}/texts`, undefined, S.priyaTok)).status, 404);
  const viaText = await w.call('GET', `/api/c/${text.body.match(/#\/c\/(\S+)/)[1]}`);
  assert.equal(viaText.status, 200, 'the link in the text opens their sheet');
  assert.equal(viaText.data.you.name, 'Priya Raman');

  // Turning texts off skips what was waiting.
  const no = await w.call('PUT', `/api/me/work/${S.priya}/text-consent`, { optIn: false }, S.priyaTok);
  assert.equal(no.status, 200);
  const after = (await w.call('GET', `/api/callsheets/${S.sheet}/texts`, undefined, S.joey)).data;
  assert.equal(after.texts[0].status, 'skipped');
  assert.deepEqual(after.optedIn, []);
  mine = (await w.call('GET', `/api/me/work/${S.priya}/text-consent`, undefined, S.priyaTok)).data;
  assert.equal(mine.optedIn, false);
  assert.ok(mine.withdrawnAt);
  const act = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity;
  assert.ok(act.some((a) => a.action === 'sms_consent_given') && act.some((a) => a.action === 'sms_consent_withdrawn'));
  assert.ok(!JSON.stringify(act).includes('5555550123'), 'phone numbers stay out of the activity log');
  await on('cs_sms', false);
});

test('texts go out through Twilio when the switch is on and its secrets are set (provider faked)', async () => {
  const sent = [];
  const tw = await startWorker('csaddons-twilio', {
    bindings: { TWILIO_ACCOUNT_SID: 'ACtest0000000000000000000000000000', TWILIO_AUTH_TOKEN: 'test-auth-token', TWILIO_FROM: '+15550009999' },
    outbound: async (req) => {
      const u = new URL(req.url);
      if (u.host !== 'api.twilio.com') return undefined;
      const form = new URLSearchParams(await req.text());
      sent.push({ path: u.pathname, auth: req.headers.get('Authorization'), form });
      if (form.get('To') === '+15550000000') return Response.json({ message: 'The number is unverified' }, { status: 400 });
      return Response.json({ sid: `SM${sent.length}` }, { status: 201 });
    },
  });
  try {
    const T = await seedProduction(tw, { modules: ['cs_sms'] });
    const sheet = (await tw.call('POST', `/api/projects/${T.project}/callsheets`, { date: plusDays(2) }, T.joey)).data.id;
    assert.equal((await tw.call('PUT', `/api/me/work/${T.priya}/text-consent`, { optIn: true }, T.priyaTok)).status, 200);
    assert.equal((await tw.call('PUT', `/api/me/work/${T.ava}/text-consent`, { optIn: true, phone: '+1 555 000 0000' }, T.avaTok)).status, 200);
    const pub = await tw.call('POST', `/api/callsheets/${sheet}/publish`, {}, T.joey);
    assert.deepEqual(pub.data.texts, { queued: 2, sent: 1, providerReady: true });
    const ok = sent.find((s) => s.form.get('To') === '+15555550123');
    assert.equal(ok.path, '/2010-04-01/Accounts/ACtest0000000000000000000000000000/Messages.json');
    assert.equal(ok.auth, `Basic ${Buffer.from('ACtest0000000000000000000000000000:test-auth-token').toString('base64')}`);
    assert.equal(ok.form.get('From'), '+15550009999');
    assert.match(ok.form.get('Body'), /Reply STOP to opt out\.$/);
    let list = (await tw.call('GET', `/api/callsheets/${sheet}/texts`, undefined, T.joey)).data;
    assert.equal(list.texts.find((x) => x.name === 'Priya Raman').status, 'sent');
    const failed = list.texts.find((x) => x.name === 'Ava Lin');
    assert.equal(failed.status, 'failed');
    assert.match(failed.error, /400: The number is unverified/);
    // Fixing the number and trying again.
    await tw.call('PUT', `/api/me/work/${T.ava}/text-consent`, { optIn: true, phone: '+1 555 000 0001' }, T.avaTok);
    const again = await tw.call('POST', `/api/callsheets/${sheet}/texts`, { retryFailed: true }, T.joey);
    assert.equal(again.data.sent, 1);
    assert.equal(sent.at(-1).form.get('To'), '+15550000001');
    list = again.data;
    assert.ok(list.texts.every((x) => x.status === 'sent'));
  } finally { await tw.dispose(); }
});

test('the Twilio adapter, phone numbers, geocoding fallbacks and worked-out sun times', async () => {
  const realFetch = globalThis.fetch;
  let seen;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return Response.json({ sid: 'SM1' }, { status: 201 }); };
  try {
    const id = await sendViaTwilio({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: `MG${'a'.repeat(32)}` }, { to: '+15555550123', body: 'Hi' });
    assert.equal(id, 'SM1');
    const form = new URLSearchParams(seen.init.body);
    assert.equal(form.get('MessagingServiceSid'), `MG${'a'.repeat(32)}`, 'a Messaging Service id goes in its own field');
    assert.equal(form.get('From'), null);
    globalThis.fetch = async () => Response.json({ message: 'Authenticate' }, { status: 401 });
    await assert.rejects(sendViaTwilio({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'bad', TWILIO_FROM: '+1555' }, { to: '+1', body: 'x' }), /401: Authenticate/);
  } finally { globalThis.fetch = realFetch; }
  assert.equal(normalizePhone('555.555.0123'), '+15555550123');
  assert.equal(normalizePhone('1 555 555 0123'), '+15555550123');
  assert.equal(normalizePhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(normalizePhone('call me'), null);
  assert.deepEqual(geocodeQueries('100 Van Brunt St, Red Hook, Brooklyn, NY 11231'), ['100 Van Brunt St, Red Hook, Brooklyn, NY 11231', 'Red Hook', 'Brooklyn']);
  const nyc = sunTimes('2026-06-21', 40.7128, -74.006, 'America/New_York');
  const mins = (s) => { const [, h, m, ap] = /(\d+):(\d\d) (AM|PM)/.exec(s); return (Number(h) % 12 + (ap === 'PM' ? 12 : 0)) * 60 + Number(m); };
  assert.ok(Math.abs(mins(nyc.sunrise) - (5 * 60 + 25)) <= 4, nyc.sunrise);
  assert.ok(Math.abs(mins(nyc.sunset) - (20 * 60 + 31)) <= 4, nyc.sunset);
});

test('production report: prefilled from the call sheet and shot list, saved as a draft, locked, unlocked with a reason', async () => {
  assert.equal((await w.call('GET', `/api/callsheets/${S.sheet}/report`, undefined, S.joey)).data.code, 'module_off');
  const setup = (await w.call('POST', `/api/projects/${S.project}/setups`, { sceneNumber: '4', description: 'Rooftop wide', dayId: S.sheet }, S.joey)).data;
  const s1 = (await w.call('POST', `/api/setups/${setup.id}/shots`, { groupKind: 'abc', description: 'Wide' }, S.joey)).data;
  await w.call('POST', `/api/setups/${setup.id}/shots`, { groupKind: 'single', description: 'Insert' }, S.joey);
  await w.call('PATCH', `/api/shots/${s1.id}`, { done: true }, S.joey);
  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { data: { general: 420, shooting: 480, wrap: 1140, schedule: [{ time: 480, scene: '7', text: 'INT. DINER - NIGHT' }, { time: 720, text: 'Lunch', meal: true }] } }, S.joey);
  assert.equal((await on('cs_report')).status, 200);

  const r = (await w.call('GET', `/api/callsheets/${S.sheet}/report`, undefined, S.joey)).data;
  assert.equal(r.report.exists, false);
  assert.equal(r.report.status, 'draft');
  assert.deepEqual([r.planned.general, r.planned.shooting, r.planned.wrap, r.planned.dayNumber], [420, 480, 1140, 1]);
  assert.deepEqual(r.planned.scenes.map((s) => s.number), ['7', '4']);
  assert.deepEqual(r.planned.setups.map((s) => [s.letter, s.shots, s.done]), [['A', 2, 1]]);
  assert.deepEqual([r.planned.shotsPlanned, r.planned.shotsDone], [2, 1]);
  assert.deepEqual(r.planned.cast.map((c) => c.name), ['Ava Lin']);
  assert.deepEqual(r.planned.crew.map((c) => c.name), ['Priya Raman']);
  assert.deepEqual(r.report.actuals.people.map((p) => [p.name, p.status]), [['Ava Lin', 'present'], ['Priya Raman', 'present']]);

  const actuals = { ...r.report.actuals, firstShot: 495, meals: [{ start: 720, end: 750 }], cameraWrap: 1150, lastOut: 1200, pagesShot: 13, setupsCompleted: 1,
    scenes: [{ number: '7', status: 'complete' }, { number: '4', status: 'partial', note: 'Lost the light' }],
    people: r.report.actuals.people.map((p) => (p.name === 'Ava Lin' ? { ...p, status: 'late', note: '20 minutes, train delay' } : p)),
    injury: true, incidents: 'Grip cut a finger on a stand.\nFirst aid on set.', notes: 'Good day.' };
  assert.equal((await w.call('PUT', `/api/callsheets/${S.sheet}/report`, { actuals }, S.priyaTok)).status, 404, 'cast and crew cannot edit it');
  const saved = await w.call('PUT', `/api/callsheets/${S.sheet}/report`, { actuals }, S.joey);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.report.actuals.firstShot, 495);
  assert.equal(saved.data.report.actuals.people.find((p) => p.name === 'Ava Lin').status, 'late');
  assert.equal(saved.data.report.actuals.incidents, 'Grip cut a finger on a stand.\nFirst aid on set.');

  const locked = await w.call('POST', `/api/callsheets/${S.sheet}/report/lock`, {}, S.joey);
  assert.equal(locked.data.report.status, 'locked');
  const blocked = await w.call('PUT', `/api/callsheets/${S.sheet}/report`, { actuals: { notes: 'sneaky' } }, S.joey);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.data.code, 'locked');
  // A locked report keeps its snapshot even when the call sheet changes later.
  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { data: { general: 600 } }, S.joey);
  assert.equal((await w.call('GET', `/api/callsheets/${S.sheet}/report`, undefined, S.joey)).data.planned.general, 420);

  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/report/unlock`, { reason: '' }, S.joey)).status, 400);
  const un = await w.call('POST', `/api/callsheets/${S.sheet}/report/unlock`, { reason: 'Meal times were wrong' }, S.joey);
  assert.equal(un.data.report.status, 'draft');
  assert.equal(un.data.report.actuals.notes, 'Good day.');
  assert.deepEqual(un.data.events.map((e) => [e.action, e.reason]), [['locked', ''], ['unlocked', 'Meal times were wrong']]);
  assert.equal(un.data.planned.general, 600, 'a draft follows the call sheet again');
  await w.call('POST', `/api/callsheets/${S.sheet}/report/lock`, {}, S.dana);
  const act = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity;
  assert.ok(act.some((a) => a.action === 'production_report_unlocked' && a.detail.reason === 'Meal times were wrong'));
  assert.ok(act.some((a) => a.action === 'admin_production_report_locked'), 'a Super Admin lock is logged as such');
  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { data: { general: 420 } }, S.joey);
});

test('weather: fills weather, sunrise, sunset and a map link from free services; kind answers when it cannot', async () => {
  assert.equal((await on('cs_weather')).status, 200);
  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/weather`, {}, S.joey)).data.code, 'no_location');
  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { data: { location: '100 Van Brunt St, Red Hook, Brooklyn, NY', hospital: 'NYU Langone Cobble Hill' } }, S.joey);
  const r = await w.call('POST', `/api/callsheets/${S.sheet}/weather`, {}, S.joey);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(calls.geo, ['100 Van Brunt St, Red Hook, Brooklyn, NY', 'Red Hook'], 'falls back from the street address to the neighborhood');
  assert.equal(r.data.forecast, true);
  assert.equal(r.data.weather, 'Partly cloudy, high 48°F, low 36°F, 20% chance of rain');
  assert.deepEqual([r.data.sunrise, r.data.sunset], ['7:05 AM', '4:31 PM']);
  assert.equal(r.data.place, 'Red Hook, New York, United States');
  assert.equal(r.data.mapUrl, 'https://www.openstreetmap.org/?mlat=40.6759&mlon=-74.0093#map=16/40.6759/-74.0093');
  const f = calls.forecast[0];
  assert.equal(f.timezone, 'auto');
  assert.equal(f.start_date, plusDays(3));
  assert.match(f.daily, /weathercode.*temperature_2m_max.*temperature_2m_min.*precipitation_probability_max.*sunrise.*sunset/);
  const sheet = (await w.call('GET', `/api/callsheets/${S.sheet}`, undefined, S.joey)).data;
  assert.equal(sheet.weatherOn, true);
  assert.equal(sheet.data.weather, r.data.weather);
  assert.equal(sheet.data.hospital, 'NYU Langone Cobble Hill');
  assert.equal(sheet.data.geo.forLocation, '100 Van Brunt St, Red Hook, Brooklyn, NY');
  // An autosave from the builder doesn't drop the map link.
  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { data: { ...sheet.data, banner: 'Wet-down tonight' } }, S.joey);
  assert.equal((await w.call('GET', `/api/callsheets/${S.sheet}`, undefined, S.joey)).data.data.geo.mapUrl, r.data.mapUrl);
  const pub = await w.call('POST', `/api/callsheets/${S.sheet}/publish`, {}, S.joey);
  const v = await w.call('GET', `/api/c/${pub.data.links[0].link.split('/c/')[1]}`);
  assert.equal(v.data.weatherOn, true);
  assert.equal(v.data.data.geo.mapUrl, r.data.mapUrl);

  // Too far out for a forecast: sunrise and sunset are worked out here, the weather is left alone.
  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { date: plusDays(40) }, S.joey);
  const before = calls.forecast.length;
  const far = await w.call('POST', `/api/callsheets/${S.sheet}/weather`, {}, S.joey);
  assert.equal(far.status, 200);
  assert.equal(far.data.forecast, false);
  assert.match(far.data.message, /more than 16 days away/);
  assert.match(far.data.sunrise, /^\d{1,2}:\d\d AM$/);
  assert.match(far.data.sunset, /^\d{1,2}:\d\d PM$/);
  assert.equal(far.data.weather, r.data.weather);
  assert.equal(calls.forecast.length, before, 'no forecast asked for');

  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { date: plusDays(3), data: { location: 'Nowhere Placeville' } }, S.joey);
  const nf = await w.call('POST', `/api/callsheets/${S.sheet}/weather`, {}, S.joey);
  assert.equal(nf.status, 422);
  assert.equal(nf.data.code, 'location_not_found');
  assert.match(nf.data.error, /couldn't find "Nowhere Placeville"/);
  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/weather`, {}, S.priyaTok)).status, 404);
  await on('cs_weather', false);
  assert.equal((await w.call('GET', `/api/callsheets/${S.sheet}`, undefined, S.joey)).data.weatherOn, false);
});

test('templates: saved for the studio, used by any project in it, never by another studio; producers rename and delete', async () => {
  assert.equal((await on('cs_templates')).status, 200);
  await w.call('PATCH', `/api/callsheets/${S.sheet}`, { data: {
    general: 1080, shooting: 1140, wrap: 1740, banner: 'Closed set', walkie: 'Ch 1 production', notes: { Camera: 'Two bodies' }, precalls: { Camera: 30 },
    hidden: [], layout: ['header', 'cast', 'banner', 'locations', 'schedule', 'crew', 'notes', 'advance', 'walkie'],
    schedule: [{ time: 1080, text: 'Crew call' }, { time: 1140, scene: '7', text: 'INT. DINER - NIGHT' }, { time: 1440, text: 'Lunch', meal: true }],
  } }, S.joey);
  const saved = await w.call('POST', `/api/callsheets/${S.sheet}/templates`, { name: 'Night exteriors' }, S.joey);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/templates`, { name: 'night exteriors' }, S.joey)).data.code, 'name_taken');
  assert.equal((await w.call('POST', `/api/callsheets/${S.sheet}/templates`, { name: 'Night exteriors', replace: true }, S.joey)).data.id, saved.data.id);

  // Another project in the same studio.
  const p2 = (await w.call('POST', `/api/studios/${S.studio}/projects`, { title: 'Second Feature', type: 'Feature', phases: [2], modules: {} }, S.joey)).data.id;
  const list = (await w.call('GET', `/api/projects/${p2}/cs-templates`, undefined, S.joey)).data.templates;
  assert.deepEqual(list.map((t) => t.name), ['Night exteriors']);
  assert.equal(list[0].scheduleRows, 3);
  const sheet2 = (await w.call('POST', `/api/projects/${p2}/callsheets`, { date: plusDays(9) }, S.joey)).data.id;
  await w.call('PATCH', `/api/callsheets/${sheet2}`, { data: { location: 'Pier 44', general: 600 } }, S.joey);
  const applied = await w.call('POST', `/api/callsheets/${sheet2}/apply-template`, { templateId: saved.data.id }, S.joey);
  assert.equal(applied.status, 200, JSON.stringify(applied.data));
  const d = (await w.call('GET', `/api/callsheets/${sheet2}`, undefined, S.joey)).data;
  assert.equal(d.data.banner, 'Closed set');
  assert.equal(d.data.walkie, 'Ch 1 production');
  assert.deepEqual(d.data.notes, { Camera: 'Two bodies' });
  assert.deepEqual(d.data.precalls, { Camera: 30 });
  assert.equal(d.data.layout[1], 'cast');
  assert.deepEqual([d.data.general, d.data.shooting, d.data.wrap], [1080, 1140, 1740]);
  assert.deepEqual(d.data.schedule.map((r) => [r.time, r.scene, r.text, r.meal]), [[1080, '', 'Crew call', false], [1140, '', '', false], [1440, '', 'Lunch', true]], 'the shape, not the scenes');
  assert.equal(d.data.location, 'Pier 44', 'the location stays');
  assert.equal(d.sheet.date, plusDays(9), 'the date stays');

  const fresh = await w.call('POST', `/api/projects/${p2}/callsheets/from-template`, { templateId: saved.data.id }, S.joey);
  assert.equal(fresh.status, 200);
  assert.equal(fresh.data.dayNumber, 2);
  const fd = (await w.call('GET', `/api/callsheets/${fresh.data.id}`, undefined, S.joey)).data;
  assert.equal(fd.data.banner, 'Closed set');
  assert.equal(fd.data.location, '');

  // A different studio can't see or use it.
  S.kira = await w.community('tok-member-kira-000000000000');
  const ks = (await w.call('POST', '/api/studios', { name: 'Kira Pictures' }, S.kira)).data.id;
  const kp = (await w.call('POST', `/api/studios/${ks}/projects`, { title: 'Kira Short', type: 'Short', phases: [2], modules: {} }, S.kira)).data.id;
  const kSheet = (await w.call('POST', `/api/projects/${kp}/callsheets`, {}, S.kira)).data.id;
  assert.deepEqual((await w.call('GET', `/api/projects/${kp}/cs-templates`, undefined, S.kira)).data.templates, []);
  assert.equal((await w.call('POST', `/api/callsheets/${kSheet}/apply-template`, { templateId: saved.data.id }, S.kira)).status, 404);
  assert.equal((await w.call('POST', `/api/projects/${kp}/callsheets/from-template`, { templateId: saved.data.id }, S.kira)).status, 404);
  assert.equal((await w.call('PATCH', `/api/cs-templates/${saved.data.id}`, { name: 'Mine now' }, S.kira)).status, 404);
  assert.equal((await w.call('DELETE', `/api/cs-templates/${saved.data.id}`, undefined, S.kira)).status, 404);

  assert.equal((await w.call('PATCH', `/api/cs-templates/${saved.data.id}`, { name: 'Nights, exterior' }, S.joey)).status, 200);
  assert.equal((await w.call('GET', `/api/projects/${S.project}/cs-templates`, undefined, S.joey)).data.templates[0].name, 'Nights, exterior');
  assert.equal((await w.call('DELETE', `/api/cs-templates/${saved.data.id}`, undefined, S.joey)).status, 200);
  assert.deepEqual((await w.call('GET', `/api/projects/${S.project}/cs-templates`, undefined, S.joey)).data.templates, []);
  const act = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity;
  assert.ok(act.some((a) => a.action === 'cs_template_saved'));
  await on('cs_templates', false);
  assert.equal((await w.call('GET', `/api/projects/${p2}/cs-templates`, undefined, S.joey)).data.code, 'module_off');
});
