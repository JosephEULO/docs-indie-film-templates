// Studios, their teams, projects and the "Set up your project" wizard.
import { json, readJson, HttpError, newId, cleanText, cleanEmail, EMAIL_RE, parseJson } from '../lib.js';
import { requireUser, needStudio, needProject, logStatement, log, ROLE_RANK, moduleOn } from '../access.js';
import { queueMail, flushOutbox, appLink } from '../mail.js';
import { studioEntry } from './entry.js';
import { deliverySetting } from '../delivery.js';
import { refuseIfBlocked } from './safety.js';

const PROJECT_TYPES = ['Feature', 'Short', 'Series', 'Documentary', 'Music video', 'Other'];
const PHASES = ['Development', 'Pre-production', 'Production', 'Post', 'Delivery'];

async function listStudios({ env, actor }) {
  requireUser(actor);
  const mine = (await env.DB.prepare(
    `select s.id, s.name, s.owner_id, m.role, u.name as owner_name, (select count(*) from projects p where p.studio_id = s.id and p.archived_at is null) as project_count
     from studio_members m join studios s on s.id = m.studio_id join users u on u.id = s.owner_id
     where m.user_id = ?1 and s.archived_at is null order by s.created_at`,
  ).bind(actor.id).all()).results;
  let others = [];
  if (actor.role === 'super_admin') {
    others = (await env.DB.prepare(
      `select s.id, s.name, s.owner_id, 'admin' as role, u.name as owner_name, (select count(*) from projects p where p.studio_id = s.id and p.archived_at is null) as project_count
       from studios s join users u on u.id = s.owner_id
       where s.archived_at is null and not exists (select 1 from studio_members m where m.studio_id = s.id and m.user_id = ?1) order by s.created_at`,
    ).bind(actor.id).all()).results;
  }
  return json({ studios: [...mine, ...others] });
}

async function createStudio({ env, request, actor }) {
  requireUser(actor);
  const entry = await studioEntry(env, actor);
  if (!entry.open && entry.inviteOnly) throw new HttpError(403, 'invite_only', 'Starting a studio is by invitation right now. You can request access.');
  if (!entry.open) throw new HttpError(402, 'needs_access', 'Creating studios is included with Collective membership, or with paid access.');
  const name = cleanText((await readJson(request)).name, 80);
  if (name.length < 2) return json({ error: 'Give the studio a name.' }, 400);
  const id = newId();
  await env.DB.batch([
    env.DB.prepare('insert into studios (id, name, owner_id) values (?1, ?2, ?3)').bind(id, name, actor.id),
    env.DB.prepare(`insert into studio_members (studio_id, user_id, role, title) values (?1, ?2, 'owner', 'Owner')`).bind(id, actor.id),
    logStatement(env, { actor, studioId: id, action: 'studio_created', detail: { name } }),
  ]);
  return json({ id });
}

async function getStudio({ env, actor, params }) {
  const { studio, role, asAdmin } = await needStudio(env, actor, params.id);
  const team = (await env.DB.prepare(
    `select m.user_id, m.role, m.title, u.name, u.email, u.source from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 order by m.added_at`,
  ).bind(studio.id).all()).results;
  const invites = ROLE_RANK[role] >= ROLE_RANK.producer || asAdmin
    ? (await env.DB.prepare('select email, role, title, created_at from studio_invites where studio_id = ?1').bind(studio.id).all()).results : [];
  const projects = (await env.DB.prepare(
    `select p.id, p.title, p.type, p.status, p.phases, (select count(*) from people x where x.project_id = p.id) as people
     from projects p where p.studio_id = ?1 and p.archived_at is null order by p.created_at`,
  ).bind(studio.id).all()).results.map((p) => ({ ...p, phases: parseJson(p.phases, []) }));
  const owner = await env.DB.prepare('select name from users where id = ?1').bind(studio.owner_id).first();
  const apps = { pages: await moduleOn(env, 'pages'), story_dept: await moduleOn(env, 'story_dept'), studio_list: await moduleOn(env, 'studio_list'), archive: await moduleOn(env, 'archive'), log: (asAdmin || role === 'owner') && await moduleOn(env, 'activity_log') };
  return json({ studio: { id: studio.id, name: studio.name, ownerName: owner?.name ?? '' }, role, asAdmin, team, invites, projects, apps, modules: await moduleList(env, null) });
}

