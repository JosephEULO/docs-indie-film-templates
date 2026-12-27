// Chain of Title: checks, suggested fixes, the pre-send check and overrides, outside rights items, templates, packet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';

let w; let S;
before(async () => { w = await startWorker('cot'); S = await seedProduction(w); });
after(async () => { await w?.dispose(); });

async function invite(kind, name, email, extra = {}) {
  const a = await w.call('POST', `/api/projects/${S.project}/people`, { kind, name, email, role: kind === 'actor' ? 'Rhea' : 'Gaffer', ...extra }, S.joey);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  const tok = await w.emailSignIn(email, name);
  await w.call('POST', `/api/invite/${a.data.inviteLink.split('/invite/')[1]}/accept`, {}, tok);
  assert.equal((await w.call('POST', `/api/me/work/${a.data.id}/profile`, { legalName: name, noImdb: true }, tok)).status, 200);
  return { id: a.data.id, tok };
}
const cot = async (tok = S.joey) => w.call('GET', `/api/projects/${S.project}/cot`, undefined, tok);

test('off until a Super Admin turns it on; memos go out as before while it is off', async () => {
  assert.equal((await cot()).data.code, 'module_off');
  const cal = await invite('actor', 'Cal Ortiz', 'cal@example.com');
  await w.call('PATCH', `/api/people/${cal.id}`, { deal: { compensation: ['credit'] } }, S.joey);
  assert.equal((await w.call('POST', `/api/people/${cal.id}/send-memo`, {}, S.joey)).status, 200, 'no Chain of Title check while off');
  S.cal = cal;
  assert.equal((await w.call('PUT', '/api/admin/modules/cot', { enabled: true }, S.dana)).status, 200);
});

test('signed agreements check out; crew warnings show; a stranger sees nothing', async () => {
  const r = (await cot()).data;
  const ava = r.people.find((p) => p.id === S.ava);
  assert.equal(ava.state, 'clear', JSON.stringify(ava.issues));
  assert.equal(ava.signatures.length, 2);
  const priya = r.people.find((p) => p.id === S.priya);
  assert.equal(priya.state, 'clear');
  assert.ok(priya.issues.some((i) => i.key === 'missing:terminationDays' && i.level === 'warning'));
  assert.equal(r.summary.readyForDelivery, false, 'Cal has not signed yet');
  const kira = await w.community('tok-member-kira-000000000000');
  assert.equal((await cot(kira)).status, 404);
});

test('pre-send check blocks a memo with gaps; shared details and delivery setting fill the fixes', async () => {
  const dee = await invite('actor', 'Dee Park', 'dee@example.com');
  await w.call('PATCH', `/api/people/${dee.id}`, { deal: { compensation: ['credit', 'deferred'] } }, S.joey);
  const blocked = await w.call('POST', `/api/people/${dee.id}/send-memo`, {}, S.joey);
  assert.equal(blocked.status, 400);
  assert.equal(blocked.data.code, 'cot_blocked');
  assert.match(blocked.data.error, /deferred amount/);
  assert.equal((await w.call('PUT', `/api/projects/${S.project}/cot/defaults`, { defaults: { productionCompany: 'First Frame Films', producerName: 'Joseph A. Eulo', ipOwner: 'First Frame Films', jurisdictionState: 'New York', jurisdictionCounty: 'Kings', terminationDays: '14', bogus: 'x' } }, S.joey)).status, 200);
  let p = (await cot()).data.people.find((x) => x.id === dee.id);
  const fix = Object.fromEntries(p.issues.filter((i) => i.fix).map((i) => [i.fix.field, i.fix.value]));
  assert.equal(fix.productionCompany, 'First Frame Films');
  assert.equal(fix.workCopyDays, undefined, 'no suggestion: the agreement counts from the end of photography, the app\'s default clock from picture lock');
  assert.equal((await w.call('POST', `/api/projects/${S.project}/cot/fix`, { all: true }, S.renee || S.joey)).status, 200);
  p = (await cot()).data.people.find((x) => x.id === dee.id);
  assert.deepEqual(p.issues.filter((i) => i.level === 'blocker').map((i) => i.key), ['missing:deferredAmount', 'missing:workCopyDays'], 'only the amount and the work copy days are left; they have no default');
  assert.equal(p.state, 'not_ready');
  await w.call('PATCH', `/api/people/${dee.id}`, { deal: { ...JSON.parse(JSON.stringify({})), compensation: ['credit', 'deferred'], deferredAmount: 250, productionCompany: 'First Frame Films', producerName: 'Joseph A. Eulo', ipOwner: 'First Frame Films', jurisdictionState: 'New York', jurisdictionCounty: 'Kings', workCopyDays: 60 } }, S.joey);
  assert.equal((await cot()).data.people.find((x) => x.id === dee.id).state, 'ready_to_send');
  assert.equal((await w.call('POST', `/api/people/${dee.id}/send-memo`, {}, S.joey)).status, 200);
});

test('new people start with the shared details once Chain of Title is on', async () => {
  const eli = await invite('crew', 'Eli Brooks', 'eli@example.com');
  const p = (await w.call('GET', `/api/people/${eli.id}`, undefined, S.joey)).data.person;
  assert.equal(p.deal.productionCompany, 'First Frame Films');
  assert.equal(p.deal.terminationDays, 14);
  S.eli = eli;
});

