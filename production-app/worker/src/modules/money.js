// Money modules, each behind its own switch (all start off):
//   rates          Deal Memo Rates: rate, kit fee and dates per person, accepted by the person. An attachment shown with
//                  the deal; the lawyer-approved agreement text is never changed.
//   timecards      Hours entry by the person, department head (optional) and producer approval, overtime and meal
//                  penalty flags from per-project rules, and a CSV export for payroll. The app is not the employer of
//                  record and runs no payroll.
//   expenses       Receipts, tags, approvals, reimbursement and petty cash balances.
//   budget_report  Budget vs actual per project, from approved timecards and approved expenses.
// The pay math lives in ../pay.js.
import { json, readJson, HttpError, newId, nowIso, today, cleanText, parseJson } from '../lib.js';
import { requireUser, needProject, needModule, moduleOn, logStatement } from '../access.js';
import { SIGNED_STATUSES } from '../delivery.js';
import {
  BUDGET_CATEGORIES, RATE_UNITS, KIT_UNITS, DEFAULT_RULES, cleanRules, parseMoney, parseClock, computeDay, payForDay, oneTimeCents,
  laborCategory, weekStart, addDays, toCsv, plainMoney, hours, fmtMoney,
} from '../pay.js';

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s) => YMD.test(s || '') && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const isProducerRole = (role) => role === 'admin' || role === 'owner' || role === 'producer';
const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);

async function needAnyModule(env, ids, projectId) {
  for (const id of ids) if (await moduleOn(env, id, projectId)) return;
  throw new HttpError(403, 'module_off', 'This part of the app is switched off.');
}

async function loadPerson(env, personId) {
  const person = await env.DB.prepare('select * from people where id = ?1').bind(personId).first();
  if (!person) throw new HttpError(404, 'not_found', 'That person is not on this project.');
  return person;
}

/** The person page's owner: the signed-in user must be that person. */
async function mine(env, actor, personId) {
  requireUser(actor);
  const person = await env.DB.prepare('select * from people where id = ?1').bind(personId).first();
  if (!person || person.user_id !== actor.id) throw new HttpError(404, 'not_found', 'That isn\'t one of your projects.');
  const project = await env.DB.prepare('select * from projects where id = ?1 and archived_at is null').bind(person.project_id).first();
  if (!project) throw new HttpError(404, 'not_found', 'That project does not exist.');
  return { person, project };
}

const isSigned = (person) => SIGNED_STATUSES.includes(person.status);

// --- Pay rules -----------------------------------------------------------------------------------------

async function loadRules(env, projectId) {
  const r = await env.DB.prepare('select * from pay_rules where project_id = ?1').bind(projectId).first();
  if (!r) return { ...DEFAULT_RULES };
  return { ot1AfterMin: r.ot1_after_min, ot2AfterMin: r.ot2_after_min, mealAfterMin: r.meal_after_min, mealPenaltyCents: r.meal_penalty_cents };
}

async function getRules({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id);
  await needAnyModule(env, ['rates', 'timecards'], project.id);
  return json({ rules: await loadRules(env, project.id), defaults: DEFAULT_RULES });
}

async function setRules({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needAnyModule(env, ['rates', 'timecards'], project.id);
  const b = await readJson(request);
  const input = { ...b };
  if (b.mealPenalty !== undefined) input.mealPenaltyCents = parseMoney(b.mealPenalty) ?? '';
  const { rules, error } = cleanRules(input);
  if (error) return json({ error }, 400);
  await env.DB.batch([
    env.DB.prepare(`insert into pay_rules (project_id, ot1_after_min, ot2_after_min, meal_after_min, meal_penalty_cents, updated_by, updated_at)
      values (?1, ?2, ?3, ?4, ?5, ?6, ?7) on conflict (project_id) do update set ot1_after_min = excluded.ot1_after_min, ot2_after_min = excluded.ot2_after_min,
      meal_after_min = excluded.meal_after_min, meal_penalty_cents = excluded.meal_penalty_cents, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
      .bind(project.id, rules.ot1AfterMin, rules.ot2AfterMin, rules.mealAfterMin, rules.mealPenaltyCents, actor.id, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'pay_rules_changed'), detail: rules }),
  ]);
  return json({ ok: true, rules });
}

// --- Deal memo rates -----------------------------------------------------------------------------------

const rateOut = (r) => (r ? {
  deferred: r.deferred === 1, rateCents: r.rate_cents, rateUnit: r.rate_unit, kitCents: r.kit_cents, kitUnit: r.kit_unit,
  startDate: r.start_date, endDate: r.end_date, note: r.note, budgetLineId: r.budget_line_id, version: r.version,
  accepted: r.accepted_version === r.version, acceptedAt: r.accepted_version === r.version ? r.accepted_at : null, updatedAt: r.updated_at,
} : null);

/** The rate as the pay math wants it. */
const payRate = (r) => (r ? { deferred: r.deferred === 1, rateCents: r.rate_cents, rateUnit: r.rate_unit, kitCents: r.kit_cents, kitUnit: r.kit_unit } : null);

async function ratesFor(env, projectId) {
  const rows = (await env.DB.prepare('select * from deal_rates where project_id = ?1').bind(projectId).all()).results;
  return new Map(rows.map((r) => [r.person_id, r]));
}

async function linesFor(env, projectId) {
  return (await env.DB.prepare('select * from budget_lines where project_id = ?1 order by category, position, created_at').bind(projectId).all()).results;
}

async function listRates({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'rates', project.id);
  const people = (await env.DB.prepare('select id, kind, name, email, role, department, status, user_id from people where project_id = ?1 order by kind, name').bind(project.id).all()).results;
  const rates = await ratesFor(env, project.id);
  const budgetOn = await moduleOn(env, 'budget_report', project.id);
  return json({
    rules: await loadRules(env, project.id),
    people: people.map((p) => ({ id: p.id, kind: p.kind, name: p.name, email: p.email, role: p.role, department: p.department, status: p.status,
      linked: Boolean(p.user_id), signed: isSigned(p), rate: rateOut(rates.get(p.id)) })),
    lines: budgetOn ? (await linesFor(env, project.id)).map(lineOut) : [],
    units: RATE_UNITS, kitUnits: KIT_UNITS,
  });
}

/** Cleans a rate from the producer's form. Returns { rate } or { error }. */
function cleanRate(b) {
  const deferred = Boolean(b.deferred);
  const rateUnit = RATE_UNITS.includes(b.rateUnit) ? b.rateUnit : 'day';
  const kitUnit = KIT_UNITS.includes(b.kitUnit) ? b.kitUnit : 'day';
  const rateCents = deferred ? 0 : parseMoney(b.rate);
  if (!deferred && (rateCents === null || rateCents <= 0)) return { error: 'Add the rate, or choose "No cash rate (deferred)".' };
  if (rateCents > 100000000) return { error: 'That rate looks too high. Check the amount.' };
  const kitCents = b.kit === undefined || b.kit === '' || b.kit === null ? 0 : parseMoney(b.kit);
  if (kitCents === null || kitCents < 0 || kitCents > 10000000) return { error: 'Check the kit fee amount.' };
  const startDate = b.startDate ? String(b.startDate) : null;
  const endDate = b.endDate ? String(b.endDate) : null;
  if ((startDate && !validDate(startDate)) || (endDate && !validDate(endDate))) return { error: 'Use real dates for the start and end.' };
  if (startDate && endDate && endDate < startDate) return { error: 'The end date is before the start date.' };
  return { rate: { deferred: deferred ? 1 : 0, rateCents, rateUnit, kitCents, kitUnit, startDate, endDate, note: cleanText(b.note, 300) } };
}

const SHOWN_FIELDS = [['deferred', 'deferred'], ['rateCents', 'rate_cents'], ['rateUnit', 'rate_unit'], ['kitCents', 'kit_cents'], ['kitUnit', 'kit_unit'],
  ['startDate', 'start_date'], ['endDate', 'end_date'], ['note', 'note']];

async function setRate({ env, request, actor, params }) {
  const person = await loadPerson(env, params.id);
  const { project, asAdmin } = await needProject(env, actor, person.project_id, 'producer');
  await needModule(env, 'rates', project.id);
  const b = await readJson(request);
  const { rate, error } = cleanRate(b);
  if (error) return json({ error }, 400);
  let lineId = b.budgetLineId ? String(b.budgetLineId) : null;
  if (lineId && !(await env.DB.prepare('select 1 from budget_lines where id = ?1 and project_id = ?2').bind(lineId, project.id).first())) lineId = null;
  const old = await env.DB.prepare('select * from deal_rates where person_id = ?1').bind(person.id).first();
  const changed = !old || SHOWN_FIELDS.some(([k, col]) => (old[col] ?? null) !== (rate[k] ?? null));
  const wasAccepted = Boolean(old && old.accepted_version === old.version);
  if (old && changed && wasAccepted && !b.confirmReset) {
    return json({ error: `${person.name} already accepted this rate. Changing it means they have to accept it again.`, code: 'rate_accepted' }, 409);
  }
  const version = old ? (changed ? old.version + 1 : old.version) : 1;
  const stmts = [env.DB.prepare(`insert into deal_rates (person_id, project_id, deferred, rate_cents, rate_unit, kit_cents, kit_unit, start_date, end_date, note, budget_line_id, version,
      accepted_version, accepted_at, updated_by, updated_at) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
      on conflict (person_id) do update set deferred = excluded.deferred, rate_cents = excluded.rate_cents, rate_unit = excluded.rate_unit, kit_cents = excluded.kit_cents,
      kit_unit = excluded.kit_unit, start_date = excluded.start_date, end_date = excluded.end_date, note = excluded.note, budget_line_id = excluded.budget_line_id,
      version = excluded.version, accepted_version = excluded.accepted_version, accepted_at = excluded.accepted_at, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
    .bind(person.id, project.id, rate.deferred, rate.rateCents, rate.rateUnit, rate.kitCents, rate.kitUnit, rate.startDate, rate.endDate, rate.note, lineId, version,
      changed ? null : old?.accepted_version ?? null, changed ? null : old?.accepted_at ?? null, actor.id, nowIso())];
  if (changed) {
    const action = old && wasAccepted ? 'rate_changed_reaccept' : 'rate_set';
    stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, action),
      detail: { person: person.name, rate: rate.deferred ? 'deferred' : `${fmtMoney(rate.rateCents)}/${rate.rateUnit}`, version, acceptanceReset: Boolean(old && wasAccepted) } }));
  }
  await env.DB.batch(stmts);
  const row = await env.DB.prepare('select * from deal_rates where person_id = ?1').bind(person.id).first();
  return json({ ok: true, rate: rateOut(row), acceptanceReset: Boolean(changed && wasAccepted) });
}

