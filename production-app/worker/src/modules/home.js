// Someone's own dashboard (module 'my_dashboard'): what needs them, their next days, the projects they're on and the studios they're in.
// One read, made of what they can already open elsewhere. A Super Admin sees only their own here too; everyone else's is in Super Admin.
import { json, HttpError, parseJson, readJson, today } from '../lib.js';
import { requireUser, needModule, moduleOn } from '../access.js';
import { deliveryPlan, personState, SIGNED_STATUSES } from '../delivery.js';
import { teamNeeds, yourNeeds } from '../needs.js';
import { autoDates, dateNeeds } from '../dates.js';
import { cardOf } from './dates.js';
import { confirmFor, DEFAULT_DATA, onIt, sentCopy, sheetForPerson } from './production.js';
import { declineFor, shareFor } from './csplus.js';
import { callFor } from '../../../web/src/lib/callPlus.js';
import { waitingCount } from './entry.js';
import { activityNews } from './activity.js';
import { deletionsWaiting } from './deletion.js';
import { reportsOpen } from './safety.js';
import { deliveryDays } from './distribution.js';
import { moneyDays } from './obligations.js';
import { sendDays } from './sendout.js';
import { runsOf, unseenNews } from './festivals.js';
import { unkept } from './archive.js';

const MINE = `select x.id from projects x join studios s on s.id = x.studio_id where x.archived_at is null and s.archived_at is null
  and (x.studio_id in (select studio_id from studio_members where user_id = ?1) or x.id in (select project_id from people where user_id = ?1))`;
const RUN = ['owner', 'producer'];
const group = (rows, key) => rows.reduce((m, r) => m.set(r[key], [...(m.get(r[key]) ?? []), r]), new Map());
/** When one line of the sheet is called. Same sums as the sheet itself. */
const callOf = (p, data) => callFor({ id: p.person_id ?? p.id, offset: p.call_offset }, data, p.kind === 'crew' ? data.precalls?.[p.department || 'Crew'] || 0 : 0);

