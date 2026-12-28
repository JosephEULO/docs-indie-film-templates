// Chain of Title (module 'cot'): for each project, one place that shows whether the film owns what it needs.
// - Checks every cast and crew agreement: the right lawyer-approved document, every signature (guardian too for a
//   minor), the exact file signed, and the filled-in deal memo fields. Problems come with a suggested fix where one
//   can be filled in from the project's shared details or the person's delivery setting.
// - Fixes: the producer applies a suggestion (only before signing; after signing a change needs the person's OK).
// - Creates: the project's shared details fill every new deal memo; the studio's own lawyer-approved templates start
//   outside rights items (location, music, appearance releases...). It never writes or rewrites agreement wording.
// - Pre-send check: while the module is on, a deal memo with open blockers doesn't go out unless the producer
//   overrides that check with a reason (logged).
// - Packet: everything in one list (print to PDF, or CSV) for distributors, festivals and E&O insurers.
import { json, readJson, HttpError, newId, nowIso, today, cleanText, parseJson } from '../lib.js';
import { needProject, needModule, needStudio, moduleOn, logStatement } from '../access.js';
import { DOCUMENTS, cleanDeal } from './people.js';
import { checkPerson, checkItem, DEFAULT_FIELDS, ITEM_CATEGORIES, ITEM_STATUSES } from '../cotChecks.js';

const ymd = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? '') ? v : null);
const httpsLink = (v) => { const s = String(v ?? '').trim(); if (!s) return ''; if (!/^https:\/\/\S{4,}$/.test(s) || s.length > 1000) throw new HttpError(400, 'bad_link', 'Use a full https:// link to the document.'); return s; };

function cleanDefaults(d) {
  const out = {};
  for (const [k] of DEFAULT_FIELDS) {
    if (k === 'terminationDays') { const n = Number(d?.[k]); if (d?.[k] !== '' && d?.[k] != null && Number.isFinite(n) && n >= 0) out[k] = Math.round(n); continue; }
    const v = cleanText(d?.[k], k === 'locations' ? 300 : 200);
    if (v) out[k] = v;
  }
  return out;
}

export async function loadDefaults(env, projectId) {
  const row = await env.DB.prepare('select defaults from cot_settings where project_id = ?1').bind(projectId).first();
  return parseJson(row?.defaults, {});
}

async function personReport(env, person, project, defaults) {
  const signatures = (await env.DB.prepare('select document, doc_sha256, signer, signer_name, method, signed_at from signatures where person_id = ?1 order by id').bind(person.id).all()).results;
  const overrides = (await env.DB.prepare('select o.check_key, o.reason, o.at, u.name as by_name from cot_overrides o left join users u on u.id = o.by_user where o.person_id = ?1').bind(person.id).all()).results;
  return { ...checkPerson({ person, project, defaults, signatures, documents: DOCUMENTS, overrides }), signatures };
}

/** Used by Cast & Crew before a deal memo goes out. Returns a reason to refuse, or null. */
export async function cotGate(env, person, project) {
  if (!(await moduleOn(env, 'cot', project.id))) return null;
  const r = await personReport(env, person, project, await loadDefaults(env, project.id));
  const open = r.issues.filter((i) => i.level === 'blocker' && !i.overridden);
  if (!open.length) return null;
  return `Chain of Title found ${open.length === 1 ? 'a problem' : `${open.length} problems`} to fix before this memo goes out: ${open.map((i) => i.text).join(' ')}`;
}