async function acceptRate({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  await needModule(env, 'rates', project.id);
  const b = await readJson(request);
  const r = await env.DB.prepare('select * from deal_rates where person_id = ?1').bind(person.id).first();
  if (!r) return json({ error: 'There\'s no rate to accept yet.' }, 400);
  if (Number(b.version) !== r.version) return json({ error: 'The producer changed your rate since you opened this page. Have a look at the new one.', code: 'stale' }, 409);
  if (r.accepted_version === r.version) return json({ ok: true, rate: rateOut(r) });
  await env.DB.batch([
    env.DB.prepare('update deal_rates set accepted_version = version, accepted_at = ?2 where person_id = ?1 and version = ?3').bind(person.id, nowIso(), r.version),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'rate_accepted', detail: { person: person.name, version: r.version } }),
  ]);
  return json({ ok: true, rate: rateOut(await env.DB.prepare('select * from deal_rates where person_id = ?1').bind(person.id).first()) });
}

// --- Timecards -----------------------------------------------------------------------------------------

const cardInput = (c) => ({ call: c.call_min, meal1Out: c.meal1_out, meal1In: c.meal1_in, meal2Out: c.meal2_out, meal2In: c.meal2_in, wrap: c.wrap_min });

/** Hours and (when `withPay`) pay for one card. Approved cards use the snapshot taken at approval. */
function cardOut(c, { rules, rateRow, ratesOn, withPay, names = {} }) {
  const snap = c.status === 'approved' ? parseJson(c.approved_calc, null) : null;
  const calc = snap?.calc ?? computeDay(cardInput(c), rules);
  const pay = snap?.pay ?? payForDay(calc, ratesOn ? payRate(rateRow) : null, rules, c.kit_used === 1);
  const outside = Boolean(rateRow && ((rateRow.start_date && c.work_date < rateRow.start_date) || (rateRow.end_date && c.work_date > rateRow.end_date)));
  const out = {
    id: c.id, personId: c.person_id, personName: c.person_name, kind: c.kind, role: c.role, department: c.department,
    workDate: c.work_date, week: weekStart(c.work_date), call: c.call_min, meal1Out: c.meal1_out, meal1In: c.meal1_in, meal2Out: c.meal2_out, meal2In: c.meal2_in,
    wrap: c.wrap_min, kitUsed: c.kit_used === 1, note: c.note, status: c.status, rejectReason: c.reject_reason,
    submittedAt: c.submitted_at, deptApprovedAt: c.dept_approved_at, deptApprovedBy: names[c.dept_approved_by] ?? null, approvedAt: c.approved_at,
    approvedBy: names[c.approved_by] ?? null, rejectedAt: c.rejected_at,
    hours: calc.error ? null : { spanMin: calc.spanMin, mealMin: calc.mealMin, workedMin: calc.workedMin, regularMin: calc.regularMin, ot15Min: calc.ot15Min,
      ot2Min: calc.ot2Min, mealPenalties: calc.mealPenalties, warnings: calc.warnings },
    problem: calc.error || null, outsideDealDates: outside,
  };
  if (withPay) {
    const r = snap ? snap.rate : ratesOn ? payRate(rateRow) : null;
    out.pay = { ...pay, rateCents: r && !r.deferred ? r.rateCents : null, rateUnit: r ? (r.deferred ? 'deferred' : r.rateUnit) : null };
  }
  return out;
}

async function userNames(env, ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  const rows = (await env.DB.prepare(`select id, name from users where id in (${list.map((_, i) => `?${i + 1}`).join(',')})`).bind(...list).all()).results;
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}

function rangeFrom(url) {
  const week = url.searchParams.get('week');
  if (week && validDate(week)) { const s = weekStart(week); return { from: s, to: addDays(s, 6) }; }
  const from = url.searchParams.get('from'), to = url.searchParams.get('to');
  return { from: validDate(from) ? from : null, to: validDate(to) ? to : null };
}

