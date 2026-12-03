// Records the preview's sample production: runs the real Worker locally (Miniflare, in-memory database), builds a
// sample production through the API, then saves every read the screens make to preview/sample-data.json.
// Run from the app folder: node preview/record.mjs   (nothing touches Cloudflare or any real database)
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startWorker } from '../test/harness.mjs';

const ALL_MODULES = ['cot', 'rates', 'timecards', 'expenses', 'budget_report', 'editor', 'cs_confirm', 'cs_sms', 'cs_report', 'cs_weather', 'cs_templates'];
const extraSteps = []; // module seeds add themselves here: async (ctx) => {}
const extraReads = []; // and the reads their screens make: (ctx) => ['/api/...']

const w = await startWorker('record', {
  bindings: { SUPER_ADMIN_EMAILS: 'admin@example.test' },
  outbound: async (req) => {
    const u = new URL(req.url);
    if (u.host === 'geocoding-api.open-meteo.com') return Response.json({ results: [{ name: 'New York', latitude: 40.7194, longitude: -73.9935, country: 'United States', admin1: 'New York', timezone: 'America/New_York' }] });
    if (u.host === 'api.open-meteo.com') return Response.json({ timezone: 'America/New_York', daily: { time: ['2026-12-05'], weathercode: [61], weather_code: [61], temperature_2m_max: [44], temperature_2m_min: [37], precipitation_probability_max: [70], sunrise: ['2026-12-05T07:05'], sunset: ['2026-12-05T16:29'] } });
    return undefined;
  },
});
const { call, emailSignIn } = w;
const ok = async (p) => { const r = await p; assert.ok(r.status < 300, JSON.stringify(r.data)); return r.data; };

const joey = await emailSignIn('admin@example.test', 'Joseph Eulo');
for (const m of ALL_MODULES) await ok(call('PUT', `/api/admin/modules/${m}`, { enabled: true }, joey));
const studio = (await ok(call('POST', '/api/studios', { name: 'First Frame Films' }, joey))).id;
await ok(call('POST', `/api/studios/${studio}/team`, { email: 'ana@example.test', role: 'producer', title: '1st AD' }, joey));
const project = (await ok(call('POST', `/api/studios/${studio}/projects`, { title: 'Static Bloom', type: 'Short', phases: [1, 2, 3, 4], modules: {},
  settings: { signing: 'in_app' }, dates: { shootStart: '2026-12-05', shootEnd: '2026-12-07', lock: '2027-02-15' } }, joey))).id;
const other = (await ok(call('POST', `/api/studios/${studio}/projects`, { title: 'Tráfico', type: 'Feature', phases: [0, 1], modules: {}, settings: { signing: 'in_app' }, dates: {} }, joey))).id;
await ok(call('PUT', `/api/projects/${project}/cot/defaults`, { defaults: { productionCompany: 'First Frame Films', producerName: 'Joseph Eulo', ipOwner: 'First Frame Films',
  jurisdictionState: 'New York', jurisdictionCounty: 'New York', locations: 'New York, NY', terminationDays: 14, arbitrationRules: 'AAA' } }, joey));