test('overrides: allowed with a reason for fixable checks, never for missing compensation', async () => {
  await w.call('PATCH', `/api/people/${S.eli.id}`, { deal: { compensation: ['credit'], roles: ['Grip/Electric'], productionCompany: 'First Frame Films', producerName: 'Joseph A. Eulo', ipOwner: 'First Frame Films', jurisdictionState: 'New York' } }, S.joey);
  assert.equal((await w.call('POST', `/api/people/${S.eli.id}/send-memo`, {}, S.joey)).data.code, 'cot_blocked', 'scope of work is empty');
  assert.equal((await w.call('POST', `/api/projects/${S.project}/cot/override`, { personId: S.eli.id, key: 'missing:scopeOfWork', reason: '' }, S.joey)).status, 400);
  assert.equal((await w.call('POST', `/api/projects/${S.project}/cot/override`, { personId: S.eli.id, key: 'missing:scopeOfWork', reason: 'Scope agreed by email, attached to the memo' }, S.joey)).status, 200);
  assert.equal((await w.call('POST', `/api/people/${S.eli.id}/send-memo`, {}, S.joey)).status, 200);
  await w.call('PATCH', `/api/people/${S.cal.id}`, { deal: { compensation: [] } }, S.joey).catch(() => {});
  const fin = await invite('actor', 'Fin Hale', 'fin@example.com');
  const no = await w.call('POST', `/api/projects/${S.project}/cot/override`, { personId: fin.id, key: 'missing:compensation', reason: 'trust me' }, S.joey);
  assert.equal(no.status, 400);
  const act = (await w.call('GET', `/api/projects/${S.project}/activity`, undefined, S.joey)).data.activity;
  assert.ok(act.some((a) => a.action === 'cot_override'));
});

test('a changed agreement file or a missing signature is a gap that cannot be overridden', async () => {
  await w.db.prepare(`update signatures set doc_sha256 = 'deadbeef' where person_id = ?1 and signer = 'person'`).bind(S.priya).run();
  const p = (await cot()).data.people.find((x) => x.id === S.priya);
  assert.equal(p.state, 'gaps');
  const i = p.issues.find((x) => x.key === 'doc-changed:person');
  assert.equal(i.overridable, false);
  assert.equal((await w.call('POST', `/api/projects/${S.project}/cot/override`, { personId: S.priya, key: 'doc-changed:person', reason: 'fine really' }, S.joey)).status, 400);
});

test('outside rights from studio templates, expiry flags, packet CSV with safe cells', async () => {
  const t = await w.call('POST', `/api/projects/${S.project}/cot/templates`, { name: 'Location release (our lawyer)', category: 'location', link: 'https://drive.example.com/loc-release.pdf', lawyerApproved: true }, S.joey);
  assert.equal(t.status, 200);
  const it = await w.call('POST', `/api/projects/${S.project}/cot/items`, { templateId: t.data.id, title: 'Diner location release', party: 'Lucky Star Diner' }, S.joey);
  assert.equal(it.status, 200, JSON.stringify(it.data));
  assert.equal((await w.call('POST', `/api/projects/${S.project}/cot/items`, { title: 'x', link: 'http://insecure.example.com/a' }, S.joey)).status, 400);
  const song = await w.call('POST', `/api/projects/${S.project}/cot/items`, { category: 'music', title: '=HYPERLINK("http://evil")', party: 'Night Bus (band)', status: 'signed', link: 'https://drive.example.com/song.pdf', expiresOn: '2020-01-01' }, S.joey);
  let r = (await cot()).data;
  const loc = r.items.find((x) => x.id === it.data.id);
  assert.equal(loc.category, 'location');
  assert.equal(loc.template_name, 'Location release (our lawyer)');
  assert.equal(loc.state, 'open');
  assert.equal(r.items.find((x) => x.id === song.data.id).state, 'expired');
  assert.equal(r.summary.expired, 1);
  await w.call('PATCH', `/api/cot/items/${it.data.id}`, { status: 'signed' }, S.joey);
  r = (await cot()).data;
  assert.equal(r.items.find((x) => x.id === it.data.id).state, 'no_copy', 'signed but no copy linked');
  const csv = await w.mf.dispatchFetch(`http://localhost/api/projects/${S.project}/cot/packet.csv`, { headers: { Authorization: `Bearer ${S.joey}` } });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.match(csv.headers.get('content-disposition'), /Static-Bloom-chain-of-title/);
  const text = await csv.text();
  assert.ok(text.includes('Ava Lin'));
  assert.ok(text.includes(`"'=HYPERLINK(""http://evil"")"`), 'formula cells are made safe');
  // Another studio can't use this studio's template.
  const kira = await w.community('tok-member-kira-000000000000');
  const ks = (await w.call('POST', '/api/studios', { name: 'Kira Films' }, kira)).data.id;
  const kp = (await w.call('POST', `/api/studios/${ks}/projects`, { title: 'Other', type: 'Short', phases: [1], modules: {}, settings: {}, dates: {} }, kira)).data.id;
  assert.equal((await w.call('POST', `/api/projects/${kp}/cot/items`, { templateId: t.data.id, title: 'Steal' }, kira)).status, 404);
  assert.equal((await w.call('DELETE', `/api/cot/templates/${t.data.id}`, undefined, kira)).status, 404);
});
