// The two budgets (module 'two_budgets'): one list of lines, at full price for investors (A) and at what it really costs this filmmaker (B).
// The scenes, the schedule and the studio's own list are read where they are and never copied. It's money, so it's for producers and owners.
// The Budget Report stays its own screen: the B budget becomes its plan only when someone presses for it.
import { json, readJson, HttpError, parseJson, today } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement } from '../access.js';
import { fmtMoney, toCsv } from '../pay.js';
import { rowOf, save, viewOf } from '../together.js';
import { readList } from './studiolist.js';
import * as T from '../../../web/src/lib/twoBudgets.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
const KEPT = { table: 'budgets', rules: T, part: 'budget', clean: T.cleanBudget, said: 'two_budgets_changed' };
async function ctxFor(env, actor, id) { const ctx = await needProject(env, actor, id, 'producer'); await needModule(env, 'two_budgets', ctx.project.id); return ctx; }

/** The scenes with everything tagged in them, in order. */
export async function taggedScenes(env, id) {
  const [scenes, items] = (await env.DB.batch([env.DB.prepare('select id, number, heading, int_ext, location, time_of_day, eighths from scenes where project_id = ?1 order by position').bind(id),
    env.DB.prepare('select b.scene_id, b.category, b.label from breakdown_items b join scenes s on s.id = b.scene_id where s.project_id = ?1 order by s.position, b.id').bind(id)])).map((r) => r.results);
  const by = new Map(scenes.map((s) => [s.id, { ...s, items: [] }])); for (const i of items) by.get(i.scene_id).items.push({ category: i.category, label: i.label }); return [...by.values()];
}
async function around(env, project) {
  const id = project.id; const [script, schedule, listOn, reportOn] = await Promise.all(['script', 'schedule', 'studio_list', 'budget_report'].map((m) => moduleOn(env, m, id)));
  const [scenes, plan, got] = await Promise.all([script ? taggedScenes(env, id) : [], script && schedule ? env.DB.prepare('select days, per_day, off from shoot_plans where project_id = ?1').bind(id).first() : null, listOn ? readList(env, project.studio_id) : null]);
  const shoot = T.shootOf({ days: parseJson(plan?.days, []), perDay: plan?.per_day, off: plan ? parseJson(plan.off, []) : undefined, scenes, dates: parseJson(project.dates, {}) });
  // Only what says whether something could cover a line. Nobody's phone number or address comes along.
  const list = got ? [...got.gear.map((g) => ({ id: g.id, kind: 'gear', name: g.name, type: g.type, source: g.source, count: g.count, whose: g.ownerName || '' })), ...got.places.map((p) => ({ id: p.id, kind: 'place', name: p.name, source: p.source })), ...got.people.map((p) => ({ id: p.id, kind: 'person', name: p.name, roles: p.roles }))] : [];
  return { script, schedule: script && schedule, listOn, reportOn, scenes, shoot, list };
}
const MARK = (id) => `two-${id}-`; const inPlan = (env, id) => env.DB.prepare('select count(*) as lines, coalesce(sum(planned_cents), 0) as cents from budget_lines where project_id = ?1 and substr(id, 1, ?2) = ?3').bind(id, MARK(id).length, MARK(id)).first();

async function getBudgets({ env, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id); const [r, x] = await Promise.all([rowOf(env, 'budgets', project.id), around(env, project)]);
  return json({ budget: viewOf(T, r), ...x, inPlan: x.reportOn ? await inPlan(env, project.id) : null, canEdit: true });
}
async function saveBudgets({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id); const b = await readJson(request, 512 * 1024);
  try { T.cleanBudget(b); } catch (e) { throw new HttpError(400, 'bad_budget', e.message); } return save(env, KEPT, ctx, actor, b);
}

/** Puts the B budget in the Budget Report as the plan. Lines it put there before are replaced, and lines added there by hand are left alone. */
async function usePlan({ env, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id); const id = project.id; await needModule(env, 'budget_report', id); const [r, x] = await Promise.all([rowOf(env, 'budgets', id), around(env, project)]); const lines = T.planOf(viewOf(T, r), x.shoot);
  if (!lines.length) return json({ error: 'The B budget has nothing with a price on it yet.' }, 400);
  const mark = MARK(id); const rows = JSON.stringify(lines.map((l, i) => ({ ...l, id: mark + l.id, at: i + 1 }))); const mine = 'project_id = ?1 and substr(id, 1, ?2) = ?3';
  await env.DB.batch([
    env.DB.prepare(`insert into budget_lines (id, project_id, category, name, planned_cents, position) select value ->> 'id', ?1, value ->> 'category', value ->> 'name', value ->> 'cents', value ->> 'at' from json_each(?2) where true
      on conflict (id) do update set category = excluded.category, name = excluded.name, planned_cents = excluded.planned_cents, position = excluded.position`).bind(id, rows),
    env.DB.prepare(`delete from budget_lines where ${mine} and id not in (select value ->> 'id' from json_each(?4))`).bind(id, mark.length, mark, rows),
    // Money already spent stays: it follows its line to a new category, or goes back to its category when the line is gone.
    ...['expenses', 'deal_rates'].map((t) => env.DB.prepare(`update ${t} set budget_line_id = null where project_id = ?1 and substr(budget_line_id, 1, ?2) = ?3 and budget_line_id not in (select id from budget_lines)`).bind(id, mark.length, mark)),
    env.DB.prepare('update expenses set category = (select category from budget_lines l where l.id = expenses.budget_line_id) where project_id = ?1 and substr(budget_line_id, 1, ?2) = ?3').bind(id, mark.length, mark),
    logStatement(env, { actor, studioId: project.studio_id, projectId: id, action: act(asAdmin, 'two_budgets_planned'), detail: { lines: lines.length, planned: fmtMoney(lines.reduce((n, l) => n + l.cents, 0)) } }),
  ]);
  return json({ ok: true, inPlan: await inPlan(env, id) });
}

async function exportBudgets({ env, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id); const [r, x] = await Promise.all([rowOf(env, 'budgets', project.id), around(env, project)]);
  await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'two_budgets_exported'), detail: {} }).run(); const name = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'film';
  return new Response(toCsv(T.sheetOf(viewOf(T, r), x.shoot)), { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="two-budgets-${name}-${today()}.csv"`, 'Cache-Control': 'no-store' } });
}

/** What the two budgets come to, for the union check. Null until there's a line with a price on it. */
export async function budgetTotals(env, project) { const [r, x] = await Promise.all([rowOf(env, 'budgets', project.id), around(env, project)]); const t = T.addUp(viewOf(T, r), x.shoot); return t.A > 0 ? { a: t.A, b: t.B } : null; }

export const budgetsRoutes = [
  { method: 'GET', path: '/api/projects/:id/budgets', handler: getBudgets }, { method: 'PUT', path: '/api/projects/:id/budgets', handler: saveBudgets },
  { method: 'POST', path: '/api/projects/:id/budgets/plan', handler: usePlan }, { method: 'GET', path: '/api/projects/:id/budgets.csv', handler: exportBudgets },
];