async function home({ env, actor }) {
  requireUser(actor); await needModule(env, 'my_dashboard');
  const all = (sql, ...more) => env.DB.prepare(sql).bind(actor.id, ...more).all().then((r) => r.results);
  const day = today(); const from = new Date(Date.parse(`${day}T00:00:00Z`) - 86400e3).toISOString().slice(0, 10); // their day can be behind the server's
  const [studios, projects, people, events, copies, rates, cards, spent, sheets, got, switches, own] = await Promise.all([
    all('select s.id, s.name, m.role from studio_members m join studios s on s.id = m.studio_id where m.user_id = ?1 and s.archived_at is null order by s.created_at'),
    all(`select x.*, s.name as studio_name, m.role from projects x join studios s on s.id = x.studio_id left join studio_members m on m.studio_id = s.id and m.user_id = ?1 where x.id in (${MINE}) order by x.created_at`),
    all(`select p.* from people p left join projects x on x.id = p.project_id left join studio_members m on m.studio_id = x.studio_id and m.user_id = ?1
      where p.project_id in (${MINE}) and (p.user_id = ?1 or m.role in ('owner', 'producer')) order by p.created_at desc`),
    all(`select project_id, kind, happened_on from project_events where project_id in (${MINE})`),
    all(`select d.* from deliveries d join people p on p.id = d.person_id where p.project_id in (${MINE}) order by d.id`),
    all('select r.person_id, r.version, r.accepted_version from deal_rates r join people p on p.id = r.person_id where p.user_id = ?1'),
    all(`select project_id, person_id, status from timecards where project_id in (${MINE}) and status in ('submitted', 'dept_approved', 'rejected')`),
    all(`select project_id, person_id, user_id, status from expenses where project_id in (${MINE}) and status in ('submitted', 'rejected')`),
    all(`select id, project_id, day_number, total_days, shoot_date, status, version, data from call_sheets where project_id in (${MINE}) and shoot_date >= ?2 order by shoot_date, day_number`, from),
    all(`select r.call_sheet_id, r.person_id, r.version, r.confirmed_at from call_sheet_recipients r where r.person_id = 'team:' || ?1 or r.person_id in (select id from people where user_id = ?1)`),
    all(`select project_id, module_id, enabled from project_modules where project_id in (${MINE})`),
    env.DB.prepare('select id from app_modules where enabled = 1').all().then((r) => new Set(r.results.map((m) => m.id))),
  ]);
  const off = new Set(switches.filter((s) => s.enabled !== 1).map((s) => `${s.project_id} ${s.module_id}`)); const on = (project, m) => own.has(m) && !off.has(`${project} ${m}`);
  const at = { people: group(people, 'project_id'), events: group(events, 'project_id'), copies: group(copies, 'person_id'), cards: group(cards, 'project_id'), spent: group(spent, 'project_id'), sheets: group(sheets, 'project_id'), got: group(got, 'call_sheet_id') };
  // Dates from the board, read only when a project they're on the team of has it on.
  const dated = new Set(projects.filter((x) => x.role && on(x.id, 'dates_board')).map((x) => x.id)); const some = (sql) => (dated.size ? all(sql) : []);
  const [cardRows, rights] = await Promise.all([some(`select * from date_cards where project_id in (${MINE}) and state <> 'done' and due is not null`), some(`select id, project_id, title, status, expires_on from cot_items where project_id in (${MINE}) and expires_on is not null`)]);
  const fest = projects.filter((x) => on(x.id, 'marketing') && on(x.id, 'festivals')).map((x) => x.id); const [runs, due, news, sends, money] = await Promise.all([runsOf(env, fest.filter((id) => dated.has(id))), deliveryDays(env, projects.filter((x) => dated.has(x.id) && x.role !== 'viewer' && on(x.id, 'distribution')).map((x) => x.id), projects.filter((x) => RUN.includes(x.role)).map((x) => x.id)), unseenNews(env, people.filter((p) => p.user_id === actor.id && fest.includes(p.project_id)).map((p) => p.id)), sendDays(env, projects.filter((x) => dated.has(x.id) && x.role !== 'viewer' && on(x.id, 'send_out')).map((x) => x.id)), moneyDays(env, projects.filter((x) => dated.has(x.id) && RUN.includes(x.role) && on(x.id, 'obligations')))]);
  const toKeep = new Set(await unkept(env, projects.filter((x) => RUN.includes(x.role) && on(x.id, 'archive')).map((x) => x.id)));
  const needs = []; const work = []; const days = []; const films = [];
  for (const x of projects) {
    const of = (k, id = x.id) => at[k].get(id) ?? []; const run = RUN.includes(x.role); const where = { projectId: x.id, project: x.title };
    const mine = of('people').filter((p) => p.user_id === actor.id); const plan = (p) => deliveryPlan(p, x, of('events'), of('copies', p.id), day);
    for (const p of mine) {
      const told = news.filter((n) => n.person_id === p.id); if (told.length) needs.push({ kind: 'festival', n: told.length, name: told[0].name, ...where, personId: p.id });
      const pl = plan(p); const state = personState(p, pl); const rate = rates.find((r) => r.person_id === p.id); const back = (list, m) => (on(x.id, m) ? list.filter((r) => r.person_id === p.id && r.status === 'rejected').length : 0);
      work.push({ id: p.id, ...where, kind: p.kind, role: p.role, ...state, delivery: pl });
      needs.push(...yourNeeds({ status: p.status, deliveries: of('copies', p.id), credit: parseJson(p.credit, {}), rate: on(x.id, 'rates') && rate ? { accepted: rate.accepted_version === rate.version } : null, cards: back(of('cards'), 'timecards'), receipts: back(of('spent'), 'expenses') }).map((n) => ({ ...n, ...where, personId: p.id })));
    }
    if (run) {
      const waiting = (list, m) => (on(x.id, m) ? list.filter((r) => r.status !== 'rejected').length : 0);
      const cast = on(x.id, 'cast') ? of('people').map((p) => ({ name: p.name, status: p.status, asked: Boolean(p.memo_comment), items: plan(p).items })) : [];
      needs.push(...teamNeeds({ people: cast, cards: waiting(of('cards'), 'timecards'), receipts: waiting(of('spent'), 'expenses') }).map((n) => ({ ...n, ...where })));
    }
    if (toKeep.has(x.id)) needs.push({ kind: 'archive', ...where });
    if (dated.has(x.id)) {
      const cards = [...cardRows.filter((d) => d.project_id === x.id).map(cardOf), ...autoDates({ project: x, dates: parseJson(x.dates, {}), events: of('events'), rights: on(x.id, 'cot') ? rights.filter((r) => r.project_id === x.id) : [], festivals: x.role === 'viewer' ? [] : runs.get(x.id) ?? [], delivery: due.get(x.id) ?? [], sends: sends.get(x.id) ?? [], money: money.get(x.id) ?? [], today: day })];
      needs.push(...dateNeeds({ cards, me: actor.id, run, today: day }).map((n) => ({ ...n, ...where })));
    }
    if (x.role && on(x.id, 'expenses')) { const n = of('spent').filter((r) => r.user_id === actor.id && !r.person_id && r.status === 'rejected').length; if (n) needs.push({ kind: 'receipt_back', n, ...where }); }
    if (on(x.id, 'calls')) for (const s of of('sheets')) {
      const sent = s.status === 'published'; const kept = sent ? await sentCopy(env, s) : null; const data = kept?.payload.data ?? { ...DEFAULT_DATA, ...parseJson(s.data, {}) }; if (!on(x.id, 'cs_plus')) delete data.more;
      const rows = sent ? of('got', s.id).filter((r) => (kept ? onIt(kept.payload, r.person_id) : r.version === s.version)) : [];   // what went out, not what's being changed
      // A sheet that hasn't gone out yet is the team's own business.
      const lines = mine.filter((p) => SIGNED_STATUSES.includes(p.status) && rows.some((r) => r.person_id === p.id)); if (!lines.length && !x.role) continue;
      const first = [...lines].sort((a, b) => callOf(a, data) - callOf(b, data))[0]; const mineRows = rows.filter((r) => (first ? r.person_id !== `team:${actor.id}` : true));
      days.push({ id: s.id, ...where, day: s.day_number, total: s.total_days, date: kept?.payload.sheet.date ?? s.shoot_date, sent, call: sent ? (first ? callOf(first, data) : data.general) : null, as: first?.role ?? '', yours: Boolean(first), wrap: sent ? data.wrap : null, location: data.hidden?.includes('locations') ? '' : data.location,
        opens: mineRows.length > 0, confirmed: on(x.id, 'cs_confirm') && mineRows.length ? mineRows.every((r) => r.confirmed_at) : null });
    }
    // Cast and crew see when they're shooting once they've signed; the rest of the schedule is the studio's.
    const dates = parseJson(x.dates, {}); const signed = mine.some((p) => SIGNED_STATUSES.includes(p.status));
    if (x.role) films.push({ id: x.id, title: x.title, type: x.type, status: x.status, studioId: x.studio_id, created_at: x.created_at, dates, settings: { delivery: parseJson(x.settings, {}).delivery } });
    else if (signed && dates.shootStart) films.push({ id: x.id, title: x.title, studioId: null, dates: { shootStart: dates.shootStart, shootEnd: dates.shootEnd } });
  }
  days.sort((a, b) => (a.date === b.date ? (a.call ?? 0) - (b.call ?? 0) : a.date < b.date ? -1 : 1));
  if (actor.role === 'super_admin') { for (const [kind, n] of [['access', await waitingCount(env)], ['deletions', await deletionsWaiting(env)], ['reports', await reportsOpen(env)]]) if (n) needs.unshift({ kind, n }); const news = await activityNews(env, actor); if (news?.n) needs.push({ kind: 'news', n: news.n, latest: news.latest }); }
  return json({ needs, days, work, studios: studios.map((s) => ({ ...s, projects: films.filter((f) => f.studioId === s.id).map(({ id, title }) => ({ id, title })) })), projects: films });
}

