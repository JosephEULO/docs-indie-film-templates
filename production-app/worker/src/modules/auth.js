// Sign-in. Two ways in, no passwords:
// 1. Collective members sign in on the community site (emailed code, Google or Facebook). The app gets the member's
//    community session token once, asks the community who it belongs to, then forgets it and makes its own session.
// 2. Everyone else (paid non-members, invited cast and crew) signs in with a six-digit code emailed by this app.
import { json, readJson, HttpError, nowIso, newId, sha256Hex, keyedHash, randomToken, sixDigitCode, authSecret, clientIp,
  underLimit, EMAIL_RE, cleanEmail, cleanText } from '../lib.js';
import { moduleOn } from '../access.js';
import { studioEntry, inviteOnly, rememberLevel, claimAccessInvite, waitingCount } from './entry.js';
import { queueMail, flushOutbox, emailReady } from '../mail.js';
import { profileState } from './studiolist.js';
import { activityNews } from './activity.js';
import { deletionsWaiting } from './deletion.js';
import { reportsOpen } from './safety.js';

const SESSION_DAYS = 30, CODE_MINUTES = 10, CODE_TRIES = 5;

export async function resolveActor(env, request) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!token || token.length < 20) return null;
  const row = await env.DB.prepare(
    `select u.* from sessions s join users u on u.id = s.user_id where s.token_hash = ?1 and s.expires_at > ?2`,
  ).bind(await sha256Hex(token), nowIso()).first();
  return row || null;
}

const superAdminEmails = (env) => String(env.SUPER_ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);

async function createSession(env, userId) {
  const token = randomToken(32);
  await env.DB.batch([
    env.DB.prepare('insert into sessions (token_hash, user_id, expires_at) values (?1, ?2, ?3)').bind(await sha256Hex(token), userId, nowIso(SESSION_DAYS * 86400e3)),
    env.DB.prepare('update users set last_seen_at = ?2 where id = ?1').bind(userId, nowIso()),
    env.DB.prepare('delete from sessions where expires_at < ?1').bind(nowIso()),
  ]);
  return token;
}

/** Teammates invited by email before they had an account join their studios at first sign-in. */
async function claimInvites(env, user) {
  await claimAccessInvite(env, user);
  const invites = (await env.DB.prepare('select * from studio_invites where email = ?1').bind(user.email).all()).results;
  if (!invites.length) return;
  await env.DB.batch([
    ...invites.map((i) => env.DB.prepare('insert or ignore into studio_members (studio_id, user_id, role, title) values (?1, ?2, ?3, ?4)').bind(i.studio_id, user.id, i.role, i.title)),
    env.DB.prepare('delete from studio_invites where email = ?1').bind(user.email),
  ]);
}

async function startEmail({ env, request }) {
  const secret = authSecret(env);
  const b = await readJson(request);
  const email = cleanEmail(b.email);
  if (email.length > 254 || !EMAIL_RE.test(email)) return json({ result: 'invalid', message: 'Enter a full email address.' }, 400);
  if (!(await underLimit(env, 'code_ip', await keyedHash(secret, 'ip', clientIp(request)), 10))) return json({ result: 'slow_down', message: 'Too many codes from here. Wait an hour and try again.' }, 429);
  if (!(await underLimit(env, 'code_email', await keyedHash(secret, 'email', email), 5, 10))) return json({ result: 'slow_down', message: 'Too many codes for this address. Wait an hour and try again.' }, 429);
  const code = sixDigitCode();
  await env.DB.batch([
    env.DB.prepare('update email_codes set expires_at = ?2 where email = ?1 and used_at is null and expires_at > ?2').bind(email, nowIso()),
    env.DB.prepare('insert into email_codes (email, code_hash, expires_at) values (?1, ?2, ?3)').bind(email, await keyedHash(secret, 'code', email, code), nowIso(CODE_MINUTES * 60e3)),
  ]);
  await queueMail(env, { to: email, kind: 'sign_in', subject: `${code} is your sign-in code`,
    body: `Your IFC Production Workflow sign-in code is ${code}.\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.` });
  await flushOutbox(env, 5);
  const out = { result: 'sent' };
  // Local testing only: shows the code on screen because no email is sent. Never set on a live Worker.
  if (env.DEV_SHOW_CODES === '1') out.devCode = code;
  else if (!(await emailReady(env))) out.warning = 'email_off';
  return json(out);
}

async function verifyEmail({ env, request }) {
  const secret = authSecret(env);
  const b = await readJson(request);
  const email = cleanEmail(b.email);
  const code = String(b.code ?? '').replace(/\s+/g, '');
  if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) return json({ result: 'invalid', message: 'Enter the six-digit code.' }, 400);
  if (!(await underLimit(env, 'verify_ip', await keyedHash(secret, 'ip', clientIp(request)), 30))) return json({ result: 'slow_down', message: 'Too many tries. Wait an hour and try again.' }, 429);
  const now = nowIso();
  const row = await env.DB.prepare(
    `update email_codes set attempts = attempts + 1, used_at = case when code_hash = ?2 then ?3 else null end
     where id = (select id from email_codes where email = ?1 and used_at is null and expires_at > ?3 and attempts < ?4 order by id desc limit 1)
     returning used_at, attempts`,
  ).bind(email, await keyedHash(secret, 'code', email, code), now, CODE_TRIES).first();
  if (!row) return json({ result: 'expired', message: 'That code has expired. Ask for a new one.' }, 400);
  if (!row.used_at) return json({ result: 'wrong_code', message: `That code isn't right. ${Math.max(0, CODE_TRIES - row.attempts)} tries left.` }, 400);

  let user = await env.DB.prepare('select * from users where email = ?1').bind(email).first();
  if (!user) {
    const id = newId();
    const name = cleanText(b.name, 80) || email.split('@')[0];
    const role = superAdminEmails(env).includes(email) ? 'super_admin' : 'user';
    await env.DB.prepare('insert into users (id, email, name, source, role) values (?1, ?2, ?3, ?4, ?5)').bind(id, email, name, 'guest', role).run();
    user = await env.DB.prepare('select * from users where id = ?1').bind(id).first();
  }
  await claimInvites(env, user);
  return json({ result: 'ok', token: await createSession(env, user.id) });
}