async function addTeammate({ env, request, actor, params }) {
  const { studio, asAdmin } = await needStudio(env, actor, params.id, 'producer');
  const b = await readJson(request);
  const email = cleanEmail(b.email);
  const role = ['producer', 'editor', 'viewer'].includes(b.role) ? b.role : 'editor';
  const title = cleanText(b.title, 60);
  if (!EMAIL_RE.test(email)) return json({ error: 'Enter the teammate\'s email address.' }, 400);
  await refuseIfBlocked(env, actor, email);
  const user = await env.DB.prepare('select id from users where email = ?1').bind(email).first();
  const stmts = [];
  if (user) stmts.push(env.DB.prepare('insert into studio_members (studio_id, user_id, role, title) values (?1, ?2, ?3, ?4) on conflict do update set role = excluded.role, title = excluded.title')
    .bind(studio.id, user.id, role, title));
  else stmts.push(env.DB.prepare('insert into studio_invites (studio_id, email, role, title, invited_by) values (?1, ?2, ?3, ?4, ?5) on conflict do update set role = excluded.role, title = excluded.title')
    .bind(studio.id, email, role, title, actor.id));
  stmts.push(logStatement(env, { actor, studioId: studio.id, action: asAdmin ? 'admin_added_teammate' : 'teammate_added', detail: { email, role } }));
  await env.DB.batch(stmts);
  await queueMail(env, { to: email, kind: 'team_invite', subject: `${actor.name} added you to ${studio.name}`,
    body: `${actor.name} added you to the studio "${studio.name}" on IFC Production Workflow.\n\nSign in with this email address to see it: ${appLink(env, '/signin')}` });
  await flushOutbox(env, 5);
  return json({ ok: true, joined: Boolean(user) });
}

async function removeTeammate({ env, actor, params }) {
  const { studio, asAdmin } = await needStudio(env, actor, params.id, 'owner');
  if (params.userId === studio.owner_id) return json({ error: 'The owner can\'t be removed.' }, 400);
  await env.DB.batch([
    env.DB.prepare('delete from studio_members where studio_id = ?1 and user_id = ?2').bind(studio.id, params.userId),
    logStatement(env, { actor, studioId: studio.id, action: asAdmin ? 'admin_removed_teammate' : 'teammate_removed', detail: { userId: params.userId } }),
  ]);
  return json({ ok: true });
}

async function removeInvite({ env, actor, params, url }) {
  const { studio } = await needStudio(env, actor, params.id, 'producer');
  await env.DB.prepare('delete from studio_invites where studio_id = ?1 and email = ?2').bind(studio.id, cleanEmail(url.searchParams.get('email'))).run();
  return json({ ok: true });
}

