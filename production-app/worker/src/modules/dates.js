// The dates board (module 'dates_board'): every date a project has in one place, so none of them sneaks up. The dates people add live
// in date_cards. The rest are worked out in ../dates.js from the modules they belong to, and only while those are on.
import { json, readJson, HttpError, newId, nowIso, today, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement, ROLE_RANK } from '../access.js';
import { deliveryPlan } from '../delivery.js';
import { deliveryDays } from './distribution.js';
import { runsOf } from './festivals.js';
import { moneyDays } from './obligations.js';
import { sendDays } from './sendout.js';
import { autoDates } from '../dates.js';
import { cleanDate, cleanSteps, POST_STEPS } from '../../../web/src/lib/datesBoard.js';

const act = (asAdmin, action) => (asAdmin ? `admin_${action}` : action);
const LABEL = Object.fromEntries(POST_STEPS);
export const cardOf = (r) => ({ id: r.id, title: r.title, due: r.due, page: r.page, note: r.note, who: r.who_id, whoName: r.who_name ?? '', remind: r.remind, step: r.step, state: r.state, doneOn: r.done_on });
const said = (fn) => { try { return fn(); } catch (e) { throw new HttpError(400, 'bad_date', e.message); } };

async function ctxFor(env, actor, projectId, need = 'viewer') {
  const ctx = await needProject(env, actor, projectId, need); await needModule(env, 'dates_board', ctx.project.id); return ctx;
}
async function team(env, studioId) {
  return (await env.DB.prepare('select u.id, u.name, u.email from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 order by u.name').bind(studioId).all()).results.map((u) => ({ id: u.id, name: u.name || u.email }));
}
async function needMember(env, project, who) {
  if (who && !(await env.DB.prepare('select 1 from studio_members where studio_id = ?1 and user_id = ?2').bind(project.studio_id, who).first())) throw new HttpError(400, 'not_on_team', 'That person isn\'t on this studio\'s team.');
}

async function getDates({ env, actor, params }) {
  const { project, role, asAdmin } = await ctxFor(env, actor, params.id); const id = project.id; const day = today();
  const all = (sql) => env.DB.prepare(sql).bind(id).all().then((r) => r.results); const rank = asAdmin ? 9 : ROLE_RANK[role]; const [cast, calls, cot, kit, fests, dist, out, owing] = await Promise.all(['cast', 'calls', 'cot', 'marketing', 'festivals', 'distribution', 'send_out', 'obligations'].map((m) => moduleOn(env, m, id)));
  const [cards, events, people, copies, sheets, rights, members, runs, delivery, sends, money] = await Promise.all([
    all('select d.*, coalesce(nullif(u.name, \'\'), u.email) as who_name from date_cards d left join users u on u.id = d.who_id where d.project_id = ?1 order by d.created_at'),
    all('select kind, happened_on from project_events where project_id = ?1'),
    cast ? all('select * from people where project_id = ?1 order by created_at') : [],
    cast ? all('select d.* from deliveries d join people p on p.id = d.person_id where p.project_id = ?1') : [],
    calls ? all('select id, day_number, shoot_date, status from call_sheets where project_id = ?1 order by shoot_date') : [],
    cot ? all('select id, title, status, expires_on from cot_items where project_id = ?1') : [],
    team(env, project.studio_id), kit && fests && ROLE_RANK[role] !== ROLE_RANK.viewer ? runsOf(env, [id]) : null, dist && rank >= ROLE_RANK.editor ? deliveryDays(env, [id], rank >= ROLE_RANK.producer ? [id] : []) : null, out && rank >= ROLE_RANK.editor ? sendDays(env, [id]) : null, owing && rank >= ROLE_RANK.producer ? moneyDays(env, [project]) : null,
  ]);
  const dates = parseJson(project.dates, {});
  const auto = autoDates({ project, dates, events, sheets, rights, festivals: runs?.get(id) ?? [], delivery: delivery?.get(id) ?? [], sends: sends?.get(id) ?? [], money: money?.get(id) ?? [], today: day, people: people.map((row) => ({ row, plan: deliveryPlan(row, project, events, copies.filter((d) => d.person_id === row.id), day) })) });
  return json({ cards: [...cards.map(cardOf), ...auto], days: dates, team: members, canEdit: rank >= ROLE_RANK.editor, canSetDays: rank >= ROLE_RANK.producer });
}