/** A Collective member signed in on the community site; the browser hands us that site's session token once. */
async function communitySignIn({ env, request }) {
  const base = String(env.COMMUNITY_API_URL || '').replace(/\/$/, '');
  if (!base) throw new HttpError(503, 'community_not_set_up', 'Collective sign-in is not connected yet.');
  const b = await readJson(request);
  const token = String(b.token ?? '');
  if (token.length < 20 || token.length > 200) return json({ result: 'invalid' }, 400);
  const ask = (path) => fetch(base + path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  const [vr, ar] = await Promise.all([ask('/viewer'), ask('/account')]);
  if (!vr.ok || !ar.ok) return json({ result: 'not_member', message: 'The Collective could not confirm that sign-in. Try again.' }, 401);
  const viewer = await vr.json().catch(() => ({}));
  const account = await ar.json().catch(() => ({}));
  const p = viewer?.profile;
  const email = cleanEmail(account?.email);
  if (!p?.id || p.deleted_at || p.trashed_at || !EMAIL_RE.test(email) || account.userId !== p.id) {
    return json({ result: 'not_member', message: 'That Collective account can\'t be used here.' }, 401);
  }
  // Studio keeps its own session, not the Collective's: that one-time session is signed out on the Collective right away.
  await fetch(base + '/auth/sign-out', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  const name = cleanText(p.display_name, 80) || email.split('@')[0];
  const role = p.platform_role === 'super_admin' || superAdminEmails(env).includes(email) ? 'super_admin' : 'user';
  let user = await env.DB.prepare('select * from users where community_id = ?1 or email = ?2 order by community_id is null limit 1').bind(p.id, email).first();
  if (user) {
    await env.DB.prepare(`update users set community_id = ?2, source = 'community', name = ?3, email = ?4,
      role = case when role = 'super_admin' or ?5 = 'super_admin' then 'super_admin' else 'user' end where id = ?1`).bind(user.id, p.id, name, email, role).run();
  } else {
    const id = newId();
    await env.DB.prepare('insert into users (id, email, name, source, community_id, role) values (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, email, name, 'community', p.id, role).run();
    user = { id };
  }
  user = await env.DB.prepare('select * from users where id = ?1').bind(user.id).first();
  await rememberLevel(env, user.id, p.tier);
  // Cast and crew rows invited with this address learn that the person is a member.
  await env.DB.prepare('update people set is_member = 1 where email = ?1').bind(email).run();
  await claimInvites(env, user);
  return json({ result: 'ok', token: await createSession(env, user.id) });
}

async function signOut({ env, request }) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (token) await env.DB.prepare('delete from sessions where token_hash = ?1').bind(await sha256Hex(token)).run();
  return json({ ok: true });
}

async function me({ env, actor }) {
  if (!actor) return json({ user: null });
  const entry = await studioEntry(env, actor);
  return json({ user: { id: actor.id, email: actor.email, name: actor.name, source: actor.source, role: actor.role, paidUntil: actor.paid_until,
    canCreateStudios: entry.open, inviteOnly: entry.inviteOnly, accessRequestedAt: entry.requestedAt,
    hasProfile: await profileState(env, actor.id), homeOn: await moduleOn(env, 'my_dashboard'), guideOn: await moduleOn(env, 'story_guide'),
    ...(actor.role === 'super_admin' ? { accessWaiting: await waitingCount(env), activityNew: (await activityNews(env, actor))?.n ?? null, deletionsWaiting: await deletionsWaiting(env), reportsOpen: await reportsOpen(env) } : {}) } });
}

async function config({ env }) {
  return json({
    communityApi: env.COMMUNITY_API_URL || null,
    communitySite: env.COMMUNITY_SITE_URL || null,
    emailReady: await emailReady(env),
    paidAccess: await moduleOn(env, 'paid_access'),
    inviteOnly: await inviteOnly(env),
    accountDelete: await moduleOn(env, 'account_delete'),
    safety: await moduleOn(env, 'safety'),
    devCodes: env.DEV_SHOW_CODES === '1',
  });
}

export const authRoutes = [
  { method: 'GET', path: '/api/config', handler: config },
  { method: 'GET', path: '/api/me', handler: me },
  { method: 'POST', path: '/api/auth/email/start', handler: startEmail },
  { method: 'POST', path: '/api/auth/email/verify', handler: verifyEmail },
  { method: 'POST', path: '/api/auth/community', handler: communitySignIn },
  { method: 'POST', path: '/api/auth/sign-out', handler: signOut },
];
