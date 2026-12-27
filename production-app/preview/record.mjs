// Records the preview's sample production: runs the real Worker locally (Miniflare, in-memory database), builds a
// sample production through the API, then saves every read the screens make to preview/sample-data.json.
// Run from the app folder: node preview/record.mjs   (nothing touches Cloudflare or any real database)
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startWorker } from '../test/harness.mjs';
import { fromFountain } from '../web/src/lib/screenplay.js';

const ALL_MODULES = ['cot', 'rates', 'timecards', 'expenses', 'budget_report', 'editor', 'cs_confirm', 'cs_sms', 'cs_report', 'cs_weather', 'cs_templates', 'pages', 'story_dept', 'story_guide', 'biz_setup', 'studio_list'];
const extraSteps = []; // module seeds add themselves here: async (ctx) => {}
const extraReads = []; // and the reads their screens make: (ctx) => ['/api/...']

const w = await startWorker('record', {
  bindings: { SUPER_ADMIN_EMAILS: 'admin@example.test' },
  outbound: async (req) => {
    const u = new URL(req.url);
    if (u.host === 'geocoding-api.open-meteo.com') return Response.json({ results: [{ name: 'New York', latitude: 40.7194, longitude: -73.9935, country: 'United States', admin1: 'New York', timezone: 'America/New_York' }] });
    if (u.host === 'api.open-meteo.com') return Response.json({ timezone: 'America/New_York', daily: { time: ['2027-01-15'], weathercode: [61], weather_code: [61], temperature_2m_max: [44], temperature_2m_min: [37], precipitation_probability_max: [70], sunrise: ['2027-01-15T07:16'], sunset: ['2027-01-15T16:54'] } });
    return undefined;
  },
});
const { call, emailSignIn } = w;
const ok = async (p) => { const r = await p; assert.ok(r.status < 300, JSON.stringify(r.data)); return r.data; };