async function projectCards(env, projectId, { from, to, status } = {}) {
  const where = ['t.project_id = ?1']; const binds = [projectId];
  if (from) { binds.push(from); where.push(`t.work_date >= ?${binds.length}`); }
  if (to) { binds.push(to); where.push(`t.work_date <= ?${binds.length}`); }
  if (status) { binds.push(status); where.push(`t.status = ?${binds.length}`); }
  return (await env.DB.prepare(`select t.*, p.name as person_name, p.email, p.kind, p.role, p.department, p.union_status from timecards t join people p on p.id = t.person_id
    where ${where.join(' and ')} order by t.work_date, p.name`).bind(...binds).all()).results;
}

const STATUSES = ['draft', 'submitted', 'dept_approved', 'approved', 'rejected'];

async function listTimecards({ env, actor, params, url }) {
  const { project, role } = await needProject(env, actor, params.id, 'editor');
  await needModule(env, 'timecards', project.id);
  const withPay = isProducerRole(role);
  const status = STATUSES.includes(url.searchParams.get('status')) ? url.searchParams.get('status') : null;
  const range = rangeFrom(url);
  const all = (await env.DB.prepare('select work_date, status from timecards where project_id = ?1 and status != \'draft\'').bind(project.id).all()).results;
  const weeks = {};
  for (const c of all) {
    const w = weekStart(c.work_date);
    weeks[w] ??= { week: w, total: 0, waiting: 0, approved: 0 };
    weeks[w].total++;
    if (['submitted', 'dept_approved'].includes(c.status)) weeks[w].waiting++;
    if (c.status === 'approved') weeks[w].approved++;
  }
  const rows = (await projectCards(env, project.id, { ...range, status })).filter((c) => c.status !== 'draft');
  const rules = await loadRules(env, project.id);
  const rates = await ratesFor(env, project.id);
  const ratesOn = await moduleOn(env, 'rates', project.id);
  const names = await userNames(env, rows.flatMap((c) => [c.dept_approved_by, c.approved_by]));
  const cards = rows.map((c) => cardOut(c, { rules, rateRow: rates.get(c.person_id), ratesOn, withPay, names }));
  const totals = cards.reduce((t, c) => {
    if (!c.hours) return t;
    t.workedMin += c.hours.workedMin; t.ot15Min += c.hours.ot15Min; t.ot2Min += c.hours.ot2Min; t.mealPenalties += c.hours.mealPenalties;
    if (withPay) t.grossCents += c.pay.grossCents;
    return t;
  }, { workedMin: 0, ot15Min: 0, ot2Min: 0, mealPenalties: 0, grossCents: 0 });
  if (!withPay) delete totals.grossCents;
  return json({ cards, totals, weeks: Object.values(weeks).sort((a, b) => (a.week < b.week ? 1 : -1)), rules, range, canApprove: withPay, ratesOn });
}

async function loadCard(env, actor, cardId, need) {
  const c = await env.DB.prepare('select t.*, p.name as person_name, p.kind, p.role, p.department from timecards t join people p on p.id = t.person_id where t.id = ?1').bind(cardId).first();
  if (!c) throw new HttpError(404, 'not_found', 'That timecard doesn\'t exist.');
  const access = await needProject(env, actor, c.project_id, need);
  await needModule(env, 'timecards', c.project_id);
  return { card: c, ...access };
}

async function approvalSnapshot(env, project, card) {
  const rules = await loadRules(env, project.id);
  const ratesOn = await moduleOn(env, 'rates', project.id);
  const rateRow = ratesOn ? await env.DB.prepare('select * from deal_rates where person_id = ?1').bind(card.person_id).first() : null;
  const calc = computeDay(cardInput(card), rules);
  const rate = payRate(rateRow);
  return { calc, pay: payForDay(calc, rate, rules, card.kit_used === 1), rate, rules, budgetLineId: rateRow?.budget_line_id ?? null };
}

async function deptApprove({ env, actor, params }) {
  const { card, project, asAdmin } = await loadCard(env, actor, params.id, 'editor');
  if (card.status !== 'submitted') return json({ error: 'Only a submitted timecard can get a department approval.' }, 400);
  await env.DB.batch([
    env.DB.prepare(`update timecards set status = 'dept_approved', dept_approved_by = ?2, dept_approved_at = ?3, updated_at = ?3 where id = ?1`).bind(card.id, actor.id, nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'timecard_dept_approved'), detail: { person: card.person_name, date: card.work_date } }),
  ]);
  return json({ ok: true });
}

async function approveStatements(env, actor, project, asAdmin, card) {
  const snap = await approvalSnapshot(env, project, card);
  if (snap.calc.error) return { error: `${card.person_name}'s timecard for ${card.work_date} has a problem: ${snap.calc.error}` };
  const at = nowIso();
  return { stmts: [
    env.DB.prepare(`update timecards set status = 'approved', approved_by = ?2, approved_at = ?3, approved_calc = ?4, updated_at = ?3 where id = ?1`).bind(card.id, actor.id, at, JSON.stringify(snap)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'timecard_approved'), detail: { person: card.person_name, date: card.work_date } }),
  ] };
}

async function approveCard({ env, actor, params }) {
  const { card, project, asAdmin } = await loadCard(env, actor, params.id, 'producer');
  if (!['submitted', 'dept_approved'].includes(card.status)) return json({ error: 'Only a submitted timecard can be approved.' }, 400);
  const r = await approveStatements(env, actor, project, asAdmin, card);
  if (r.error) return json({ error: r.error }, 400);
  await env.DB.batch(r.stmts);
  return json({ ok: true });
}

async function bulkApprove({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'timecards', project.id);
  const b = await readJson(request);
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 500);
  if (!ids.length) return json({ error: 'Pick the timecards to approve.' }, 400);
  let approved = 0; const skipped = []; const stmts = [];
  for (const id of ids) {
    const card = await env.DB.prepare('select t.*, p.name as person_name from timecards t join people p on p.id = t.person_id where t.id = ?1 and t.project_id = ?2').bind(id, project.id).first();
    if (!card || !['submitted', 'dept_approved'].includes(card.status)) { skipped.push(id); continue; }
    const r = await approveStatements(env, actor, project, asAdmin, card);
    if (r.error) { skipped.push(id); continue; }
    stmts.push(...r.stmts); approved++;
  }
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true, approved, skipped: skipped.length });
}

async function rejectCard({ env, request, actor, params }) {
  const { card, project, asAdmin } = await loadCard(env, actor, params.id, 'producer');
  if (!['submitted', 'dept_approved', 'approved'].includes(card.status)) return json({ error: 'That timecard isn\'t waiting on you.' }, 400);
  const b = await readJson(request);
  const reason = cleanText(b.reason, 300);
  if (reason.length < 3) return json({ error: 'Say what needs fixing so they can correct it.' }, 400);
  const at = nowIso();
  await env.DB.batch([
    env.DB.prepare(`update timecards set status = 'rejected', rejected_by = ?2, rejected_at = ?3, reject_reason = ?4, dept_approved_by = null, dept_approved_at = null,
      approved_by = null, approved_at = null, approved_calc = null, updated_at = ?3 where id = ?1`).bind(card.id, actor.id, at, reason),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'timecard_rejected'), detail: { person: card.person_name, date: card.work_date, reason } }),
  ]);
  return json({ ok: true });
}