const people = {};
async function person(name, kind, role, extra, upTo, profile = {}) {
  const email = `${name.split(' ')[0].toLowerCase()}@example.test`;
  const a = await ok(call('POST', `/api/projects/${project}/people`, { kind, name, email, role, ...extra }, joey));
  const id = a.id; people[name] = { id };
  if (upTo === 'Invited') return;
  const tok = await emailSignIn(email, name); people[name].tok = tok;
  await ok(call('POST', `/api/invite/${a.inviteLink.split('/invite/')[1]}/accept`, {}, tok));
  await ok(call('POST', `/api/me/work/${id}/profile`, { legalName: name, noImdb: true, phone: extra.phone || '', ...profile }, tok));
  const deal = kind === 'actor'
    ? { compensation: ['credit', 'deferred'], deferredAmount: 750, productionCompany: 'First Frame Films', producerName: 'Joseph Eulo', ipOwner: 'First Frame Films', jurisdictionState: 'New York', jurisdictionCounty: 'New York', workCopyTimeframe: '30 days after picture lock' }
    : { compensation: ['credit', 'ownership_equity'], equityPct: 1.5, roles: [role === 'Sound Mixer' ? 'Sound Mixer' : role === 'Gaffer' ? 'Grip/Electric' : 'Cinematographer'], scopeOfWork: `${role} for the shoot and prep days`, laborValue: 1200, kitValue: 400, productionCompany: 'First Frame Films', producerName: 'Joseph Eulo', ipOwner: 'First Frame Films', jurisdictionState: 'New York', jurisdictionCounty: 'New York', terminationDays: 14, arbitrationRules: 'AAA' };
  if (extra.dealOverride) Object.assign(deal, extra.dealOverride);
  await ok(call('PATCH', `/api/people/${id}`, { deal, callOffset: extra.callOffset || 0 }, joey));
  if (upTo === 'Profile complete') return;
  const memo = await call('POST', `/api/people/${id}/send-memo`, {}, joey);
  if (upTo === 'Blocked') { assert.equal(memo.data.code, 'cot_blocked'); return; }
  assert.equal(memo.status, 200, JSON.stringify(memo.data));
  if (upTo === 'Memo sent') return;
  await ok(call('POST', `/api/me/work/${id}/memo`, { agree: true }, tok));
  const s = await ok(call('POST', `/api/me/work/${id}/sign`, { typedName: name, confirm: true }, tok));
  people[name].guardianLink = s.guardianLink;
  if (upTo === 'Awaiting guardian' || upTo === 'Awaiting countersign') return;
  await ok(call('POST', `/api/people/${id}/countersign`, { typedName: 'Joseph Eulo', confirm: true }, joey));
}
await person('Rhea Vance', 'actor', 'RHEA', { roleType: 'Lead', callOffset: 30, phone: '+12125550101' }, 'Signed');
await person('Leo Park', 'actor', 'COOK', { roleType: 'Under-five' }, 'Awaiting guardian', { under18: true, guardianName: 'Sun Park', guardianEmail: 'sun@example.test' });
await person('Mara Lin', 'actor', 'JUNE', { roleType: 'Supporting' }, 'Memo sent');
await person('Cal Ortiz', 'crew', 'Cinematographer', { department: 'Camera', phone: '+12125550104' }, 'Signed');
await person('Dev Shah', 'crew', 'Sound Mixer', { department: 'Sound', dealOverride: { scopeOfWork: '' } }, 'Blocked');
await person('June Park', 'crew', 'Gaffer', { department: 'Grip & Electric' }, 'Invited');