const joey = await emailSignIn('admin@example.test', 'Sam Rivera');
for (const m of ALL_MODULES) await ok(call('PUT', `/api/admin/modules/${m}`, { enabled: true }, joey));
const studio = (await ok(call('POST', '/api/studios', { name: 'Lantern Street Films' }, joey))).id;
await ok(call('POST', `/api/studios/${studio}/team`, { email: 'ana@example.test', role: 'producer', title: '1st AD' }, joey));
// Story Department: the sample production grew out of a napkin idea; three more ideas and a script wait beside it.
const napkin = async (title, body) => { const id = (await ok(call('POST', `/api/studios/${studio}/story`, {}, joey))).id; await ok(call('PATCH', `/api/story/${id}`, { title, body, baseVersion: 1 }, joey)); return id; };
const ideas = [await napkin('', 'A cook who remembers every order anyone ever placed'), await napkin('', 'What if the lighthouse keeper is the one who is lost?'), await napkin('', 'Two sisters. One voicemail.')];
const bloom = await napkin('Static Bloom', 'A woman knows the order the city lights come on.\n\nOne night they come on wrong.');
const ferry = await napkin('', 'A ferry that only runs at night, and nobody gets off');
const project = (await ok(call('POST', `/api/story/${bloom}/project`, { type: 'Short' }, joey))).id;
await ok(call('PATCH', `/api/projects/${project}`, { status: 'Pre-production', dates: { shootStart: '2027-01-15', shootEnd: '2027-01-17', lock: '2027-03-15' } }, joey));
const other = (await ok(call('POST', `/api/studios/${studio}/projects`, { title: 'Paper Boats', type: 'Feature', phases: [0, 1], modules: {}, settings: { signing: 'in_app' }, dates: {} }, joey))).id;
await ok(call('PUT', `/api/projects/${project}/cot/defaults`, { defaults: { productionCompany: 'Lantern Street Films', producerName: 'Sam Rivera', ipOwner: 'Lantern Street Films',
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
    ? { compensation: ['credit', 'deferred'], deferredAmount: 750, productionCompany: 'Lantern Street Films', producerName: 'Sam Rivera', ipOwner: 'Lantern Street Films', jurisdictionState: 'New York', jurisdictionCounty: 'New York', workCopyTimeframe: '30 days after picture lock' }
    : { compensation: ['credit', 'ownership_equity'], equityPct: 1.5, roles: [role === 'Sound Mixer' ? 'Sound Mixer' : role === 'Gaffer' ? 'Grip/Electric' : 'Cinematographer'], scopeOfWork: `${role} for the shoot and prep days`, laborValue: 1200, kitValue: 400, productionCompany: 'Lantern Street Films', producerName: 'Sam Rivera', ipOwner: 'Lantern Street Films', jurisdictionState: 'New York', jurisdictionCounty: 'New York', terminationDays: 14, arbitrationRules: 'AAA' };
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
  await ok(call('POST', `/api/people/${id}/countersign`, { typedName: 'Sam Rivera', confirm: true }, joey));
}
await person('Rhea Vance', 'actor', 'RHEA', { roleType: 'Lead', callOffset: 30, phone: '+12125550101' }, 'Signed');
await person('Leo Park', 'actor', 'COOK', { roleType: 'Under-five' }, 'Awaiting guardian', { under18: true, guardianName: 'Sun Park', guardianEmail: 'sun@example.test' });
await person('Mara Lin', 'actor', 'JUNE', { roleType: 'Supporting' }, 'Memo sent');
await person('Cal Ortiz', 'crew', 'Cinematographer', { department: 'Camera', phone: '+12125550104' }, 'Signed');
await person('Dev Shah', 'crew', 'Sound Mixer', { department: 'Sound', dealOverride: { scopeOfWork: '' } }, 'Blocked');
await person('June Alder', 'crew', 'Gaffer', { department: 'Grip & Electric' }, 'Invited');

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

const imported = (await ok(call('POST', `/api/studios/${studio}/story`, { kind: 'script', filename: 'The Long Table.fdx', format: 'fdx', pageCount: 11, scenes: [
  { number: '1', heading: 'INT. CHURCH BASEMENT - DAY', intExt: 'INT', location: 'CHURCH BASEMENT', timeOfDay: 'DAY', eighths: 22, summary: 'Folding tables, end to end. Nobody has come.', characters: ['WREN', 'OTIS'], body: 'Folding tables, end to end. Nobody has come.' },
  { number: '2', heading: 'EXT. PARKING LOT - DAY', intExt: 'EXT', location: 'PARKING LOT', timeOfDay: 'DAY', eighths: 14, summary: 'One car, engine running.', characters: ['OTIS'], body: 'One car, engine running.' }] }, joey))).id;

const day1 = (await ok(call('POST', `/api/projects/${project}/callsheets`, { dayNumber: 1, totalDays: 3, date: '2027-01-15' }, joey))).id;
const day2 = (await ok(call('POST', `/api/projects/${project}/callsheets`, { dayNumber: 2, totalDays: 3, date: '2027-01-16' }, joey))).id;
const A = (await ok(call('POST', `/api/projects/${project}/setups`, { sceneNumber: '2', description: 'Booth, facing the door', rig: 'Sticks', estMinutes: 45, dayId: day1 }, joey))).id;
const B = (await ok(call('POST', `/api/projects/${project}/setups`, { sceneNumber: '1', description: 'Rooftop, wide toward the skyline', rig: 'Gimbal', estMinutes: 30, dayId: day1 }, joey))).id;
await ok(call('POST', `/api/setups/${A}/shots`, { groupKind: 'abc', description: 'Rhea and the cook, two cameras', size: 'MS', lens: '35mm', cameras: ['A', 'B'] }, joey));
await ok(call('POST', `/api/setups/${A}/shots`, { groupKind: 'ots', description: 'Over Rhea onto the cook', size: 'OTS', lens: '50mm' }, joey));
await ok(call('POST', `/api/setups/${A}/shots`, { groupKind: 'icu', description: 'Matchbook slides across the table', size: 'ECU', lens: '85mm' }, joey));
await ok(call('POST', `/api/setups/${B}/shots`, { groupKind: 'single', description: 'Rhea at the ledge, city behind', size: 'WS', lens: '24mm', movement: 'Slow push' }, joey));
await ok(call('PATCH', `/api/callsheets/${day1}`, { data: { general: 990, shooting: 1065, wrap: 1560, banner: 'Closed set. Rain towers on stage at 8 PM.', location: 'Moonlight Diner, 14 Bowery, New York',
  parking: 'Lot behind the diner, enter on Elizabeth St', hospital: 'NYU Langone, 550 1st Ave', medic: 'Sam Okafor', weather: '41°F, light rain', sunrise: '7:16 AM', sunset: '4:54 PM',
  schedule: [{ time: 1065, scene: '2', text: 'INT. ALL-NIGHT DINER - NIGHT', setups: 'A', meal: false }, { time: 1260, scene: '', text: 'Meal', setups: '', meal: true }, { time: 1320, scene: '1', text: 'EXT. ROOFTOP - DUSK (night for dusk)', setups: 'B', meal: false }],
  notes: { Camera: 'Rain covers for both bodies.', Sound: 'Rain towers off for dialogue takes.' }, advance: "Day 2: Sc. 3 and 4, bus stop and Rhea's apartment. General call 3:00 PM.",
  walkie: '', layout: ['header', 'banner', 'locations', 'schedule', 'cast', 'crew', 'notes', 'advance', 'walkie'], hidden: ['walkie'], precalls: { Camera: 30 } } }, joey));
const pub = await ok(call('POST', `/api/callsheets/${day1}/publish`, {}, joey));
const rheaLink = pub.links.find((l) => l.name === 'Rhea Vance').link.split('/c/')[1];
await call('GET', `/api/c/${rheaLink}`);

// Chain of Title: outside rights and a studio template.
const tpl = (await ok(call('POST', `/api/projects/${project}/cot/templates`, { name: 'Location release (our lawyer, 2026)', category: 'location', link: 'https://drive.example.test/location-release.pdf', lawyerApproved: true }, joey))).id;
await ok(call('POST', `/api/projects/${project}/cot/items`, { category: 'script', title: 'Static Bloom screenplay: writer assignment', party: 'Sam Rivera', status: 'signed', signedOn: '2026-10-02', link: 'https://drive.example.test/writer-assignment.pdf' }, joey));
await ok(call('POST', `/api/projects/${project}/cot/items`, { templateId: tpl, title: 'Moonlight Diner location release', party: 'Moonlight Diner LLC', status: 'requested', terms: 'Jan 15 to 17, interior and exterior' }, joey));
await ok(call('POST', `/api/projects/${project}/cot/items`, { category: 'music', title: 'Song: "Night Bus"', party: 'The Late Shifts (band)', status: 'signed', signedOn: '2026-11-12', expiresOn: '2027-01-20', terms: 'Festival use, worldwide, 2 years', link: 'https://drive.example.test/night-bus-sync.pdf' }, joey));
await ok(call('POST', `/api/projects/${project}/cot/items`, { category: 'insurance', title: 'E&O insurance', party: 'To be chosen', status: 'needed', note: 'Needed before delivery to a distributor' }, joey));

// Money: pay rules, rates, timecards, expenses, petty cash, budget lines.
const dayStr = (n) => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);
const rhea = people['Rhea Vance']; const cal = people['Cal Ortiz'];
await ok(call('PUT', `/api/projects/${project}/pay-rules`, { ot1AfterMin: 480, ot2AfterMin: 720, mealAfterMin: 360, mealPenalty: 25 }, joey));
const lines = {};
for (const [category, name, planned] of [['Cast', 'Cast day rates', 1500], ['Camera', 'DP and camera package', 2400], ['Locations', 'Moonlight Diner fee', 800], ['Catering & Craft', 'Meals and craft services', 600], ['Art & Props', 'Props and set dressing', 300], ['Post-production', 'Edit and color', 2000]]) {
  lines[name] = (await ok(call('POST', `/api/projects/${project}/budget/lines`, { category, name, planned }, joey))).id || null;
}
await ok(call('PUT', `/api/people/${rhea.id}/rate`, { rate: 250, rateUnit: 'day', kit: 0, startDate: dayStr(5), endDate: '2027-01-17' }, joey));
await ok(call('PUT', `/api/people/${cal.id}/rate`, { rate: 450, rateUnit: 'day', kit: 150, kitUnit: 'day', startDate: dayStr(5), endDate: '2027-01-17' }, joey));
const rr = await ok(call('GET', `/api/me/work/${rhea.id}/pay`, undefined, rhea.tok));
await ok(call('POST', `/api/me/work/${rhea.id}/rate/accept`, { version: rr.rate?.version }, rhea.tok));
const cr = await ok(call('GET', `/api/me/work/${cal.id}/pay`, undefined, cal.tok));
await ok(call('POST', `/api/me/work/${cal.id}/rate/accept`, { version: cr.rate?.version }, cal.tok));
const c1 = await ok(call('POST', `/api/me/work/${cal.id}/timecards`, { workDate: dayStr(2), call: '07:00', meal1Out: '13:30', meal1In: '14:00', wrap: '20:30', kitUsed: true, submit: true }, cal.tok));
await ok(call('POST', `/api/me/work/${cal.id}/timecards`, { workDate: dayStr(1), call: '08:00', meal1Out: '13:00', meal1In: '13:30', wrap: '18:00', kitUsed: true, submit: true }, cal.tok));
await ok(call('POST', `/api/me/work/${rhea.id}/timecards`, { workDate: dayStr(1), call: '09:00', meal1Out: '15:30', meal1In: '16:00', wrap: '21:00', submit: true }, rhea.tok));
const cards = await ok(call('GET', `/api/projects/${project}/timecards`, undefined, joey));
const firstCal = (cards.cards || []).find((c) => c.workDate === dayStr(2) || c.work_date === dayStr(2));
if (firstCal) await ok(call('POST', `/api/timecards/${firstCal.id}/approve`, {}, joey));
const me = (await ok(call('GET', '/api/me', undefined, joey))).user;
await ok(call('POST', `/api/projects/${project}/petty-cash`, { kind: 'issue', holder: `user:${me.id}`, amount: 300, date: dayStr(4), note: 'Shoot float' }, joey));
const e1 = await ok(call('POST', `/api/projects/${project}/expenses`, { spentOn: dayStr(3), vendor: 'Prop Town', amount: 86.4, category: 'Art & Props', budgetLineId: lines['Props and set dressing'], paidWith: 'petty_cash', holder: `user:${me.id}`, receiptUrl: 'https://drive.example.test/receipts/prop-town.jpg', description: 'Matchbooks, coffee pot', tags: ['props'] }, joey));
await ok(call('POST', `/api/expenses/${e1.id}/approve`, {}, joey));
await ok(call('POST', `/api/projects/${project}/expenses`, { spentOn: dayStr(2), vendor: 'Joe\'s Pizza', amount: 142, category: 'Catering & Craft', budgetLineId: lines['Meals and craft services'], paidWith: 'company_card', receiptUrl: 'https://drive.example.test/receipts/pizza.jpg', description: 'Lunch for 12' }, joey));
await ok(call('POST', `/api/me/work/${cal.id}/expenses`, { spentOn: dayStr(2), vendor: 'B&H Photo', amount: 39.99, category: 'Camera', paidWith: 'own_money', noReceiptReason: 'Lost it, card statement shows it', description: 'Gaffer tape and batteries' }, cal.tok));

// Call sheet add-ons: a text opt-in, the weather lookup, a template, a production report draft.
await ok(call('PUT', `/api/me/work/${cal.id}/text-consent`, { optIn: true, phone: '+12125550104' }, cal.tok));
await ok(call('POST', `/api/callsheets/${day1}/templates`, { name: 'Night interior, rain' }, joey));
await ok(call('PUT', `/api/callsheets/${day1}/report`, { actuals: { firstShot: 1085, meals: [{ start: 1260, end: 1290 }], cameraWrap: 1545, lastOut: 1590, pagesShot: 27, setupsCompleted: 2,
  scenes: [{ number: '2', status: 'completed' }, { number: '1', status: 'partial', note: 'Lost light; pick up the wide on day 3' }], notes: 'Rain towers ran 40 minutes long.' } }, joey));
await call('POST', `/api/callsheets/${day2}/weather`, {}, joey);

// Script Editor: the script itself, with a comment.
const fountain = `Title: Static Bloom
Credit: Written by
Author: Sam Rivera
Draft date: Draft 3

EXT. ROOFTOP - DUSK

Rhea watches the city lights come on, one block at a time.

RHEA
Every night, the same order.

INT. ALL-NIGHT DINER - NIGHT

Rain on the windows. Rhea slides a matchbook across the table.

RHEA
The bus leaves at six.

COOK
(not looking up)
More coffee?

EXT. BUS STOP - NIGHT

June waits alone under the shelter.

JUNE
Nobody's coming.

INT. RHEA'S APARTMENT - DAWN

Rhea packs a single bag. She leaves the matchbook on the sill.

CUT TO:
`;
const docId = (await ok(call('POST', `/api/projects/${project}/editor`, { title: 'Static Bloom', source: 'breakdown', content: fromFountain(fountain) }, joey))).id;
const doc = await ok(call('GET', `/api/editor/${docId}`, undefined, joey));
const els = (doc.doc?.content || doc.content || doc.doc || {}).elements || [];
const coffee = els.find((e) => /More coffee/.test(e.text));
if (coffee) await call('POST', `/api/editor/${docId}/comments`, { elementId: coffee.id, body: 'Can the cook say this without looking up? Feels stronger.' }, joey);

// What You Got: Sam's own profile and gear, the crew's kits, places, one thing borrowed and one rented. Everyone added
// to the project above was kept on the list by itself.
await ok(call('PUT', '/api/me/profile', { name: 'Sam Rivera', roles: ['Writer', 'Director', 'Producer'], phone: '+12125550100', imdb: '', available: 'Any weekend', baseVersion: 0 }, joey));
for (const g of [{ name: 'Blackmagic Pocket 6K', type: 'Camera' }, { name: 'Directing monitor, 7 inch', type: 'Camera' }]) await ok(call('POST', '/api/me/gear', g, joey));
const listOf = async () => ok(call('GET', `/api/studios/${studio}/list`, undefined, joey));
const got = (b) => ok(call('POST', `/api/studios/${studio}/list`, b, joey));
const calCard = (await listOf()).people.find((p) => p.name === 'Cal Ortiz');
await ok(call('PATCH', `/api/list/${calCard.id}`, { roles: ['Cinematographer', 'Gaffer'], available: 'Weekends, not in March', baseVersion: calCard.version }, joey));
for (const g of [{ name: 'Sony FX6', type: 'Camera' }, { name: 'Prime lenses, 24 35 50 85', type: 'Lenses', count: 4 }, { name: 'Matte box and filters', type: 'Camera' }]) await got({ kind: 'gear', owner: calCard.id, ...g });
const wren = (await got({ kind: 'person', name: 'Wren Hale', email: 'wren@example.test', phone: '+12125550117', roles: ['HMU', 'Wardrobe'], available: 'Evenings', notes: 'Did the bruises on Paper Boats.' })).id;
await got({ kind: 'gear', owner: wren, name: 'Makeup kit and mirror', type: 'Other' });
for (const g of [{ name: 'Tungsten kit, three heads', type: 'Lighting' }, { name: 'Sandbags', type: 'Grip', count: 8 }, { name: 'Cargo van', type: 'Vehicle', source: 'borrow', from: 'Marco' }, { name: 'Rain tower', type: 'Grip', source: 'rent', from: 'Harbor Grip Rentals' }]) await got({ kind: 'gear', ...g });
await got({ kind: 'place', name: 'Moonlight Diner', address: '14 Bowery, New York', parking: 'Lot behind the diner, enter on Elizabeth St', source: 'borrow', from: 'the owner, Dee', contact: 'Dee', phone: '+12125550122', notes: 'Closes at 9 PM. Two 20-amp circuits by the counter.' });
await got({ kind: 'place', name: 'Our rooftop', address: '88 Lantern St, Brooklyn', parking: 'Street only', source: 'own' });
await got({ kind: 'place', name: 'Stage B', address: '301 Dock Rd, Jersey City', source: 'rent', from: 'Dock Road Stages', parking: 'Free lot by the gate' });

const ctx = { w, call, joey, studio, project, other, people, day1, day2, ok };
for (const step of extraSteps) await step(ctx);

const reads = [
  '/api/config', '/api/me', '/api/studios', `/api/studios/${studio}`, '/api/admin',
  ...[project, other].flatMap((p) => [`/api/projects/${p}`, `/api/projects/${p}/people`, `/api/projects/${p}/script`, `/api/projects/${p}/shots`, `/api/projects/${p}/callsheets`, `/api/projects/${p}/activity`, `/api/projects/${p}/cot`, `/api/projects/${p}/business`]),
  ...Object.values(people).map((p) => `/api/people/${p.id}`), `/api/callsheets/${day1}`, `/api/callsheets/${day2}`,
  `/api/projects/${project}/pay-rules`, `/api/projects/${project}/rates`, `/api/projects/${project}/timecards`, `/api/projects/${project}/expenses`, `/api/projects/${project}/petty-cash`, `/api/projects/${project}/budget`,
  `/api/projects/${project}/editor`, `/api/editor/${docId}`, `/api/editor/${docId}/versions`, `/api/editor/${docId}/comments`,
  `/api/callsheets/${day1}/confirmations`, `/api/callsheets/${day1}/texts`, `/api/callsheets/${day1}/report`, `/api/callsheets/${day2}/report`, `/api/projects/${project}/cs-templates`,
  '/api/me/profile', `/api/studios/${studio}/list`,
  `/api/studios/${studio}/story`, `/api/projects/${project}/story`, `/api/projects/${other}/story`, ...[...ideas, bloom, ferry, imported].map((id) => `/api/story/${id}`),
  ...extraReads.flatMap((f) => f(ctx)),
];
const rec = {};
for (const path of reads) { const r = await call('GET', path, undefined, joey); if (r.status === 200) rec[path] = r.data; else console.log('skipped', path, r.status, r.data?.error); }
const rhea2 = null; // (rhea declared above)
rec['/api/me/work'] = (await call('GET', '/api/me/work', undefined, rhea.tok)).data;
for (const path of [`/api/me/work/${rhea.id}`, `/api/me/work/${rhea.id}/pay`, `/api/me/work/${rhea.id}/text-consent`, ...extraReads.flatMap((f) => (f.personReads ? f.personReads(ctx) : []))]) { const r = await call('GET', path, undefined, rhea.tok); if (r.status === 200) rec[path] = r.data; }
rec['/api/c/sample'] = (await call('GET', `/api/c/${rheaLink}`)).data;
const gTok = people['Leo Park'].guardianLink?.split('/guardian/')[1];
if (gTok) rec['/api/guardian/sample'] = (await call('GET', `/api/guardian/${gTok}`)).data;
writeFileSync('preview/sample-data.json', JSON.stringify({ rec, studio, project, other, day1, rhea: rhea.id }));
console.log(`recorded ${Object.keys(rec).length} reads`);
await w.dispose();