const hhmm = (m) => (m === null || m === undefined ? '' : `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const slug = (s) => String(s || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project';

export const TIMECARD_CSV_HEADER = ['Name', 'Email', 'Department', 'Role', 'Cast or crew', 'Union', 'Work date', 'Call', 'Meal 1 out', 'Meal 1 in', 'Meal 2 out', 'Meal 2 in',
  'Wrap', 'Wrap next day', 'Hours worked', 'Regular hours', 'OT 1.5x hours', 'OT 2x hours', 'Meal penalties', 'Rate', 'Rate unit', 'Kit used', 'Kit fee', 'Kit unit',
  'Labor pay', 'Overtime pay', 'Kit pay', 'Meal penalty pay', 'Gross', 'Notes', 'Approved on'];

async function exportTimecards({ env, actor, params, url }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'timecards', project.id);
  const range = rangeFrom(url);
  const rows = await projectCards(env, project.id, { ...range, status: 'approved' });
  const out = [TIMECARD_CSV_HEADER];
  for (const c of rows) {
    const snap = parseJson(c.approved_calc, null);
    if (!snap) continue;
    const { calc, pay, rate } = snap;
    out.push([c.person_name, c.email, c.department, c.role, c.kind === 'actor' ? 'Cast' : 'Crew', c.union_status, c.work_date,
      hhmm(c.call_min), hhmm(c.meal1_out), hhmm(c.meal1_in), hhmm(c.meal2_out), hhmm(c.meal2_in), hhmm(c.wrap_min), calc.times.wrap >= 1440 ? 'Yes' : 'No',
      hours(calc.workedMin).toFixed(2), hours(calc.regularMin).toFixed(2), hours(calc.ot15Min).toFixed(2), hours(calc.ot2Min).toFixed(2), calc.mealPenalties,
      rate && !rate.deferred ? plainMoney(rate.rateCents) : '', rate ? (rate.deferred ? 'deferred' : rate.rateUnit) : 'no rate', c.kit_used === 1 ? 'Yes' : 'No',
      rate && rate.kitCents ? plainMoney(rate.kitCents) : '', rate && rate.kitCents ? rate.kitUnit : '',
      plainMoney(pay.laborCents), plainMoney(pay.otCents), plainMoney(pay.kitCents), plainMoney(pay.penaltyCents), plainMoney(pay.grossCents),
      [...pay.notes, c.note].filter(Boolean).join('; '), (c.approved_at || '').slice(0, 10)]);
  }
  await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'timecards_exported'), detail: { rows: out.length - 1, ...range } }).run();
  const name = `timecards-${slug(project.title)}${range.from ? `-${range.from}` : ''}${range.to ? `-to-${range.to}` : ''}.csv`;
  return new Response(toCsv(out), { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } });
}

/** Cleans a timecard from the person's form. Times are "HH:MM" or minutes; blank meals are left out. */
function cleanCard(b) {
  const workDate = String(b.workDate || '');
  if (!validDate(workDate)) return { error: 'Pick the day you worked.' };
  if (workDate > addDays(today(), 1)) return { error: 'You can only enter days you\'ve already worked.' };
  const t = (k) => (b[k] === '' || b[k] === null || b[k] === undefined ? null : parseClock(b[k]));
  const card = { call: t('call'), meal1Out: t('meal1Out'), meal1In: t('meal1In'), meal2Out: t('meal2Out'), meal2In: t('meal2In'), wrap: t('wrap') };
  for (const k of Object.keys(card)) if (card[k] === null && b[k] !== '' && b[k] !== null && b[k] !== undefined) return { error: 'One of the times isn\'t a time. Use the time picker.' };
  const calc = computeDay(card, DEFAULT_RULES);
  if (calc.error) return { error: calc.error };
  return { card: { workDate, ...card, kitUsed: b.kitUsed ? 1 : 0, note: cleanText(b.note, 300) } };
}

async function saveMyCard(env, actor, person, project, b, existing) {
  const { card, error } = cleanCard(b);
  if (error) return json({ error }, 400);
  const submit = Boolean(b.submit);
  const now = nowIso();
  let id = existing?.id;
  if (!existing) {
    const clash = await env.DB.prepare('select id, status from timecards where person_id = ?1 and work_date = ?2').bind(person.id, card.workDate).first();
    if (clash) {
      if (!['draft', 'submitted', 'rejected'].includes(clash.status)) return json({ error: 'You already have an approved timecard for that day. Ask the producer if it needs a change.' }, 400);
      existing = clash; id = clash.id;
    }
  } else if (existing.work_date !== card.workDate) {
    const clash = await env.DB.prepare('select 1 from timecards where person_id = ?1 and work_date = ?2 and id != ?3').bind(person.id, card.workDate, existing.id).first();
    if (clash) return json({ error: 'You already have a timecard for that day.' }, 400);
  }
  if (existing && !['draft', 'submitted', 'rejected'].includes(existing.status)) return json({ error: 'This timecard has been approved, so it\'s locked. Ask the producer if it needs a change.' }, 400);
  const status = submit ? 'submitted' : existing?.status === 'submitted' ? 'submitted' : 'draft';
  const stmts = [];
  if (existing) {
    stmts.push(env.DB.prepare(`update timecards set work_date = ?2, call_min = ?3, meal1_out = ?4, meal1_in = ?5, meal2_out = ?6, meal2_in = ?7, wrap_min = ?8, kit_used = ?9, note = ?10,
      status = ?11, submitted_at = case when ?12 then ?13 else submitted_at end, updated_at = ?13 where id = ?1`)
      .bind(id, card.workDate, card.call, card.meal1Out, card.meal1In, card.meal2Out, card.meal2In, card.wrap, card.kitUsed, card.note, status, submit ? 1 : 0, now));
  } else {
    id = newId();
    stmts.push(env.DB.prepare(`insert into timecards (id, project_id, person_id, work_date, call_min, meal1_out, meal1_in, meal2_out, meal2_in, wrap_min, kit_used, note, status, submitted_at)
      values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`)
      .bind(id, project.id, person.id, card.workDate, card.call, card.meal1Out, card.meal1In, card.meal2Out, card.meal2In, card.wrap, card.kitUsed, card.note, status, submit ? now : null));
  }
  if (submit) stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: existing?.status === 'rejected' ? 'timecard_resubmitted' : 'timecard_submitted', detail: { person: person.name, date: card.workDate } }));
  await env.DB.batch(stmts);
  return json({ ok: true, id, status });
}

async function myCardCreate({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  await needModule(env, 'timecards', project.id);
  if (!isSigned(person)) return json({ error: 'You can enter hours once your agreement is signed.' }, 400);
  return saveMyCard(env, actor, person, project, await readJson(request), null);
}

async function myCard(env, actor, personId, cardId) {
  const { person, project } = await mine(env, actor, personId);
  await needModule(env, 'timecards', project.id);
  const card = await env.DB.prepare('select * from timecards where id = ?1 and person_id = ?2').bind(cardId, person.id).first();
  if (!card) throw new HttpError(404, 'not_found', 'That timecard doesn\'t exist.');
  return { person, project, card };
}

async function myCardUpdate({ env, request, actor, params }) {
  const { person, project, card } = await myCard(env, actor, params.id, params.cardId);
  return saveMyCard(env, actor, person, project, await readJson(request), card);
}

async function myCardDelete({ env, actor, params }) {
  const { card } = await myCard(env, actor, params.id, params.cardId);
  if (!['draft', 'rejected'].includes(card.status)) return json({ error: 'Only a draft or a sent-back timecard can be deleted.' }, 400);
  await env.DB.prepare('delete from timecards where id = ?1').bind(card.id).run();
  return json({ ok: true });
}

// --- Expenses & petty cash -----------------------------------------------------------------------------

const PAID_WITH = ['petty_cash', 'company_card', 'own_money'];

/** Everyone who can hold petty cash: the studio team and the project's signed cast and crew. */
async function holderOptions(env, project) {
  const team = (await env.DB.prepare('select u.id, u.name from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 order by u.name').bind(project.studio_id).all()).results;
  const people = (await env.DB.prepare('select id, name, status from people where project_id = ?1 order by name').bind(project.id).all()).results.filter(isSigned);
  return [...team.map((u) => ({ key: `user:${u.id}`, name: u.name, kind: 'team' })), ...people.map((p) => ({ key: `person:${p.id}`, name: p.name, kind: 'person' }))];
}

async function holderName(env, project, key) {
  const [kind, id] = String(key || '').split(':');
  if (kind === 'user') {
    const u = await env.DB.prepare('select u.name from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 and u.id = ?2').bind(project.studio_id, id).first();
    return u ? u.name : null;
  }
  if (kind === 'person') {
    const p = await env.DB.prepare('select name from people where id = ?1 and project_id = ?2').bind(id, project.id).first();
    return p ? p.name : null;
  }
  return null;
}

function cleanTags(v) {
  const list = Array.isArray(v) ? v : String(v ?? '').split(',');
  return [...new Set(list.map((t) => cleanText(t, 30).toLowerCase()).filter(Boolean))].slice(0, 10);
}

function validHttps(s) {
  try { const u = new URL(s); return u.protocol === 'https:' && Boolean(u.hostname) && !u.username && !u.password; } catch { return false; }
}

/** Cleans an expense. `fixedHolder` forces the petty cash holder (a person can only spend from their own float). */
async function cleanExpense(env, project, b, { fixedHolder = null } = {}) {
  const spentOn = String(b.spentOn || '');
  if (!validDate(spentOn)) return { error: 'Add the date of the expense.' };
  const vendor = cleanText(b.vendor, 120);
  if (vendor.length < 2) return { error: 'Add where the money went (the vendor or store).' };
  const amount = parseMoney(b.amount);
  if (amount === null || amount <= 0) return { error: 'Add the amount.' };
  if (amount > 10000000) return { error: 'That amount looks too high. Check it.' };
  let category = BUDGET_CATEGORIES.includes(b.category) ? b.category : null;
  let lineId = null;
  if (b.budgetLineId) {
    const line = await env.DB.prepare('select id, category from budget_lines where id = ?1 and project_id = ?2').bind(String(b.budgetLineId), project.id).first();
    if (line) { lineId = line.id; category = line.category; }
  }
  if (!category) return { error: 'Pick a budget category.' };
  const paidWith = PAID_WITH.includes(b.paidWith) ? b.paidWith : null;
  if (!paidWith) return { error: 'Say how it was paid.' };
  let holderKey = null;
  if (paidWith === 'petty_cash') {
    holderKey = fixedHolder || String(b.holder || '');
    if (!(await holderName(env, project, holderKey))) return { error: 'Pick whose petty cash paid for it.' };
  }
  const receiptUrl = String(b.receiptUrl || '').trim();
  const noReceiptReason = cleanText(b.noReceiptReason, 200);
  if (receiptUrl) {
    if (receiptUrl.length > 1000 || !validHttps(receiptUrl)) return { error: 'The receipt link should start with https:// (a photo or PDF in your cloud storage).' };
  } else if (noReceiptReason.length < 3) {
    return { error: 'Add a link to the receipt, or say why there isn\'t one.' };
  }
  return { expense: { spentOn, vendor, amount, category, lineId, description: cleanText(b.description, 300), paidWith, holderKey, receiptUrl: receiptUrl ? receiptUrl : '', noReceiptReason: receiptUrl ? '' : noReceiptReason, tags: cleanTags(b.tags) } };
}

function expenseOut(e, { names = {}, actor } = {}) {
  return {
    id: e.id, spentOn: e.spent_on, vendor: e.vendor, amountCents: e.amount_cents, category: e.category, budgetLineId: e.budget_line_id, description: e.description,
    paidWith: e.paid_with, holderKey: e.holder_key, holderName: e.holder_key ? names[e.holder_key] ?? null : null, receiptUrl: e.receipt_url, noReceiptReason: e.no_receipt_reason,
    tags: parseJson(e.tags, []), status: e.status, rejectReason: e.reject_reason, reimbursedAt: e.reimbursed_at, submitterName: e.submitter_name,
    mine: Boolean(actor && e.user_id === actor.id), personId: e.person_id, createdAt: e.created_at, decidedAt: e.decided_at,
  };
}

/** Petty cash per holder: issued - returned - approved petty cash expenses. */
async function pettyBalances(env, projectId, onlyKey = null) {
  const ledger = (await env.DB.prepare('select holder_key, holder_name, kind, sum(amount_cents) as total from petty_cash where project_id = ?1 group by holder_key, kind').bind(projectId).all()).results;
  const spent = (await env.DB.prepare(`select holder_key, status, sum(amount_cents) as total from expenses where project_id = ?1 and paid_with = 'petty_cash' and holder_key is not null group by holder_key, status`).bind(projectId).all()).results;
  const map = {};
  const get = (k) => (map[k] ??= { holderKey: k, holderName: '', issuedCents: 0, returnedCents: 0, spentCents: 0, pendingCents: 0, balanceCents: 0 });
  for (const r of ledger) { const h = get(r.holder_key); h.holderName = r.holder_name; if (r.kind === 'issue') h.issuedCents += r.total; else h.returnedCents += r.total; }
  for (const r of spent) {
    const h = get(r.holder_key);
    if (r.status === 'approved' || r.status === 'reimbursed') h.spentCents += r.total;
    if (r.status === 'submitted') h.pendingCents += r.total;
  }
  const list = Object.values(map).map((h) => ({ ...h, balanceCents: h.issuedCents - h.returnedCents - h.spentCents }));
  return onlyKey ? list.filter((h) => h.holderKey === onlyKey) : list;
}

async function namesForHolders(env, project, rows) {
  const out = {};
  for (const k of new Set(rows.map((r) => r.holder_key).filter(Boolean))) out[k] = await holderName(env, project, k);
  return out;
}

async function listExpenses({ env, actor, params }) {
  const { project, role } = await needProject(env, actor, params.id);
  await needModule(env, 'expenses', project.id);
  const producer = isProducerRole(role);
  const rows = producer
    ? (await env.DB.prepare('select * from expenses where project_id = ?1 order by spent_on desc, created_at desc').bind(project.id).all()).results
    : (await env.DB.prepare('select * from expenses where project_id = ?1 and user_id = ?2 and person_id is null order by spent_on desc, created_at desc').bind(project.id, actor.id).all()).results;
  const names = await namesForHolders(env, project, rows);
  const holders = await holderOptions(env, project);
  const balances = await pettyBalances(env, project.id, producer ? null : `user:${actor.id}`);
  for (const b of balances) b.holderName = (await holderName(env, project, b.holderKey)) || b.holderName;
  const budgetOn = await moduleOn(env, 'budget_report', project.id);
  const sum = (s) => rows.filter((e) => s.includes(e.status)).reduce((t, e) => t + e.amount_cents, 0);
  return json({
    expenses: rows.map((e) => expenseOut(e, { names, actor })), balances, holders: producer ? holders : holders.filter((h) => h.key === `user:${actor.id}`),
    categories: BUDGET_CATEGORIES, lines: budgetOn ? (await linesFor(env, project.id)).map(lineOut) : [], canApprove: producer, me: `user:${actor.id}`,
    totals: { waitingCents: sum(['submitted']), approvedCents: sum(['approved', 'reimbursed']), toReimburseCents: rows.filter((e) => e.status === 'approved' && e.paid_with === 'own_money').reduce((t, e) => t + e.amount_cents, 0) },
  });
}

async function insertExpense(env, actor, project, x, { personId = null, submitterName, asAdmin = false }) {
  const id = newId();
  await env.DB.batch([
    env.DB.prepare(`insert into expenses (id, project_id, user_id, person_id, submitter_name, spent_on, vendor, amount_cents, category, budget_line_id, description, paid_with, holder_key,
      receipt_url, no_receipt_reason, tags) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`)
      .bind(id, project.id, actor.id, personId, submitterName, x.spentOn, x.vendor, x.amount, x.category, x.lineId, x.description, x.paidWith, x.holderKey, x.receiptUrl, x.noReceiptReason, JSON.stringify(x.tags)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'expense_submitted'), detail: { person: submitterName, vendor: x.vendor, amount: fmtMoney(x.amount) } }),
  ]);
  return id;
}

async function updateExpenseRow(env, actor, project, old, x, submitterName) {
  await env.DB.batch([
    env.DB.prepare(`update expenses set spent_on = ?2, vendor = ?3, amount_cents = ?4, category = ?5, budget_line_id = ?6, description = ?7, paid_with = ?8, holder_key = ?9,
      receipt_url = ?10, no_receipt_reason = ?11, tags = ?12, status = 'submitted', reject_reason = '', decided_by = null, decided_at = null, updated_at = ?13 where id = ?1`)
      .bind(old.id, x.spentOn, x.vendor, x.amount, x.category, x.lineId, x.description, x.paidWith, x.holderKey, x.receiptUrl, x.noReceiptReason, JSON.stringify(x.tags), nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: old.status === 'rejected' ? 'expense_resubmitted' : 'expense_edited', detail: { person: submitterName, vendor: x.vendor, amount: fmtMoney(x.amount) } }),
  ]);
}

async function addExpense({ env, request, actor, params }) {
  const { project, asAdmin, role } = await needProject(env, actor, params.id);
  await needModule(env, 'expenses', project.id);
  // Producers can log spending from anyone's float; everyone else spends from their own.
  const { expense, error } = await cleanExpense(env, project, await readJson(request), { fixedHolder: isProducerRole(role) ? null : `user:${actor.id}` });
  if (error) return json({ error }, 400);
  const id = await insertExpense(env, actor, project, expense, { submitterName: actor.name, asAdmin });
  return json({ ok: true, id });
}

async function editExpense({ env, request, actor, params }) {
  const old = await env.DB.prepare('select * from expenses where id = ?1').bind(params.id).first();
  if (!old) throw new HttpError(404, 'not_found', 'That expense doesn\'t exist.');
  const { project, role } = await needProject(env, actor, old.project_id);
  await needModule(env, 'expenses', project.id);
  if (old.user_id !== actor.id || old.person_id) return json({ error: 'Only the person who sent an expense can change it.' }, 403);
  if (!['submitted', 'rejected'].includes(old.status)) return json({ error: 'This expense has been approved, so it\'s locked.' }, 400);
  const { expense, error } = await cleanExpense(env, project, await readJson(request), { fixedHolder: isProducerRole(role) ? null : `user:${actor.id}` });
  if (error) return json({ error }, 400);
  await updateExpenseRow(env, actor, project, old, expense, old.submitter_name);
  return json({ ok: true });
}

async function decideExpense({ env, request, actor, params }, decision) {
  const e = await env.DB.prepare('select * from expenses where id = ?1').bind(params.id).first();
  if (!e) throw new HttpError(404, 'not_found', 'That expense doesn\'t exist.');
  const { project, asAdmin } = await needProject(env, actor, e.project_id, 'producer');
  await needModule(env, 'expenses', project.id);
  const at = nowIso();
  const detail = { person: e.submitter_name, vendor: e.vendor, amount: fmtMoney(e.amount_cents) };
  let stmt;
  if (decision === 'approve') {
    if (e.status !== 'submitted') return json({ error: 'Only a submitted expense can be approved.' }, 400);
    stmt = env.DB.prepare(`update expenses set status = 'approved', decided_by = ?2, decided_at = ?3, reject_reason = '', updated_at = ?3 where id = ?1`).bind(e.id, actor.id, at);
  } else if (decision === 'reject') {
    if (!['submitted', 'approved'].includes(e.status)) return json({ error: 'That expense can\'t be sent back now.' }, 400);
    const reason = cleanText((await readJson(request)).reason, 300);
    if (reason.length < 3) return json({ error: 'Say what needs fixing so they can correct it.' }, 400);
    detail.reason = reason;
    stmt = env.DB.prepare(`update expenses set status = 'rejected', decided_by = ?2, decided_at = ?3, reject_reason = ?4, updated_at = ?3 where id = ?1`).bind(e.id, actor.id, at, reason);
  } else {
    if (e.status !== 'approved' || e.paid_with !== 'own_money') return json({ error: 'Only an approved expense paid with their own money can be marked paid back.' }, 400);
    stmt = env.DB.prepare(`update expenses set status = 'reimbursed', reimbursed_at = ?2, updated_at = ?2 where id = ?1`).bind(e.id, at);
  }
  const action = { approve: 'expense_approved', reject: 'expense_rejected', reimburse: 'expense_reimbursed' }[decision];
  await env.DB.batch([stmt, logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, action), detail })]);
  return json({ ok: true });
}

async function pettyCash({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'expenses', project.id);
  const b = await readJson(request);
  const kind = b.kind === 'return' ? 'return' : 'issue';
  const holderKey = String(b.holder || '');
  const name = await holderName(env, project, holderKey);
  if (!name) return json({ error: 'Pick who is holding the cash.' }, 400);
  const amount = parseMoney(b.amount);
  if (amount === null || amount <= 0 || amount > 10000000) return json({ error: 'Add the amount.' }, 400);
  const onDate = validDate(b.date) ? b.date : today();
  if (kind === 'return') {
    const [bal] = await pettyBalances(env, project.id, holderKey);
    if (!bal || amount > bal.balanceCents) return json({ error: `${name} only has ${fmtMoney(bal?.balanceCents ?? 0)} of petty cash to hand back.` }, 400);
  }
  await env.DB.batch([
    env.DB.prepare('insert into petty_cash (project_id, holder_key, holder_name, kind, amount_cents, on_date, note, created_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
      .bind(project.id, holderKey, name, kind, amount, onDate, cleanText(b.note, 200), actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, kind === 'issue' ? 'petty_cash_issued' : 'petty_cash_returned'), detail: { person: name, amount: fmtMoney(amount) } }),
  ]);
  return json({ ok: true, balance: (await pettyBalances(env, project.id, holderKey))[0] });
}

async function pettyLedger({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'expenses', project.id);
  const rows = (await env.DB.prepare('select id, holder_key, holder_name, kind, amount_cents, on_date, note, created_at from petty_cash where project_id = ?1 order by on_date desc, id desc').bind(project.id).all()).results;
  return json({ entries: rows.map((r) => ({ id: r.id, holderKey: r.holder_key, holderName: r.holder_name, kind: r.kind, amountCents: r.amount_cents, onDate: r.on_date, note: r.note })) });
}

async function myExpenseCreate({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  await needModule(env, 'expenses', project.id);
  if (!isSigned(person)) return json({ error: 'You can send expenses once your agreement is signed.' }, 400);
  const { expense, error } = await cleanExpense(env, project, await readJson(request), { fixedHolder: `person:${person.id}` });
  if (error) return json({ error }, 400);
  const id = await insertExpense(env, actor, project, expense, { personId: person.id, submitterName: person.name });
  return json({ ok: true, id });
}

async function myExpenseUpdate({ env, request, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  await needModule(env, 'expenses', project.id);
  const old = await env.DB.prepare('select * from expenses where id = ?1 and person_id = ?2').bind(params.expenseId, person.id).first();
  if (!old) throw new HttpError(404, 'not_found', 'That expense doesn\'t exist.');
  if (!['submitted', 'rejected'].includes(old.status)) return json({ error: 'This expense has been approved, so it\'s locked.' }, 400);
  const { expense, error } = await cleanExpense(env, project, await readJson(request), { fixedHolder: `person:${person.id}` });
  if (error) return json({ error }, 400);
  await updateExpenseRow(env, actor, project, old, expense, person.name);
  return json({ ok: true });
}

// --- The person's own pay page -------------------------------------------------------------------------

async function myPay({ env, actor, params }) {
  const { person, project } = await mine(env, actor, params.id);
  const on = { rates: await moduleOn(env, 'rates', project.id), timecards: await moduleOn(env, 'timecards', project.id), expenses: await moduleOn(env, 'expenses', project.id) };
  if (!on.rates && !on.timecards && !on.expenses) throw new HttpError(403, 'module_off', 'This part of the app is switched off.');
  const out = { modules: on, signed: isSigned(person), name: person.name };
  const rateRow = await env.DB.prepare('select * from deal_rates where person_id = ?1').bind(person.id).first();
  if (on.rates || on.timecards) out.rules = await loadRules(env, project.id);
  if (on.rates) { const r = rateOut(rateRow); if (r) delete r.budgetLineId; out.rate = r; }
  if (on.timecards) {
    const rows = (await env.DB.prepare('select t.*, p.name as person_name, p.kind, p.role, p.department from timecards t join people p on p.id = t.person_id where t.person_id = ?1 order by t.work_date desc').bind(person.id).all()).results;
    out.timecards = rows.map((c) => cardOut(c, { rules: out.rules, rateRow, ratesOn: on.rates, withPay: true }));
  }
  if (on.expenses) {
    const rows = (await env.DB.prepare('select * from expenses where person_id = ?1 order by spent_on desc, created_at desc').bind(person.id).all()).results;
    out.expenses = rows.map((e) => expenseOut(e, { names: { [`person:${person.id}`]: person.name }, actor }));
    const [bal] = await pettyBalances(env, project.id, `person:${person.id}`);
    out.pettyCash = bal ? { ...bal, holderName: person.name } : null;
    out.categories = BUDGET_CATEGORIES;
  }
  return json(out);
}

// --- Live budget report --------------------------------------------------------------------------------

const lineOut = (l) => ({ id: l.id, category: l.category, name: l.name, plannedCents: l.planned_cents, position: l.position });

/** Budget vs actual. Counts approved timecards only if Timecards is on, approved expenses only if Expenses is on. */
export async function buildReport(env, project) {
  const sources = { timecards: await moduleOn(env, 'timecards', project.id), expenses: await moduleOn(env, 'expenses', project.id) };
  const lines = await linesFor(env, project.id);
  const lineById = new Map(lines.map((l) => [l.id, l]));
  const cats = new Map(BUDGET_CATEGORIES.map((c) => [c, { category: c, lines: [], unassignedCents: 0, laborCents: 0, expenseCents: 0 }]));
  for (const l of lines) {
    if (!cats.has(l.category)) cats.set(l.category, { category: l.category, lines: [], unassignedCents: 0, laborCents: 0, expenseCents: 0 });
    cats.get(l.category).lines.push({ ...lineOut(l), actualCents: 0 });
  }
  const add = (category, lineId, cents, kind) => {
    if (!cents) return;
    const line = lineId ? lineById.get(lineId) : null;
    const cat = cats.get(line ? line.category : category) ?? cats.get('Other');
    if (line) cat.lines.find((x) => x.id === line.id).actualCents += cents; else cat.unassignedCents += cents;
    if (kind === 'labor') cat.laborCents += cents; else cat.expenseCents += cents;
  };
  if (sources.timecards) {
    const cards = (await env.DB.prepare(`select t.person_id, t.kit_used, t.approved_calc, t.work_date, p.kind, p.department, p.role from timecards t join people p on p.id = t.person_id
      where t.project_id = ?1 and t.status = 'approved' order by t.work_date`).bind(project.id).all()).results;
    const byPerson = new Map();
    for (const c of cards) {
      const snap = parseJson(c.approved_calc, null);
      if (!snap) continue;
      const line = snap.budgetLineId ? lineById.get(snap.budgetLineId) : null;
      add(laborCategory(c, line?.category), line?.id, snap.pay?.grossCents || 0, 'labor');
      const p = byPerson.get(c.person_id) ?? { person: c, rate: null, line: null, kit: false };
      p.rate = snap.rate; p.line = line; p.kit = p.kit || c.kit_used === 1;
      byPerson.set(c.person_id, p);
    }
    for (const p of byPerson.values()) {
      const once = oneTimeCents(p.rate, p.kit);
      add(laborCategory(p.person, p.line?.category), p.line?.id, once.laborCents + once.kitCents, 'labor');
    }
  }
  if (sources.expenses) {
    const rows = (await env.DB.prepare(`select category, budget_line_id, sum(amount_cents) as total from expenses where project_id = ?1 and status in ('approved', 'reimbursed') group by category, budget_line_id`).bind(project.id).all()).results;
    for (const r of rows) add(r.category, r.budget_line_id, r.total, 'expense');
  }
  const pct = (a, p) => (p > 0 ? Math.round((a / p) * 1000) / 10 : null);
  const categories = [];
  const totals = { plannedCents: 0, actualCents: 0, remainingCents: 0 };
  for (const c of cats.values()) {
    const planned = c.lines.reduce((s, l) => s + l.plannedCents, 0);
    const actual = c.lines.reduce((s, l) => s + l.actualCents, 0) + c.unassignedCents;
    if (!c.lines.length && !actual) continue;
    const linesOut = c.lines.map((l) => ({ ...l, remainingCents: l.plannedCents - l.actualCents, pctUsed: pct(l.actualCents, l.plannedCents), over: l.actualCents > l.plannedCents }));
    categories.push({ category: c.category, lines: linesOut, unassignedCents: c.unassignedCents, laborCents: c.laborCents, expenseCents: c.expenseCents,
      plannedCents: planned, actualCents: actual, remainingCents: planned - actual, pctUsed: pct(actual, planned), over: actual > planned });
    totals.plannedCents += planned; totals.actualCents += actual;
  }
  totals.remainingCents = totals.plannedCents - totals.actualCents;
  totals.pctUsed = pct(totals.actualCents, totals.plannedCents);
  totals.over = totals.actualCents > totals.plannedCents;
  const notes = [];
  if (!sources.timecards) notes.push('Timecards are switched off, so labor isn\'t counted in the actuals.');
  if (!sources.expenses) notes.push('Expenses are switched off, so receipts and petty cash aren\'t counted in the actuals.');
  return { categories, totals, sources, notes, lines: lines.map(lineOut) };
}

async function getBudget({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'budget_report', project.id);
  return json({ ...(await buildReport(env, project)), categoryList: BUDGET_CATEGORIES });
}

function cleanLine(b) {
  const category = BUDGET_CATEGORIES.includes(b.category) ? b.category : null;
  if (!category) return { error: 'Pick a category for this line.' };
  const name = cleanText(b.name, 100);
  if (name.length < 2) return { error: 'Give the line a name, like "DP day rate" or "Location fees".' };
  const planned = b.planned === '' || b.planned === undefined ? 0 : parseMoney(b.planned);
  if (planned === null || planned < 0 || planned > 10000000000) return { error: 'Check the planned amount.' };
  return { line: { category, name, planned } };
}

async function addLine({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'budget_report', project.id);
  const { line, error } = cleanLine(await readJson(request));
  if (error) return json({ error }, 400);
  const id = newId();
  const pos = (await env.DB.prepare('select coalesce(max(position), 0) + 1 as n from budget_lines where project_id = ?1 and category = ?2').bind(project.id, line.category).first()).n;
  await env.DB.batch([
    env.DB.prepare('insert into budget_lines (id, project_id, category, name, planned_cents, position) values (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, project.id, line.category, line.name, line.planned, pos),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'budget_line_added'), detail: { line: line.name, planned: fmtMoney(line.planned) } }),
  ]);
  return json({ ok: true, id });
}

async function lineAccess(env, actor, id) {
  const l = await env.DB.prepare('select * from budget_lines where id = ?1').bind(id).first();
  if (!l) throw new HttpError(404, 'not_found', 'That budget line doesn\'t exist.');
  const access = await needProject(env, actor, l.project_id, 'producer');
  await needModule(env, 'budget_report', l.project_id);
  return { l, ...access };
}

async function editLine({ env, request, actor, params }) {
  const { l, project, asAdmin } = await lineAccess(env, actor, params.id);
  const { line, error } = cleanLine(await readJson(request));
  if (error) return json({ error }, 400);
  const stmts = [env.DB.prepare('update budget_lines set category = ?2, name = ?3, planned_cents = ?4 where id = ?1').bind(l.id, line.category, line.name, line.planned),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'budget_line_changed'), detail: { line: line.name, planned: fmtMoney(line.planned) } })];
  // Expenses on this line follow it to its new category.
  if (line.category !== l.category) stmts.push(env.DB.prepare('update expenses set category = ?2 where budget_line_id = ?1').bind(l.id, line.category));
  await env.DB.batch(stmts);
  return json({ ok: true });
}

async function deleteLine({ env, actor, params }) {
  const { l, project, asAdmin } = await lineAccess(env, actor, params.id);
  await env.DB.batch([
    env.DB.prepare('delete from budget_lines where id = ?1').bind(l.id),
    env.DB.prepare('update expenses set budget_line_id = null where budget_line_id = ?1').bind(l.id),
    env.DB.prepare('update deal_rates set budget_line_id = null where budget_line_id = ?1').bind(l.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'budget_line_removed'), detail: { line: l.name } }),
  ]);
  return json({ ok: true });
}

export const BUDGET_CSV_HEADER = ['Category', 'Line', 'Planned', 'Actual', 'Remaining', '% used', 'Over budget'];

async function exportBudget({ env, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  await needModule(env, 'budget_report', project.id);
  const r = await buildReport(env, project);
  const pctTxt = (p) => (p === null ? '' : p.toFixed(1));
  const rows = [BUDGET_CSV_HEADER];
  for (const c of r.categories) {
    for (const l of c.lines) rows.push([c.category, l.name, plainMoney(l.plannedCents), plainMoney(l.actualCents), plainMoney(l.remainingCents), pctTxt(l.pctUsed), l.over ? 'Yes' : 'No']);
    if (c.unassignedCents) rows.push([c.category, 'Not on a budget line', '', plainMoney(c.unassignedCents), '', '', '']);
    rows.push([c.category, 'Category total', plainMoney(c.plannedCents), plainMoney(c.actualCents), plainMoney(c.remainingCents), pctTxt(c.pctUsed), c.over ? 'Yes' : 'No']);
  }
  rows.push(['All categories', 'Total', plainMoney(r.totals.plannedCents), plainMoney(r.totals.actualCents), plainMoney(r.totals.remainingCents), pctTxt(r.totals.pctUsed), r.totals.over ? 'Yes' : 'No']);
  for (const n of r.notes) rows.push(['Note', n, '', '', '', '', '']);
  await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'budget_exported'), detail: {} }).run();
  return new Response(toCsv(rows), { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="budget-${slug(project.title)}-${today()}.csv"`, 'Cache-Control': 'no-store' } });
}