/** Everything Chain of Title knows about a film. Distribution reads it too. */
export async function report(env, project) {
  const defaults = await loadDefaults(env, project.id);
  const people = (await env.DB.prepare('select * from people where project_id = ?1 order by kind, created_at').bind(project.id).all()).results;
  const t = today();
  const rows = [];
  for (const p of people) {
    const r = await personReport(env, p, project, defaults);
    rows.push({ id: p.id, name: p.name, kind: p.kind, role: p.role, status: p.status, isMinor: p.is_minor === 1, guardianName: p.guardian_name,
      legalName: parseJson(p.profile, {}).legalName || '', ...r });
  }
  const items = (await env.DB.prepare('select i.*, t.name as template_name from cot_items i left join cot_templates t on t.id = i.template_id where i.project_id = ?1 order by i.category, i.created_at').bind(project.id).all()).results
    .map((i) => ({ ...i, ...checkItem(i, t) }));
  const templates = (await env.DB.prepare('select * from cot_templates where studio_id = ?1 order by category, name').bind(project.studio_id).all()).results
    .map((x) => ({ ...x, lawyer_approved: x.lawyer_approved === 1 }));
  const blockers = rows.reduce((n, r) => n + r.blockers, 0);
  const gaps = rows.filter((r) => r.state === 'gaps').length;
  const notSigned = rows.filter((r) => r.stage !== 'signed').length;
  const openItems = items.filter((i) => i.state !== 'clear').length;
  const fixes = rows.reduce((n, r) => n + r.issues.filter((i) => i.fix && !i.overridden && r.stage === 'not_signed').length, 0);
  const summary = {
    people: rows.length, clear: rows.filter((r) => r.state === 'clear').length, notSigned, gaps, blockers, warnings: rows.reduce((n, r) => n + r.warnings, 0),
    items: items.length, openItems, expired: items.filter((i) => i.expired).length, expiringSoon: items.filter((i) => i.expiringSoon).length, fixes,
  };
  summary.readyForDelivery = rows.length > 0 && notSigned === 0 && gaps === 0 && openItems === 0;
  return { defaults, people: rows, items, templates, summary, categories: ITEM_CATEGORIES, statuses: ITEM_STATUSES, defaultFields: DEFAULT_FIELDS, documents: DOCUMENTS };
}

async function getCot({ env, actor, params }) {
  const { project, role, asAdmin } = await needProject(env, actor, params.id);
  await needModule(env, 'cot', project.id);
  return json({ ...(await report(env, project)), project: { id: project.id, title: project.title, dates: parseJson(project.dates, {}) }, role, asAdmin, generatedAt: nowIso() });
}

