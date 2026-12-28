// The shooting schedule (module 'schedule'): which scenes are shot on which day. It's saved whole, with a version, so two people can't
// undo each other's work. It uses the scenes and tags of Script & Breakdown and copies none of them. Two things go out from it, each only
// when someone presses for it: the first and last shoot day onto the project, and a day's scenes onto a new call sheet.
import { json, readJson, HttpError, newId, nowIso, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement, ROLE_RANK } from '../access.js';
import { cleanSheetData, DEFAULT_DATA } from './production.js';
import { cleanSchedule, DEFAULTS, laidOut, sheetFrom, spanOf } from '../../../web/src/lib/shootPlan.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
async function ctxFor(env, actor, id, need = 'viewer') {
  const ctx = await needProject(env, actor, id, need); await needModule(env, 'script', ctx.project.id); await needModule(env, 'schedule', ctx.project.id); return ctx;
}
const planOf = (r) => ({ days: parseJson(r?.days, []), perDay: r?.per_day ?? DEFAULTS.perDay, off: parseJson(r?.off, DEFAULTS.off), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedByName: r?.by_name ?? '' });
const read = (env, id) => env.DB.prepare('select s.*, u.name as by_name from shoot_plans s left join users u on u.id = s.updated_by where s.project_id = ?1').bind(id).first();
export async function scenesOf(env, id) {
  const [scenes, items] = (await env.DB.batch([
    env.DB.prepare('select id, number, heading, int_ext, location, time_of_day, eighths, summary from scenes where project_id = ?1 order by position').bind(id),
    env.DB.prepare("select b.scene_id, b.label from breakdown_items b join scenes s on s.id = b.scene_id where s.project_id = ?1 and b.category = 'cast' order by b.id").bind(id),
  ])).map((r) => r.results);
  return scenes.map((s) => ({ ...s, cast: [...new Set(items.filter((i) => i.scene_id === s.id).map((i) => i.label))] }));
}

async function getSchedule({ env, actor, params }) {
  const { project, role, asAdmin } = await ctxFor(env, actor, params.id); const id = project.id; const rank = asAdmin ? 9 : ROLE_RANK[role]; const calls = await moduleOn(env, 'calls', id);
  const [row, scenes, sheets] = await Promise.all([read(env, id), scenesOf(env, id), calls ? env.DB.prepare('select id, day_number, shoot_date, status from call_sheets where project_id = ?1 order by day_number').bind(id).all().then((r) => r.results) : []]);
  const d = parseJson(project.dates, {}); return json({ plan: planOf(row), scenes, sheets, callsOn: calls, dates: { start: d.shootStart || '', end: d.shootEnd || '' }, canEdit: rank >= ROLE_RANK.editor, canSetDays: rank >= ROLE_RANK.producer });
}

async function saveSchedule({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id, 'editor'); const b = await readJson(request, 512 * 1024); let f; try { f = cleanSchedule(b); } catch (e) { throw new HttpError(400, 'bad_schedule', e.message); }
  const row = await read(env, project.id); const from = Number.isInteger(b.baseVersion) ? b.baseVersion : row?.version ?? 0; const now = { ...planOf(row), ...f }; const vals = [JSON.stringify(now.days), now.perDay, JSON.stringify(now.off), actor.id];
  const stmt = row
    ? env.DB.prepare('update shoot_plans set days = ?3, per_day = ?4, off = ?5, version = version + 1, updated_by = ?6, updated_at = ?7 where project_id = ?1 and version = ?2').bind(project.id, from, ...vals, nowIso())
    : env.DB.prepare('insert or ignore into shoot_plans (project_id, days, per_day, off, updated_by) select ?1, ?3, ?4, ?5, ?6 where ?2 = 0').bind(project.id, from, ...vals);
  if (!(await stmt.run()).meta?.changes) return json({ error: 'Someone else changed the schedule while you were working on it.', code: 'conflict', plan: planOf(await read(env, project.id)) }, 409);
  // It's saved on every move, so an hour of moving things around is one line in the log.
  const action = act(asAdmin, 'schedule_changed');
  await env.DB.prepare(`insert into activity_log (actor_id, studio_id, project_id, action, detail) select ?1, ?2, ?3, ?4, ?5 where not exists (select 1 from activity_log where actor_id = ?1 and project_id = ?3 and action = ?4 and at > ?6)`)
    .bind(actor.id, project.studio_id, project.id, action, JSON.stringify({ days: now.days.length }), nowIso(-3600e3)).run();
  return json({ ok: true, plan: planOf(await read(env, project.id)) });
}

/** The first and last day on the schedule become the project's own shoot dates, which the agreements, the dates board and the call sheets go by. */
async function setDates({ env, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id, 'producer'); const span = spanOf(planOf(await read(env, project.id)).days.filter((d) => d.scenes.length)); if (!span) return json({ error: 'Give the days a date first.' }, 400);
  await env.DB.batch([
    env.DB.prepare('update projects set dates = ?2 where id = ?1').bind(project.id, JSON.stringify({ ...parseJson(project.dates, {}), shootStart: span.start, shootEnd: span.end })),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'shoot_dates_set'), detail: span }),
  ]);
  return json({ ok: true, dates: span });
}

/** A new call sheet with one day's scenes already on it, at times to start from. It's a draft: nobody is sent anything. */
async function makeSheet({ env, request, actor, params }) {
  const { project } = await ctxFor(env, actor, params.id, 'editor'); await needModule(env, 'calls', project.id); const { days } = planOf(await read(env, project.id)); const b = await readJson(request); const scenes = await scenesOf(env, project.id);
  const laid = laidOut(days, scenes).days; const day = laid.find((d) => d.id === b.day); if (!day) return json({ error: 'That day isn\'t on the schedule any more.' }, 404); if (!day.list.length) return json({ error: 'Put a scene on that day first.' }, 400);
  const was = await env.DB.prepare("select id, day_number from call_sheets where project_id = ?1 and (day_number = ?2 or (?3 != '' and shoot_date = ?3)) order by day_number").bind(project.id, day.n, day.date).first();
  if (was) return json({ error: `Day ${was.day_number} already has a call sheet. Change it there, so nothing on it is lost.`, code: 'has_sheet', id: was.id }, 409);
  const id = newId(); await env.DB.prepare('insert into call_sheets (id, project_id, day_number, total_days, shoot_date, data) values (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, project.id, day.n, laid.length, day.date, JSON.stringify(cleanSheetData(sheetFrom(day.list, scenes), DEFAULT_DATA))).run();
  return json({ id });
}

export const scheduleRoutes = [
  { method: 'GET', path: '/api/projects/:id/schedule', handler: getSchedule },
  { method: 'PUT', path: '/api/projects/:id/schedule', handler: saveSchedule },
  { method: 'POST', path: '/api/projects/:id/schedule/dates', handler: setDates },
  { method: 'POST', path: '/api/projects/:id/schedule/sheet', handler: makeSheet },
];