/** What it takes to make a project: its id and the statements to run. The wizard and the Story Department share it. */
export function newProject(env, { studio, actor, asAdmin, title, b = {} }) {
  const type = PROJECT_TYPES.includes(b.type) ? b.type : 'Other';
  const phases = (Array.isArray(b.phases) ? b.phases : [0, 1, 2, 3, 4]).filter((n) => Number.isInteger(n) && n >= 0 && n < 5);
  const status = PHASES[Math.min(...(phases.length ? phases : [0]))];
  const settings = {
    signing: b.settings?.signing === 'docusign' ? 'docusign' : 'in_app',
    agreements: { actor: b.settings?.agreements?.actor !== false, crew: b.settings?.agreements?.crew !== false },
    delivery: {
      actor: { scenesOn: true, scenesDays: 14, fullTrigger: 'picture_lock', fullDays: 30, extensionDays: 30 },
      crew: { scenesOn: false, scenesDays: 14, fullTrigger: 'festival_or_release', fullDays: 60, extensionDays: 30 },
    },
  };
  const dates = {};
  for (const k of ['prep', 'shootStart', 'shootEnd', 'lock', 'release']) if (/^\d{4}-\d{2}-\d{2}$/.test(b.dates?.[k] ?? '')) dates[k] = b.dates[k];
  const id = newId();
  const stmts = [
    env.DB.prepare('insert into projects (id, studio_id, title, type, phases, status, settings, dates, created_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)')
      .bind(id, studio.id, title, type, JSON.stringify(phases), status, JSON.stringify(settings), JSON.stringify(dates), actor.id),
    logStatement(env, { actor, studioId: studio.id, projectId: id, action: asAdmin ? 'admin_created_project' : 'project_created', detail: { title } }),
  ];
  const mods = b.modules && typeof b.modules === 'object' ? b.modules : {};
  for (const [m, on] of Object.entries(mods)) {
    if (/^[a-z_]{2,20}$/.test(m)) stmts.push(env.DB.prepare('insert or ignore into project_modules (project_id, module_id, enabled) select ?1, id, ?3 from app_modules where id = ?2').bind(id, m, on ? 1 : 0));
  }
  return { id, stmts };
}

/** The "Set up your project" wizard's final step. */
async function createProject({ env, request, actor, params }) {
  const { studio, asAdmin } = await needStudio(env, actor, params.id, 'editor');
  const b = await readJson(request);
  const title = cleanText(b.title, 120);
  if (title.length < 1) return json({ error: 'Give the project a title.' }, 400);
  const { id, stmts } = newProject(env, { studio, actor, asAdmin, title, b });
  await env.DB.batch(stmts);
  return json({ id });
}

async function moduleList(env, projectId) {
  return (await env.DB.prepare(
    `select a.id, a.label, a.phase, a.enabled as app_enabled, pm.enabled as project_enabled from app_modules a
     left join project_modules pm on pm.module_id = a.id and pm.project_id = ?1 where a.id not in ('invite_only', 'my_dashboard', 'activity_log') order by case a.phase when 'core' then 0 when 'mvp' then 1 when 'service' then 2 when 'phase2' then 3 else 4 end, a.rowid`,
  ).bind(projectId).all()).results.map((m) => ({ id: m.id, label: m.label, phase: m.phase, appOn: m.app_enabled === 1,
    on: m.app_enabled === 1 && (m.project_enabled === null ? true : m.project_enabled === 1) }));
}

async function getProject({ env, actor, params }) {
  const { project, role, asAdmin, studio } = await needProject(env, actor, params.id);
  return json({
    project: { ...project, phases: parseJson(project.phases, []), settings: parseJson(project.settings, {}), dates: parseJson(project.dates, {}) },
    studio: { id: studio.id, name: studio.name }, role, asAdmin, modules: await moduleList(env, project.id),
  });
}