async function saveDefaults({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'cot', project.id);
  const b = await readJson(request);
  const defaults = cleanDefaults(b.defaults ?? b);
  await env.DB.batch([
    env.DB.prepare(`insert into cot_settings (project_id, defaults, updated_at) values (?1, ?2, ?3)
      on conflict (project_id) do update set defaults = excluded.defaults, updated_at = excluded.updated_at`).bind(project.id, JSON.stringify(defaults), nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_defaults' : 'cot_defaults_saved', detail: { fields: Object.keys(defaults) } }),
  ]);
  return json({ ok: true, defaults });
}

/** Applies suggested values to unsigned deal memos: one person ({ personId, fields }) or every suggestion ({ all: true }). */
async function applyFixes({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'cot', project.id);
  const b = await readJson(request);
  const defaults = await loadDefaults(env, project.id);
  const people = (await env.DB.prepare('select * from people where project_id = ?1').bind(project.id).all()).results
    .filter((p) => b.all || p.id === b.personId);
  if (!people.length) return json({ error: 'That person isn\'t on this project.' }, 404);
  const stmts = []; const changed = [];
  for (const p of people) {
    const r = await personReport(env, p, project, defaults);
    if (r.stage !== 'not_signed') { if (!b.all) return json({ error: 'They\'ve signed, so the deal memo is part of the agreement now. A change needs their acceptance.' }, 400); continue; }
    const suggested = Object.fromEntries(r.issues.filter((i) => i.fix && !i.overridden).map((i) => [i.fix.field, i.fix.value]));
    const pick = b.all ? suggested : Object.fromEntries(Object.entries(b.fields || {}).filter(([k]) => k in suggested).map(([k]) => [k, suggested[k]]));
    if (!Object.keys(pick).length) continue;
    const deal = cleanDeal(p.kind, { ...parseJson(p.deal, {}), ...pick });
    stmts.push(env.DB.prepare('update people set deal = ?2, updated_at = ?3 where id = ?1').bind(p.id, JSON.stringify(deal), nowIso()));
    changed.push({ person: p.name, fields: Object.keys(pick) });
  }
  if (!changed.length) return json({ error: 'There was nothing to fill in.' }, 400);
  stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_fixed' : 'cot_fixed', detail: { changed } }));
  await env.DB.batch(stmts);
  return json({ ok: true, changed });
}

async function setOverride({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'cot', project.id);
  const b = await readJson(request);
  const person = await env.DB.prepare('select * from people where id = ?1 and project_id = ?2').bind(b.personId, project.id).first();
  if (!person) return json({ error: 'That person isn\'t on this project.' }, 404);
  const key = cleanText(b.key, 80);
  if (b.remove) {
    await env.DB.batch([
      env.DB.prepare('delete from cot_overrides where person_id = ?1 and check_key = ?2').bind(person.id, key),
      logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_override_removed' : 'cot_override_removed', detail: { person: person.name, check: key } }),
    ]);
    return json({ ok: true });
  }
  const r = await personReport(env, person, project, await loadDefaults(env, project.id));
  const issue = r.issues.find((i) => i.key === key);
  if (!issue) return json({ error: 'That check isn\'t open for them.' }, 400);
  if (!issue.overridable) return json({ error: 'This one can\'t be overridden. It has to be fixed.' }, 400);
  const reason = cleanText(b.reason, 300);
  if (reason.length < 4) return json({ error: 'Say why it\'s OK, so the record shows it.' }, 400);
  await env.DB.batch([
    env.DB.prepare(`insert into cot_overrides (person_id, check_key, reason, by_user) values (?1, ?2, ?3, ?4)
      on conflict (person_id, check_key) do update set reason = excluded.reason, by_user = excluded.by_user, at = excluded.at`).bind(person.id, key, reason, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_override' : 'cot_override', detail: { person: person.name, check: key, reason } }),
  ]);
  return json({ ok: true });
}

function cleanItem(b, cur = {}) {
  const has = (k) => k in b;
  const category = has('category') ? (ITEM_CATEGORIES[b.category] ? b.category : 'other') : (cur.category || 'other');
  const title = has('title') ? cleanText(b.title, 160) : cur.title;
  if (!title || title.length < 2) throw new HttpError(400, 'title', 'Name what this covers, like "Diner location release" or "Song: Night Bus".');
  return {
    category, title,
    party: has('party') ? cleanText(b.party, 160) : (cur.party ?? ''),
    status: has('status') ? (ITEM_STATUSES[b.status] ? b.status : 'needed') : (cur.status || 'needed'),
    signed_on: has('signedOn') ? ymd(b.signedOn) : (cur.signed_on ?? null),
    expires_on: has('expiresOn') ? ymd(b.expiresOn) : (cur.expires_on ?? null),
    terms: has('terms') ? cleanText(b.terms, 500) : (cur.terms ?? ''),
    link: has('link') ? httpsLink(b.link) : (cur.link ?? ''),
    note: has('note') ? cleanText(b.note, 500) : (cur.note ?? ''),
  };
}

async function addItem({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'editor');
  await needModule(env, 'cot', project.id);
  const b = await readJson(request);
  let template = null;
  if (b.templateId) {
    template = await env.DB.prepare('select * from cot_templates where id = ?1 and studio_id = ?2').bind(b.templateId, project.studio_id).first();
    if (!template) return json({ error: 'That template isn\'t in this studio.' }, 404);
  }
  const it = cleanItem({ category: template?.category, title: template?.name, ...b });
  const id = newId();
  await env.DB.batch([
    env.DB.prepare(`insert into cot_items (id, project_id, category, title, party, status, signed_on, expires_on, terms, link, note, template_id, created_by)
      values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`).bind(id, project.id, it.category, it.title, it.party, it.status, it.signed_on, it.expires_on,
      it.terms, it.link, it.note, template?.id ?? null, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_item_added' : 'cot_item_added', detail: { title: it.title } }),
  ]);
  return json({ id });
}

async function itemContext(env, actor, id, need) {
  const item = await env.DB.prepare('select * from cot_items where id = ?1').bind(id).first();
  if (!item) throw new HttpError(404, 'not_found', 'That item doesn\'t exist.');
  const ctx = await needProject(env, actor, item.project_id, need);
  await needModule(env, 'cot', item.project_id);
  return { item, ...ctx };
}

async function updateItem({ env, request, actor, params }) {
  const { item, project, asAdmin } = await itemContext(env, actor, params.id, 'editor');
  const it = cleanItem(await readJson(request), item);
  await env.DB.batch([
    env.DB.prepare(`update cot_items set category = ?2, title = ?3, party = ?4, status = ?5, signed_on = ?6, expires_on = ?7, terms = ?8, link = ?9, note = ?10, updated_at = ?11 where id = ?1`)
      .bind(item.id, it.category, it.title, it.party, it.status, it.signed_on, it.expires_on, it.terms, it.link, it.note, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_item_edited' : 'cot_item_edited', detail: { title: it.title, status: it.status } }),
  ]);
  return json({ ok: true });
}

async function removeItem({ env, actor, params }) {
  const { item, project, asAdmin } = await itemContext(env, actor, params.id, 'producer');
  await env.DB.batch([
    env.DB.prepare('delete from cot_items where id = ?1').bind(item.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_item_removed' : 'cot_item_removed', detail: { title: item.title } }),
  ]);
  return json({ ok: true });
}

/** Templates belong to the studio, so every project in it can start items from them. */
async function addTemplate({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'cot', project.id);
  const b = await readJson(request);
  const name = cleanText(b.name, 120);
  if (name.length < 2) return json({ error: 'Give the template a name, like "Location release (our lawyer, 2026)".' }, 400);
  const id = newId();
  await env.DB.batch([
    env.DB.prepare('insert into cot_templates (id, studio_id, name, category, link, lawyer_approved, note, created_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
      .bind(id, project.studio_id, name, ITEM_CATEGORIES[b.category] ? b.category : 'other', httpsLink(b.link), b.lawyerApproved ? 1 : 0, cleanText(b.note, 300), actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_cot_template_added' : 'cot_template_added', detail: { name } }),
  ]);
  return json({ id });
}

async function removeTemplate({ env, actor, params }) {
  const t = await env.DB.prepare('select * from cot_templates where id = ?1').bind(params.id).first();
  if (!t) return json({ ok: true });
  const { asAdmin } = await needStudio(env, actor, t.studio_id, 'producer');
  await env.DB.batch([
    env.DB.prepare('delete from cot_templates where id = ?1').bind(t.id),
    logStatement(env, { actor, studioId: t.studio_id, action: asAdmin ? 'admin_cot_template_removed' : 'cot_template_removed', detail: { name: t.name } }),
  ]);
  return json({ ok: true });
}

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

async function packetCsv({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id);
  await needModule(env, 'cot', project.id);
  const r = await report(env, project);
  const rows = [['Type', 'Name or item', 'Role or party', 'Document', 'Status', 'Signed by', 'Signed on', 'Expires', 'File SHA-256 or link', 'Open issues']];
  for (const p of r.people) {
    rows.push([p.kind === 'actor' ? 'Cast agreement' : 'Crew agreement', p.legalName || p.name, p.role, p.document.title, p.state.replace(/_/g, ' '),
      p.signatures.map((s) => `${s.signer}: ${s.signer_name} (${s.method === 'docusign' ? 'DocuSign' : 'in the app'})`).join('; '),
      p.signatures.map((s) => s.signed_at.slice(0, 10)).sort().pop() || '', '', p.document.sha256,
      p.issues.filter((i) => !i.overridden && i.level !== 'info').map((i) => i.text).join(' ')]);
  }
  for (const i of r.items) {
    rows.push([ITEM_CATEGORIES[i.category] || i.category, i.title, i.party, i.template_name || '', ITEM_STATUSES[i.status] || i.status, '', i.signed_on || '', i.expires_on || '', i.link,
      [i.expired ? 'Expired.' : '', i.expiringSoon ? 'Expires within 60 days.' : '', i.missingDoc ? 'No copy linked.' : '', i.terms].filter(Boolean).join(' ')]);
  }
  const body = rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const name = `${project.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'project'}-chain-of-title-${today()}.csv`;
  return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } });
}

export const cotRoutes = [
  { method: 'GET', path: '/api/projects/:id/cot', handler: getCot },
  { method: 'PUT', path: '/api/projects/:id/cot/defaults', handler: saveDefaults },
  { method: 'POST', path: '/api/projects/:id/cot/fix', handler: applyFixes },
  { method: 'POST', path: '/api/projects/:id/cot/override', handler: setOverride },
  { method: 'POST', path: '/api/projects/:id/cot/items', handler: addItem },
  { method: 'PATCH', path: '/api/cot/items/:id', handler: updateItem },
  { method: 'DELETE', path: '/api/cot/items/:id', handler: removeItem },
  { method: 'POST', path: '/api/projects/:id/cot/templates', handler: addTemplate },
  { method: 'DELETE', path: '/api/cot/templates/:id', handler: removeTemplate },
  { method: 'GET', path: '/api/projects/:id/cot/packet.csv', handler: packetCsv },
];
