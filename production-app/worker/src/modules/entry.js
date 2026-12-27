// Invite only: who may start a studio while the app isn't open to everyone, and asking for access.
// While the switch (invite_only) is on, only these people can start a studio:
//   - Super Admins
//   - Collective members whose level on the community site is in OPEN_LEVELS, read each time they sign in there
//   - people a Super Admin let in
// Anything unknown (no level, an old level, missing tables, no switch row) counts as closed.
// People invited to a studio team or as cast and crew sign in and work as before; this never touches existing studios.
import { json, readJson, HttpError, nowIso, sha256Hex, underLimit, cleanEmail, cleanText, EMAIL_RE } from '../lib.js';
import { requireUser, canCreateStudios, logStatement } from '../access.js';

export const OPEN_LEVELS = ['studio'];
const LEVEL_DAYS = 30; // as long as a session: after that the member signs in again and the level is read again

export async function inviteOnly(env) {
  const row = await env.DB.prepare(`select enabled from app_modules where id = 'invite_only'`).first();
  return row ? row.enabled === 1 : true;
}

/** Their access row, or null. Before migration 0007 has run there is no table: nobody has access. */
async function accessRow(env, userId) {
  try { return await env.DB.prepare('select * from member_access where user_id = ?1').bind(userId).first(); } catch { return null; }
}

/** { open: may start a studio, inviteOnly, requestedAt } for the signed-in person. */
export async function studioEntry(env, actor) {
  if (!actor) return { open: false, inviteOnly: true, requestedAt: null };
  if (!(await inviteOnly(env))) return { open: canCreateStudios(actor), inviteOnly: false, requestedAt: null };
  if (actor.role === 'super_admin') return { open: true, inviteOnly: true, requestedAt: null };
  const a = await accessRow(env, actor.id);
  const levelOpen = Boolean(a && OPEN_LEVELS.includes(a.level) && a.level_checked_at > nowIso(-LEVEL_DAYS * 86400e3));
  return { open: Boolean(a?.granted_at) || levelOpen, inviteOnly: true, requestedAt: a?.requested_at ?? null };
}

/** At a Collective sign-in: keeps the level the community site just reported, or clears it when it reported none. */
export async function rememberLevel(env, userId, level) {
  const clean = typeof level === 'string' && /^[a-z_]{2,40}$/.test(level) ? level : null;
  try {
    await env.DB.prepare(`insert into member_access (user_id, level, level_checked_at) values (?1, ?2, ?3)
      on conflict (user_id) do update set level = excluded.level, level_checked_at = excluded.level_checked_at`).bind(userId, clean, nowIso()).run();
  } catch (e) { console.log(JSON.stringify({ where: 'rememberLevel', error: String(e?.message || e).slice(0, 200) })); }
}

const grantStatement = (env, userId, by) => env.DB.prepare(`insert into member_access (user_id, granted_at, granted_by) values (?1, ?2, ?3)
  on conflict (user_id) do update set granted_at = excluded.granted_at, granted_by = excluded.granted_by, requested_at = null, request_note = ''`).bind(userId, nowIso(), by);

/** Someone a Super Admin invited by email gets their access when they first sign in with that address. */
export async function claimAccessInvite(env, user) {
  try {
    const inv = await env.DB.prepare('select * from access_invites where email = ?1').bind(user.email).first();
    if (!inv) return;
    await env.DB.batch([grantStatement(env, user.id, inv.invited_by), env.DB.prepare('delete from access_invites where email = ?1').bind(user.email)]);
  } catch (e) { console.log(JSON.stringify({ where: 'claimAccessInvite', error: String(e?.message || e).slice(0, 200) })); }
}

async function requestAccess({ env, request, actor }) {
  requireUser(actor);
  const entry = await studioEntry(env, actor);
  if (entry.open) return json({ ok: true, open: true });
  if (!entry.inviteOnly) throw new HttpError(400, 'not_needed', 'Access requests are closed right now.');
  const note = cleanText((await readJson(request)).note, 500);
  if (!(await underLimit(env, 'access_request', await sha256Hex(actor.id), 5, 10))) throw new HttpError(429, 'slow_down', 'You\'ve asked a few times already. Try again later.');
  const at = nowIso();
  await env.DB.batch([
    env.DB.prepare(`insert into member_access (user_id, requested_at, request_note) values (?1, ?2, ?3)
      on conflict (user_id) do update set requested_at = coalesce(member_access.requested_at, excluded.requested_at), request_note = excluded.request_note`).bind(actor.id, at, note),
    ...(entry.requestedAt ? [] : [logStatement(env, { actor, action: 'access_requested' })]),
  ]);
  return json({ ok: true, requestedAt: entry.requestedAt ?? at });
}