export const moneyRoutes = [
  // Pay rules (Rates or Timecards)
  { method: 'GET', path: '/api/projects/:id/pay-rules', handler: getRules },
  { method: 'PUT', path: '/api/projects/:id/pay-rules', handler: setRules },
  // Deal memo rates
  { method: 'GET', path: '/api/projects/:id/rates', handler: listRates },
  { method: 'PUT', path: '/api/people/:id/rate', handler: setRate },
  { method: 'POST', path: '/api/me/work/:id/rate/accept', handler: acceptRate },
  // Timecards
  { method: 'GET', path: '/api/projects/:id/timecards', handler: listTimecards },
  { method: 'GET', path: '/api/projects/:id/timecards.csv', handler: exportTimecards },
  { method: 'POST', path: '/api/projects/:id/timecards/approve', handler: bulkApprove },
  { method: 'POST', path: '/api/timecards/:id/dept-approve', handler: deptApprove },
  { method: 'POST', path: '/api/timecards/:id/approve', handler: approveCard },
  { method: 'POST', path: '/api/timecards/:id/reject', handler: rejectCard },
  { method: 'POST', path: '/api/me/work/:id/timecards', handler: myCardCreate },
  { method: 'PATCH', path: '/api/me/work/:id/timecards/:cardId', handler: myCardUpdate },
  { method: 'DELETE', path: '/api/me/work/:id/timecards/:cardId', handler: myCardDelete },
  // Expenses & petty cash
  { method: 'GET', path: '/api/projects/:id/expenses', handler: listExpenses },
  { method: 'POST', path: '/api/projects/:id/expenses', handler: addExpense },
  { method: 'PATCH', path: '/api/expenses/:id', handler: editExpense },
  { method: 'POST', path: '/api/expenses/:id/approve', handler: (c) => decideExpense(c, 'approve') },
  { method: 'POST', path: '/api/expenses/:id/reject', handler: (c) => decideExpense(c, 'reject') },
  { method: 'POST', path: '/api/expenses/:id/reimbursed', handler: (c) => decideExpense(c, 'reimburse') },
  { method: 'GET', path: '/api/projects/:id/petty-cash', handler: pettyLedger },
  { method: 'POST', path: '/api/projects/:id/petty-cash', handler: pettyCash },
  { method: 'POST', path: '/api/me/work/:id/expenses', handler: myExpenseCreate },
  { method: 'PATCH', path: '/api/me/work/:id/expenses/:expenseId', handler: myExpenseUpdate },
  // The person's page
  { method: 'GET', path: '/api/me/work/:id/pay', handler: myPay },
  // Live budget report
  { method: 'GET', path: '/api/projects/:id/budget', handler: getBudget },
  { method: 'GET', path: '/api/projects/:id/budget.csv', handler: exportBudget },
  { method: 'POST', path: '/api/projects/:id/budget/lines', handler: addLine },
  { method: 'PATCH', path: '/api/budget-lines/:id', handler: editLine },
  { method: 'DELETE', path: '/api/budget-lines/:id', handler: deleteLine },
];