async function addDate({ env, request, actor, params }) {
  const { project, asAdmin } = await ctxFor(env, actor, params.id, 'editor'); const sent = await readJson(request); const b = said(() => cleanDate({ ...sent, title: sent.title ?? '' })); await needMember(env, project, b.who);
  const id = newId(); const state = b.state ?? 'todo';
  await env.DB.batch([
    env.DB.prepare('insert into date_cards (id, project_id, title, due, page, note, who_id, remind, state, done_on, created_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)')
      .bind(id, project.id, b.title, b.due ?? null, b.page ?? 'prep', b.note ?? '', b.who ?? null, b.remind ?? 7, state, state === 'done' ? today() : null, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'date_added'), detail: { title: b.title } }),
  ]);
  return json({ id });
}

async function cardFor(env, actor, id) {
  const row = await env.DB.prepare('select * from date_cards where id = ?1').bind(id).first(); if (!row) throw new HttpError(404, 'not_found', 'That date isn\'t on the board any more.');
  return { row, ...(await ctxFor(env, actor, row.project_id, 'editor')) };
}
const COLUMN = { title: 'title', due: 'due', page: 'page', note: 'note', who: 'who_id', remind: 'remind', state: 'state' };
async function changeDate({ env, request, actor, params }) {
  const { row, project, asAdmin } = await cardFor(env, actor, params.id); const sent = await readJson(request); const b = said(() => cleanDate(sent)); await needMember(env, project, b.who);
  if (row.step) { delete b.title; delete b.page; }   // a step keeps its name and its place in post-production
  const keys = Object.keys(b).filter((k) => k in COLUMN); if (!keys.length) return json({ ok: true });
  const set = keys.map((k) => [COLUMN[k], b[k]]); if ('state' in b && b.state !== row.state) set.push(['done_on', b.state === 'done' ? today() : null]);
  const moved = 'due' in b && b.due !== row.due; const action = 'state' in b && b.state !== row.state && b.state === 'done' ? 'date_done' : moved ? 'date_moved' : 'date_changed';
  await env.DB.batch([
    env.DB.prepare(`update date_cards set ${set.map(([k], i) => `${k} = ?${i + 2}`).join(', ')}, updated_at = ?${set.length + 2} where id = ?1`).bind(row.id, ...set.map(([, v]) => v), nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, action), detail: { title: b.title ?? row.title, ...(moved ? { from: row.due, to: b.due } : {}) } }),
  ]);
  return json({ ok: true });
}

async function removeDate({ env, actor, params }) {
  const { row, project, asAdmin } = await cardFor(env, actor, params.id);
  await env.DB.batch([
    env.DB.prepare('delete from date_cards where id = ?1').bind(row.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'date_removed'), detail: { title: row.title } }),
  ]);
  return json({ ok: true });
}

/** The post-production plan in one go. A step with a day is on the board, one without comes off it, and picture lock is the project's own day. */
async function planPost({ env, request, actor, params }) {
  const { project, role, asAdmin } = await ctxFor(env, actor, params.id, 'editor'); const { days } = await readJson(request); const steps = said(() => cleanSteps(days)); const dates = parseJson(project.dates, {});
  const lock = 'lock' in steps && (steps.lock ?? null) !== (dates.lock ?? null); if (lock && !asAdmin && ROLE_RANK[role] < ROLE_RANK.producer) throw new HttpError(403, 'not_allowed', 'Only a producer can move picture lock, because it sets when copies are due.');
  if (lock) { if (steps.lock) dates.lock = steps.lock; else delete dates.lock; }
  const rest = Object.entries(steps).filter(([k]) => k !== 'lock');
  await env.DB.batch([
    ...rest.map(([k, due]) => (due
      ? env.DB.prepare(`insert into date_cards (id, project_id, title, due, page, step, created_by) values (?1, ?2, ?3, ?4, 'post', ?5, ?6)
          on conflict (project_id, step) where step is not null do update set due = excluded.due, updated_at = ?7`).bind(newId(), project.id, LABEL[k], due, k, actor.id, nowIso())
      : env.DB.prepare('delete from date_cards where project_id = ?1 and step = ?2').bind(project.id, k))),
    ...(lock ? [env.DB.prepare('update projects set dates = ?2 where id = ?1').bind(project.id, JSON.stringify(dates))] : []),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'post_planned'), detail: steps }),
  ]);
  return json({ ok: true });
}

export const datesRoutes = [
  { method: 'GET', path: '/api/projects/:id/dates', handler: getDates },
  { method: 'POST', path: '/api/projects/:id/dates', handler: addDate },
  { method: 'PUT', path: '/api/projects/:id/dates/post', handler: planPost },
  { method: 'PATCH', path: '/api/dates/:id', handler: changeDate },
  { method: 'DELETE', path: '/api/dates/:id', handler: removeDate },
];