/** Their own copy of a call sheet, opened from the dashboard. The same page as the link they were sent, for the version that was sent. */
async function myRows(env, actor, id) {
  requireUser(actor); await needModule(env, 'my_dashboard');
  const sheet = await env.DB.prepare('select c.* from call_sheets c join projects x on x.id = c.project_id where c.id = ?1 and x.archived_at is null').bind(id).first(); const no = () => new HttpError(404, 'not_found', 'That call sheet isn\'t one of yours.');
  if (!sheet || sheet.status !== 'published') throw no(); await needModule(env, 'calls', sheet.project_id);
  const all = (await env.DB.prepare(`select r.*, p.status as person_status, p.kind, p.department, p.call_offset from call_sheet_recipients r left join people p on p.id = r.person_id join projects x on x.id = ?3
    where r.call_sheet_id = ?1 and (p.user_id = ?2 or (r.person_id = 'team:' || ?2 and exists (select 1 from studio_members m where m.studio_id = x.studio_id and m.user_id = ?2)))`).bind(id, actor.id, sheet.project_id).all()).results;
  const kept = await sentCopy(env, sheet); const rows = all.filter((r) => (kept ? onIt(kept.payload, r.person_id) : r.version === sheet.version)); const data = kept?.payload.data ?? { ...DEFAULT_DATA, ...parseJson(sheet.data, {}) }; if (!(await moduleOn(env, 'cs_plus', sheet.project_id))) delete data.more;
  const lines = rows.filter((r) => r.kind && SIGNED_STATUSES.includes(r.person_status)).sort((a, b) => callOf(a, data) - callOf(b, data)); const mine = lines.length ? lines : rows.filter((r) => !r.kind);
  if (!mine.length) throw no();
  return { sheet, mine };
}
async function myCall({ env, actor, params }) {
  const { sheet, mine } = await myRows(env, actor, params.id);
  return json(await sheetForPerson(env, sheet, mine[0]));
}
async function confirmMyCall({ env, actor, params }) {
  const { sheet, mine } = await myRows(env, actor, params.id);
  if (!(await moduleOn(env, 'cs_confirm', sheet.project_id))) throw new HttpError(403, 'module_off', 'Confirmations are switched off for this project.');
  for (const r of mine) await confirmFor(env, sheet.id, r.person_id);
  return json({ ok: true });
}
async function mineWithMore(env, actor, id) { const got = await myRows(env, actor, id); await needModule(env, 'cs_plus', got.sheet.project_id); return got; }
async function declineMyCall({ env, request, actor, params }) { const { sheet, mine } = await mineWithMore(env, actor, params.id); return json(await declineFor(env, sheet, mine[0], (await readJson(request)).reason)); }
async function shareMyContact({ env, request, actor, params }) { const { mine } = await mineWithMore(env, actor, params.id); return json(await shareFor(env, mine[0], Boolean((await readJson(request)).share))); }

export const homeRoutes = [
  { method: 'GET', path: '/api/me/home', handler: home },
  { method: 'GET', path: '/api/me/calls/:id', handler: myCall },
  { method: 'POST', path: '/api/me/calls/:id/confirm', handler: confirmMyCall },
  { method: 'POST', path: '/api/me/calls/:id/answer', handler: declineMyCall },
  { method: 'POST', path: '/api/me/calls/:id/contact', handler: shareMyContact },
];