const scenes = [
  { number: '1', heading: 'EXT. ROOFTOP - DUSK', intExt: 'EXT', location: 'ROOFTOP', timeOfDay: 'DUSK', eighths: 12, summary: 'Rhea watches the city lights come on.', characters: ['RHEA'],
    body: 'EXT. ROOFTOP - DUSK\n\nRhea watches the city lights come on, one block at a time.\n\nRHEA\nEvery night, the same order.' },
  { number: '2', heading: 'INT. ALL-NIGHT DINER - NIGHT', intExt: 'INT', location: 'ALL-NIGHT DINER', timeOfDay: 'NIGHT', eighths: 15, summary: 'Rain on the windows. Rhea slides a matchbook across the table.', characters: ['RHEA', 'COOK'],
    body: 'INT. ALL-NIGHT DINER - NIGHT\n\nRain on the windows. Rhea slides a matchbook across the table.\n\nRHEA\nThe bus leaves at six.\n\nCOOK\nMore coffee?' },
  { number: '3', heading: 'EXT. BUS STOP - NIGHT', intExt: 'EXT', location: 'BUS STOP', timeOfDay: 'NIGHT', eighths: 6, summary: 'June waits alone under the shelter.', characters: ['JUNE'], body: "EXT. BUS STOP - NIGHT\n\nJUNE\nNobody's coming." },
  { number: '4', heading: "INT. RHEA'S APARTMENT - DAWN", intExt: 'INT', location: "RHEA'S APARTMENT", timeOfDay: 'DAWN', eighths: 10, summary: 'Rhea packs a single bag.', characters: ['RHEA', 'JUNE'], body: "INT. RHEA'S APARTMENT - DAWN\n\nRhea packs a single bag." },
];
await ok(call('POST', `/api/projects/${project}/script`, { filename: 'Static Bloom - draft 3.fdx', format: 'fdx', pageCount: 6, scenes }, joey));
const script = await ok(call('GET', `/api/projects/${project}/script`, undefined, joey));
const sc2 = script.scenes.find((s) => s.number === '2').id;
for (const [category, label] of [['props', 'Matchbook'], ['props', 'Coffee pot'], ['sfx', 'Rain on windows'], ['wardrobe', 'Rhea: wet raincoat'], ['extras', '2 diner patrons']]) await ok(call('POST', `/api/scenes/${sc2}/items`, { category, label }, joey));

const day1 = (await ok(call('POST', `/api/projects/${project}/callsheets`, { dayNumber: 1, totalDays: 3, date: '2026-12-05' }, joey))).id;
const day2 = (await ok(call('POST', `/api/projects/${project}/callsheets`, { dayNumber: 2, totalDays: 3, date: '2026-12-06' }, joey))).id;
const A = (await ok(call('POST', `/api/projects/${project}/setups`, { sceneNumber: '2', description: 'Booth, facing the door', rig: 'Sticks', estMinutes: 45, dayId: day1 }, joey))).id;
const B = (await ok(call('POST', `/api/projects/${project}/setups`, { sceneNumber: '1', description: 'Rooftop, wide toward the skyline', rig: 'Gimbal', estMinutes: 30, dayId: day1 }, joey))).id;
await ok(call('POST', `/api/setups/${A}/shots`, { groupKind: 'abc', description: 'Rhea and the cook, two cameras', size: 'MS', lens: '35mm', cameras: ['A', 'B'] }, joey));
await ok(call('POST', `/api/setups/${A}/shots`, { groupKind: 'ots', description: 'Over Rhea onto the cook', size: 'OTS', lens: '50mm' }, joey));
await ok(call('POST', `/api/setups/${A}/shots`, { groupKind: 'icu', description: 'Matchbook slides across the table', size: 'ECU', lens: '85mm' }, joey));
await ok(call('POST', `/api/setups/${B}/shots`, { groupKind: 'single', description: 'Rhea at the ledge, city behind', size: 'WS', lens: '24mm', movement: 'Slow push' }, joey));
await ok(call('PATCH', `/api/callsheets/${day1}`, { data: { general: 990, shooting: 1065, wrap: 1560, banner: 'Closed set. Rain towers on stage at 8 PM.', location: 'Moonlight Diner, 14 Bowery, New York',
  parking: 'Lot behind the diner, enter on Elizabeth St', hospital: 'NYU Langone, 550 1st Ave', medic: 'Sam Okafor', weather: '41°F, light rain', sunrise: '7:05 AM', sunset: '4:29 PM',
  schedule: [{ time: 1065, scene: '2', text: 'INT. ALL-NIGHT DINER - NIGHT', setups: 'A', meal: false }, { time: 1260, scene: '', text: 'Meal', setups: '', meal: true }, { time: 1320, scene: '1', text: 'EXT. ROOFTOP - DUSK (night for dusk)', setups: 'B', meal: false }],
  notes: { Camera: 'Rain covers for both bodies.', Sound: 'Rain towers off for dialogue takes.' }, advance: "Day 2: Sc. 3 and 4, bus stop and Rhea's apartment. General call 3:00 PM.",
  walkie: '', layout: ['header', 'banner', 'locations', 'schedule', 'cast', 'crew', 'notes', 'advance', 'walkie'], hidden: ['walkie'], precalls: { Camera: 30 } } }, joey));