async function updateProject({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  const b = await readJson(request);
  const settings = parseJson(project.settings, {});
  const dates = parseJson(project.dates, {});
  if (b.settings?.delivery) {
    for (const k of ['actor', 'crew']) {
      const d = b.settings.delivery[k];
      if (d) settings.delivery[k] = { ...settings.delivery[k], ...cleanDelivery(d) };
    }
  }
  if (b.settings?.signing) settings.signing = b.settings.signing === 'docusign' ? 'docusign' : 'in_app';
  if (b.dates) for (const k of ['prep', 'shootStart', 'shootEnd', 'lock', 'release']) {
    if (b.dates[k] === '' || b.dates[k] === null) delete dates[k];
    else if (/^\d{4}-\d{2}-\d{2}$/.test(b.dates[k] ?? '')) dates[k] = b.dates[k];
  }
  const title = b.title ? cleanText(b.title, 120) : project.title;
  const status = PHASES.includes(b.status) ? b.status : project.status;
  const type = PROJECT_TYPES.includes(b.type) ? b.type : project.type;
  // Someone whose deal memo has gone out keeps the delivery terms it shows, so what they had is written on their own card first.
  const pinned = b.settings?.delivery ? (await env.DB.prepare("select id, kind, delivery from people where project_id = ?1 and status not in ('Invited', 'Profile complete')").bind(project.id).all()).results : [];
  await env.DB.batch([
    ...pinned.map((p) => env.DB.prepare('update people set delivery = ?2 where id = ?1').bind(p.id, JSON.stringify(deliverySetting(p, project)))),
    env.DB.prepare('update projects set title = ?2, status = ?3, settings = ?4, dates = ?5, type = ?6 where id = ?1').bind(project.id, title, status, JSON.stringify(settings), JSON.stringify(dates), type),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_edited_project' : 'project_edited', detail: Object.keys(b) }),
  ]);
  return json({ ok: true });
}

export const TRIGGERS = ['scene_cut', 'picture_lock', 'festival', 'release', 'festival_or_release', 'fixed_date'];
export function cleanDelivery(d) {
  const out = {};
  if ('scenesOn' in d) out.scenesOn = Boolean(d.scenesOn);
  for (const k of ['scenesDays', 'fullDays', 'extensionDays']) if (k in d) out[k] = Math.max(0, Math.min(3650, Math.round(Number(d[k]) || 0)));
  if (TRIGGERS.includes(d.fullTrigger)) out.fullTrigger = d.fullTrigger;
  for (const k of ['fixedDate', 'backstop']) if (k in d) out[k] = /^\d{4}-\d{2}-\d{2}$/.test(d[k] ?? '') ? d[k] : null;
  return out;
}

async function setProjectModule({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'producer');
  const b = await readJson(request);
  const m = await env.DB.prepare('select id, phase from app_modules where id = ?1').bind(b.module).first();
  if (!m || m.phase === 'core' || m.id === 'invite_only') return json({ error: 'That module can\'t be switched here.' }, 400);
  await env.DB.batch([
    env.DB.prepare('insert into project_modules (project_id, module_id, enabled) values (?1, ?2, ?3) on conflict do update set enabled = excluded.enabled').bind(project.id, m.id, b.enabled ? 1 : 0),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: asAdmin ? 'admin_switched_module' : 'module_switched', detail: { module: m.id, enabled: Boolean(b.enabled) } }),
  ]);
  return json({ ok: true, modules: await moduleList(env, project.id) });
}

async function projectActivity({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id, 'producer');
  const rows = (await env.DB.prepare(
    `select a.id, a.actor_id, a.studio_id, a.action, a.detail, a.at, u.name as actor_name from activity_log a left join users u on u.id = a.actor_id where a.project_id = ?1 order by a.id desc limit 100`,
  ).bind(project.id).all()).results;
  return json({ activity: rows.map((r) => ({ ...r, detail: parseJson(r.detail, {}) })) });
}

export const studioRoutes = [
  { method: 'GET', path: '/api/studios', handler: listStudios },
  { method: 'POST', path: '/api/studios', handler: createStudio },
  { method: 'GET', path: '/api/studios/:id', handler: getStudio },
  { method: 'POST', path: '/api/studios/:id/team', handler: addTeammate },
  { method: 'DELETE', path: '/api/studios/:id/team/:userId', handler: removeTeammate },
  { method: 'DELETE', path: '/api/studios/:id/invites', handler: removeInvite },
  { method: 'POST', path: '/api/studios/:id/projects', handler: createProject },
  { method: 'GET', path: '/api/projects/:id', handler: getProject },
  { method: 'PATCH', path: '/api/projects/:id', handler: updateProject },
  { method: 'PUT', path: '/api/projects/:id/modules', handler: setProjectModule },
  { method: 'GET', path: '/api/projects/:id/activity', handler: projectActivity },
];