function needAdmin(actor) {
  requireUser(actor);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'not_allowed', 'Only Super Admins can open this.');
}

/** How many people are waiting for an answer (the count beside Super Admin). */
export async function waitingCount(env) {
  try { return (await env.DB.prepare('select count(*) as n from member_access where requested_at is not null').first())?.n ?? 0; } catch { return 0; }
}

async function adminList({ env, actor }) {
  needAdmin(actor);
  const cols = 'u.id, u.name, u.email, u.source, a.level, a.requested_at, a.request_note, a.granted_at';
  const [waiting, letIn, invited] = await Promise.all([
    env.DB.prepare(`select ${cols} from member_access a join users u on u.id = a.user_id where a.requested_at is not null order by a.requested_at limit 500`).all(),
    env.DB.prepare(`select ${cols} from member_access a join users u on u.id = a.user_id where a.granted_at is not null order by a.granted_at desc limit 500`).all(),
    env.DB.prepare('select email, created_at from access_invites order by created_at desc limit 500').all(),
  ]);
  return json({ inviteOnly: await inviteOnly(env), waiting: waiting.results, letIn: letIn.results, invited: invited.results });
}

/** Invite by email: straight in when they already have an account here, otherwise at their first sign-in. */
async function adminInvite({ env, request, actor }) {
  needAdmin(actor);
  const email = cleanEmail((await readJson(request)).email);
  if (email.length > 254 || !EMAIL_RE.test(email)) return json({ error: 'Enter a full email address.' }, 400);
  const user = await env.DB.prepare('select id from users where email = ?1').bind(email).first();
  await env.DB.batch([
    user ? grantStatement(env, user.id, actor.id) : env.DB.prepare('insert or ignore into access_invites (email, invited_by) values (?1, ?2)').bind(email, actor.id),
    logStatement(env, { actor, action: 'admin_access_invited', detail: { person: email } }),
  ]);
  return json({ ok: true, joined: Boolean(user) });
}

async function adminCancelInvite({ env, actor, url }) {
  needAdmin(actor);
  const email = cleanEmail(url.searchParams.get('email'));
  await env.DB.batch([
    env.DB.prepare('delete from access_invites where email = ?1').bind(email),
    logStatement(env, { actor, action: 'admin_access_invite_cancelled', detail: { person: email } }),
  ]);
  return json({ ok: true });
}

/** let_in: answers a request with access. dismiss: clears the request (they can ask again). remove: takes access back; their studios stay. */
async function adminDecide({ env, request, actor, params }) {
  needAdmin(actor);
  const { action } = await readJson(request);
  const u = await env.DB.prepare('select id, email from users where id = ?1').bind(params.id).first();
  if (!u) return json({ error: 'No such user.' }, 404);
  const stmt = action === 'let_in' ? grantStatement(env, u.id, actor.id)
    : action === 'dismiss' ? env.DB.prepare(`update member_access set requested_at = null, request_note = '' where user_id = ?1`).bind(u.id)
      : action === 'remove' ? env.DB.prepare('update member_access set granted_at = null, granted_by = null where user_id = ?1').bind(u.id) : null;
  if (!stmt) return json({ error: 'Choose what to do.' }, 400);
  await env.DB.batch([stmt, logStatement(env, { actor, action: `admin_access_${action}`, detail: { person: u.email } })]);
  return json({ ok: true });
}

export const entryRoutes = [
  { method: 'POST', path: '/api/access/request', handler: requestAccess },
  { method: 'GET', path: '/api/admin/access', handler: adminList },
  { method: 'POST', path: '/api/admin/access/invites', handler: adminInvite },
  { method: 'DELETE', path: '/api/admin/access/invites', handler: adminCancelInvite },
  { method: 'PUT', path: '/api/admin/access/:id', handler: adminDecide },
];