const pub = await ok(call('POST', `/api/callsheets/${day1}/publish`, {}, joey));
const rheaLink = pub.links.find((l) => l.name === 'Rhea Vance').link.split('/c/')[1];
await call('GET', `/api/c/${rheaLink}`);

// Chain of Title: outside rights and a studio template.
const tpl = (await ok(call('POST', `/api/projects/${project}/cot/templates`, { name: 'Location release (our lawyer, 2026)', category: 'location', link: 'https://drive.example.test/location-release.pdf', lawyerApproved: true }, joey))).id;
await ok(call('POST', `/api/projects/${project}/cot/items`, { category: 'script', title: 'Static Bloom screenplay: writer assignment', party: 'Joseph Eulo', status: 'signed', signedOn: '2026-10-02', link: 'https://drive.example.test/writer-assignment.pdf' }, joey));
await ok(call('POST', `/api/projects/${project}/cot/items`, { templateId: tpl, title: 'Moonlight Diner location release', party: 'Moonlight Diner LLC', status: 'requested', terms: 'Dec 5 to 7, interior and exterior' }, joey));
await ok(call('POST', `/api/projects/${project}/cot/items`, { category: 'music', title: 'Song: "Night Bus"', party: 'The Late Shifts (band)', status: 'signed', signedOn: '2026-11-12', expiresOn: '2027-01-20', terms: 'Festival use, worldwide, 2 years', link: 'https://drive.example.test/night-bus-sync.pdf' }, joey));
await ok(call('POST', `/api/projects/${project}/cot/items`, { category: 'insurance', title: 'E&O insurance', party: 'To be chosen', status: 'needed', note: 'Needed before delivery to a distributor' }, joey));

const ctx = { w, call, joey, studio, project, other, people, day1, day2, ok };
for (const step of extraSteps) await step(ctx);

const reads = [
  '/api/config', '/api/me', '/api/studios', `/api/studios/${studio}`, '/api/admin',
  ...[project, other].flatMap((p) => [`/api/projects/${p}`, `/api/projects/${p}/people`, `/api/projects/${p}/script`, `/api/projects/${p}/shots`, `/api/projects/${p}/callsheets`, `/api/projects/${p}/activity`, `/api/projects/${p}/cot`]),
  ...Object.values(people).map((p) => `/api/people/${p.id}`), `/api/callsheets/${day1}`, `/api/callsheets/${day2}`,
  ...extraReads.flatMap((f) => f(ctx)),
];
const rec = {};
for (const path of reads) { const r = await call('GET', path, undefined, joey); if (r.status === 200) rec[path] = r.data; else console.log('skipped', path, r.status, r.data?.error); }
const rhea = people['Rhea Vance'];
rec['/api/me/work'] = (await call('GET', '/api/me/work', undefined, rhea.tok)).data;
for (const path of [`/api/me/work/${rhea.id}`, ...extraReads.flatMap((f) => (f.personReads ? f.personReads(ctx) : []))]) { const r = await call('GET', path, undefined, rhea.tok); if (r.status === 200) rec[path] = r.data; }
rec['/api/c/sample'] = (await call('GET', `/api/c/${rheaLink}`)).data;
const gTok = people['Leo Park'].guardianLink?.split('/guardian/')[1];
if (gTok) rec['/api/guardian/sample'] = (await call('GET', `/api/guardian/${gTok}`)).data;
writeFileSync('preview/sample-data.json', JSON.stringify({ rec, studio, project, day1, rhea: rhea.id }));
console.log(`recorded ${Object.keys(rec).length} reads`);
await w.dispose();
