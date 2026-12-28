// Deleting an account. The person asks inside the app and gets a date. Until then everything is held, they can go on
// signing in, and they can take it back. Super Admins are told and can approve it; on the date the account is erased for
// good, approved or not. How long it's held is a setting (30 days to start with), and each request keeps the date it was given.
//
// What Apple and Google ask for (their pages, read Dec 27, 2026):
//   - it starts inside the app, and the web can start it too (Google); no email or phone call to anyone
//   - a manual step is fine if it takes "a reasonable amount of time"; the person is told how long, and told when it's done
//   - the account and its data go; switching an account off doesn't count; what the law requires can stay, if we say so
// Neither page lets the app say no, so there is an approve and no refuse, and a missed request can't get stuck.
// Laws set limits on the wait too (EU: one month, GDPR article 12; California: 45 days), which is why it's a setting.
//
// ARCHIVE COPIES (modules/archive.js): the collective keeps an archive copy of every finished film. A studio that's about to go has its
// finished films kept first, in finishDeletion, and the list of what stays says so while that part of the app is on. An unfinished
// project isn't kept.
//
// The row in `users` stays, emptied ("Deleted account"), because agreements, pay records and other people's
// productions point at it. Everything that says who the person was goes, except what KEPT lists.
import { json, readJson, HttpError, nowIso, newId, sha256Hex, randomToken, underLimit, parseJson } from '../lib.js';
import { requireUser, moduleOn, needModule, logStatement } from '../access.js';
import { queueMail, flushOutbox, emailReady, appLink } from '../mail.js';
import { clearStore } from './sendout.js';
import { keepBeforeErasing, KEPT_COPY } from './archive.js';

export const HOLD_DAYS = 30;           // when the setting can't be read
const STUCK_MS = 10 * 60e3;            // an approval that broke off half way can be started again after this
export const GONE_NAME = 'Deleted account';

export const ERASED = [
  'Your sign-in, your email address and your name on the account.',
  'Your profile and your own gear list.',
  'Any AI key you added for the story guide, and any YouTube or Vimeo you connected.',
  'Your place on every studio team, and any invites waiting for you.',
  'Studios that only you use, with everything in them.',
  'Your comments on scripts.',
  'Your marketing photos and the words you wrote with them. They come off any film\'s page the same day.',
  'Cast and crew entries you haven\'t signed an agreement for.',
  'Your phone number, home address, IMDb link and guardian\'s email on the entries that stay.',
];
export const KEPT = [
  { what: 'Agreements you signed, with your name and the email on them, and your credit.', why: 'They are contracts with the production, and it needs them to send you your copy.' },
  { what: 'Timecards, expenses and petty cash.', why: 'The production needs them for its pay and tax records.' },
  { what: 'Reports about someone\'s safety that are still open.', why: 'Someone has to look at them first. The words in them are cleared when they are closed.' },
  { what: 'Scripts registered in the ifc script registry for a production that carries on, with the writers\' names on the certificate.', why: 'The certificate and the production\'s rights papers point to them. Save your certificates and proof files first.' },
  { what: 'Scripts, shot lists, call sheets and other work you added to someone else\'s production.', why: 'They belong to that production. Your account is no longer named on them.' },
];

function needAdmin(actor) {
  requireUser(actor);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'not_allowed', 'Only Super Admins can open this.');
}

const all = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results;
const OPEN = `('waiting', 'approved', 'working')`;
const openRequest = (env, userId) => env.DB.prepare(`select * from account_deletions where user_id = ?1 and status in ${OPEN}`).bind(userId).first();
const shown = (r) => (r ? { id: r.id, status: r.status, requestedAt: r.requested_at, finishBy: r.finish_by, approvedAt: r.approved_at } : null);

async function holdDays(env) {
  try { return (await env.DB.prepare('select hold_days from account_delete_settings where id = 1').first())?.hold_days ?? HOLD_DAYS; } catch { return HOLD_DAYS; }
}

async function lastAdmin(env, user) {
  if (user.role !== 'super_admin') return false;
  return !(await env.DB.prepare(`select 1 from users where role = 'super_admin' and id <> ?1 limit 1`).bind(user.id).first());
}
const LAST_ADMIN = 'You are the only Super Admin. Make someone else a Super Admin first, then delete your account.';

/**
 * What happens to each studio the person owns:
 *   deleted   nobody else uses it: it goes, with everything in it
 *   handover  it has a team: `to` takes it over (their pick, else the longest-standing producer, editor or viewer)
 *   kept      no team, but cast or crew signed or joined there: it stays without an owner, in the Super Admins' care,
 *             because those agreements and copies are other people's too
 */
export async function studioPlan(env, userId, picks = {}) {
  const rows = await all(env, `select s.id, s.name,
      exists (select 1 from people p join projects x on x.id = p.project_id where x.studio_id = s.id
        and coalesce(p.user_id, '') <> ?1 and (p.user_id is not null or exists (select 1 from signatures g where g.person_id = p.id))) as others
    from studios s where s.owner_id = ?1 order by s.created_at, s.id`, userId);
  if (!rows.length) return [];
  const team = await all(env, `select m.studio_id, m.user_id, m.role, u.name from studio_members m join studios s on s.id = m.studio_id join users u on u.id = m.user_id
    where s.owner_id = ?1 and m.user_id <> ?1
    order by case m.role when 'owner' then 0 when 'producer' then 1 when 'editor' then 2 else 3 end, m.added_at, m.user_id`, userId);
  return rows.map((s) => {
    const mates = team.filter((t) => t.studio_id === s.id).map((t) => ({ id: t.user_id, name: t.name, role: t.role }));
    if (!mates.length) return { id: s.id, name: s.name, outcome: s.others ? 'kept' : 'deleted', team: [], to: null };
    const to = mates.find((m) => m.id === picks?.[s.id]) || mates[0];
    return { id: s.id, name: s.name, outcome: 'handover', team: mates, to: { id: to.id, name: to.name } };
  });
}

/** The studio choices sent with a request, checked: only studios they own, only someone on that studio's team. */
async function cleanPicks(env, userId, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const s of await studioPlan(env, userId)) {
    const pick = raw[s.id];
    if (pick === undefined || pick === null || pick === '') continue;
    if (!s.team.some((m) => m.id === pick)) throw new HttpError(400, 'not_on_team', `Pick someone on the ${s.name} team.`);
    out[s.id] = pick;
  }
  return out;
}

async function myDeletion({ env, actor }) {
  requireUser(actor);
  await needModule(env, 'account_delete');
  const r = await openRequest(env, actor.id);
  return json({
    request: shown(r), days: await holdDays(env),
    studios: await studioPlan(env, actor.id, parseJson(r?.studios, {})),
    erased: ERASED, kept: (await moduleOn(env, 'archive')) ? [...KEPT, KEPT_COPY] : KEPT,
    // A Collective member's own Collective account lives on the community site and has its own deletion there.
    collectiveAccount: actor.source === 'community' ? { separate: true, site: env.COMMUNITY_SITE_URL || null } : null,
    blocked: (await lastAdmin(env, actor)) ? LAST_ADMIN : null,
  });
}

async function askDeletion({ env, request, actor }) {
  requireUser(actor);
  await needModule(env, 'account_delete');
  const b = await readJson(request);
  if (b.confirm !== true) return json({ error: 'Confirm that you want to delete your account.' }, 400);
  if (await openRequest(env, actor.id)) return json({ error: 'You already asked to delete your account.', code: 'already_asked' }, 409);
  if (await lastAdmin(env, actor)) return json({ error: LAST_ADMIN, code: 'last_admin' }, 409);
  const picks = await cleanPicks(env, actor.id, b.studios);
  if (!(await underLimit(env, 'account_delete', await sha256Hex(actor.id), 5, 10))) throw new HttpError(429, 'slow_down', 'You\'ve asked a few times already. Try again later.');
  const receipt = randomToken(24);
  const at = nowIso(), finishBy = nowIso((await holdDays(env)) * 86400e3);
  const r = await env.DB.prepare(`insert or ignore into account_deletions (id, user_id, receipt_hash, studios, requested_at, finish_by) values (?1, ?2, ?3, ?4, ?5, ?6) returning id`)
    .bind(newId(), actor.id, await sha256Hex(receipt), JSON.stringify(picks), at, finishBy).first();
  if (!r) return json({ error: 'You already asked to delete your account.', code: 'already_asked' }, 409);
  await logStatement(env, { actor, action: 'account_deletion_requested' }).run();
  await tellAdmins(env, r.id, 'asked', finishBy);
  await flushOutbox(env, 5);
  // The receipt is shown once: it lets the person look up the result after their sign-in is gone.
  return json({ ok: true, request: { id: r.id, status: 'waiting', requestedAt: at, finishBy }, receipt });
}

async function cancelDeletion({ env, actor }) {
  requireUser(actor);
  const r = await env.DB.prepare(`update account_deletions set status = 'cancelled', finished_at = ?2 where user_id = ?1 and status in ('waiting', 'approved') returning id`).bind(actor.id, nowIso()).first();
  if (!r) return json({ error: 'There is no request to take back.' }, 404);
  await logStatement(env, { actor, action: 'account_deletion_cancelled' }).run();
  return json({ ok: true });
}

/** No sign-in: whoever holds the receipt sees only whether it's done and when. */
async function receiptStatus({ env, params }) {
  const r = await env.DB.prepare('select * from account_deletions where receipt_hash = ?1').bind(await sha256Hex(params.receipt)).first();
  if (!r) return json({ error: 'That receipt isn\'t one of ours.' }, 404);
  return json({ status: ['done', 'cancelled'].includes(r.status) ? r.status : 'waiting', requestedAt: r.requested_at, finishBy: r.finish_by, finishedAt: r.finished_at });
}

// --- Super Admin ---------------------------------------------------------------------------------------------

async function tellAdmins(env, id, why, finishBy) {
  if (!(await emailReady(env))) return;
  const admins = await all(env, `select id, email from users where role = 'super_admin'`);
  const day = finishBy.slice(0, 10);
  for (const a of admins) {
    await queueMail(env, { to: a.email, kind: 'reminder', dedupeKey: `deletion:${id}:${why}:${a.id}`,
      subject: `Account deletion requested: erased on ${day}`,
      body: `Someone asked to delete their account. We told them their data is held until ${day} and erased then. It finishes then even if nobody approves it. See it in Super Admin: ${appLink(env, '/admin')}` });
  }
}

/** When one finished with nobody having approved it. */
async function tellAdminsDone(env, id) {
  try {
    if (!(await emailReady(env))) return;
    for (const a of await all(env, `select id, email from users where role = 'super_admin'`)) {
      await queueMail(env, { to: a.email, kind: 'reminder', dedupeKey: `deletion:${id}:done:${a.id}`, subject: 'An account was deleted on its date',
        body: `An account deletion reached its date without an approval, so it finished by itself. See it in Super Admin: ${appLink(env, '/admin')}` });
    }
  } catch (e) { console.log(JSON.stringify({ where: 'deletion_mail', error: String(e?.message || e).slice(0, 200) })); }
}

/** How many wait for an approval, for the count beside Super Admin. 0 before migration 0011 has run. */
export async function deletionsWaiting(env) {
  try { return (await env.DB.prepare(`select count(*) as n from account_deletions where status = 'waiting'`).first())?.n ?? 0; } catch { return 0; }
}

/** Works with the switch off too, so a request made before it was switched off still gets finished. */
async function listDeletions({ env, actor }) {
  needAdmin(actor);
  let rows;
  try {
    rows = await all(env, `select d.*, u.name, u.email from account_deletions d join users u on u.id = d.user_id where d.status in ${OPEN} order by d.approved_at is not null, d.finish_by`);
  } catch { return json({ waiting: [], done: [], days: HOLD_DAYS }); }
  const waiting = [];
  for (const r of rows) {
    waiting.push({ ...shown(r), name: r.name, email: r.email, late: r.finish_by < nowIso(), daysLeft: Math.ceil((Date.parse(r.finish_by) - Date.now()) / 86400e3),
      studios: await studioPlan(env, r.user_id, parseJson(r.studios, {})) });
  }
  const done = (await all(env, `select id, requested_at, finished_at, approved_at is null as by_itself from account_deletions where status = 'done' order by finished_at desc limit 50`))
    .map((r) => ({ id: r.id, requestedAt: r.requested_at, finishedAt: r.finished_at, withoutApproval: r.by_itself === 1 }));
  return json({ waiting, done, days: await holdDays(env) });
}

/** How long data is held. Requests already made keep the date they were given. */
async function setHoldDays({ env, request, actor }) {
  needAdmin(actor);
  const { days } = await readJson(request);
  if (!Number.isInteger(days) || days < 0 || days > 90) return json({ error: 'Pick a number of days from 0 to 90.' }, 400);
  await env.DB.batch([
    env.DB.prepare(`insert into account_delete_settings (id, hold_days, updated_by, updated_at) values (1, ?1, ?2, ?3)
      on conflict (id) do update set hold_days = excluded.hold_days, updated_by = excluded.updated_by, updated_at = excluded.updated_at`).bind(days, actor.id, nowIso()),
    logStatement(env, { actor, action: 'admin_deletion_days', detail: { days } }),
  ]);
  return json({ ok: true, days });
}

/** Approving starts nothing early: the account is erased on its date, or now when that has passed. */
async function approveDeletion({ env, request, actor, params }) {
  needAdmin(actor);
  const b = await readJson(request);
  if (b.confirm !== true) return json({ error: 'Confirm that this account should be erased. Once its date comes it can\'t be undone.' }, 400);
  const r = await env.DB.prepare(`select d.*, u.role from account_deletions d join users u on u.id = d.user_id where d.id = ?1 and d.status in ${OPEN}`).bind(params.id).first();
  if (!r) return json({ error: 'That request is already finished or was taken back.' }, 404);
  if (await lastAdmin(env, { id: r.user_id, role: r.role })) return json({ error: 'This is the only Super Admin. Make someone else a Super Admin first.', code: 'last_admin' }, 409);
  const picks = { ...parseJson(r.studios, {}), ...(await cleanPicks(env, r.user_id, b.studios)) };
  const at = nowIso();
  const ok = await env.DB.prepare(`update account_deletions set status = case when status = 'waiting' then 'approved' else status end, studios = ?2,
      approved_at = coalesce(approved_at, ?3), approved_by = coalesce(approved_by, ?4) where id = ?1 and status in ${OPEN} returning finish_by`).bind(r.id, JSON.stringify(picks), at, actor.id).first();
  if (!ok) return json({ error: 'That request was just taken back.' }, 409);
  await logStatement(env, { actor, action: 'account_deletion_approved', detail: { request: r.id } }).run();
  if (r.finish_by > at) return json({ ok: true, status: 'approved', finishBy: r.finish_by });
  const done = await finishDeletion(env, r.id);
  return json({ ok: true, status: done ? 'done' : 'approved', finishBy: r.finish_by, finishedAt: done?.finishedAt ?? null });
}

// --- Erasing -------------------------------------------------------------------------------------------------

/** Claims a request, erases the account in one transaction, and confirms by email where email works. Null if it wasn't open. */
export async function finishDeletion(env, id) {
  const claim = await env.DB.prepare(`update account_deletions set status = 'working', claimed_at = ?2
    where id = ?1 and (status in ('waiting', 'approved') or (status = 'working' and claimed_at < ?3)) returning *`).bind(id, nowIso(), nowIso(-STUCK_MS)).first();
  if (!claim) return null;
  const user = await env.DB.prepare('select * from users where id = ?1').bind(claim.user_id).first();
  const finishedAt = nowIso(), approver = claim.approved_by ? { id: claim.approved_by } : null;
  let studios; let films = [];
  try {
    studios = await studioPlan(env, user.id, parseJson(claim.studios, {}));
    await keepBeforeErasing(env, studios.filter((s) => s.outcome === 'deleted').map((s) => s.id));
    // Tables from migrations 0012, 0018, 0019, 0021, 0022 and 0034 may not be there yet.
    const tables = new Set((await all(env, `select name from sqlite_master where type = 'table' and name in ('user_blocks', 'terms_accepted', 'date_cards', 'activity_seen', 'ai_keys', 'script_asks', 'film_faces', 'film_channels', 'film_jobs', 'film_files')`)).map((t) => t.name));
    // Films kept in the store go with the studios that go. Their rows say where they are, so that's read first.
    films = tables.has('film_files') ? await all(env, `select f.* from film_files f join projects p on p.id = f.project_id where f.store_key <> '' and p.studio_id in (select value from json_each(?1))`, JSON.stringify(studios.filter((s) => s.outcome === 'deleted').map((s) => s.id))) : [];
    await env.DB.batch([
      ...(tables.has('film_faces') ? [env.DB.prepare('delete from film_faces where person_id in (select id from people where user_id = ?1)').bind(user.id)] : []),   // first, while the entries still say whose they are
      ...eraseStatements(env, user, studios, finishedAt),
      ...(tables.has('user_blocks') ? [env.DB.prepare('delete from user_blocks where user_id = ?1 or blocked_id = ?1').bind(user.id)] : []),
      ...(tables.has('terms_accepted') ? [env.DB.prepare('delete from terms_accepted where user_id = ?1').bind(user.id)] : []),
      ...(tables.has('date_cards') ? [env.DB.prepare('update date_cards set who_id = null where who_id = ?1').bind(user.id)] : []),
      ...(tables.has('ai_keys') ? [env.DB.prepare('delete from ai_keys where user_id = ?1').bind(user.id)] : []),
      ...(tables.has('film_channels') ? [env.DB.prepare('delete from film_channels where user_id = ?1').bind(user.id)] : []),
      ...(tables.has('film_jobs') ? [env.DB.prepare(`update film_jobs set state = case when state = 'going' then 'stopped' else state end, sealed = '' where user_id = ?1`).bind(user.id)] : []),
      ...(tables.has('script_asks') ? [env.DB.prepare('delete from script_asks where user_id = ?1').bind(user.id)] : []),
      ...(tables.has('activity_seen') ? [env.DB.prepare('delete from activity_seen where user_id = ?1').bind(user.id)] : []),
      env.DB.prepare(`update account_deletions set status = 'done', finished_at = ?2, studios = '{}' where id = ?1`).bind(id, finishedAt),
      logStatement(env, { actor: approver, action: 'account_deleted', detail: { request: id } }),
      // What's left to show that a studio existed and went: its id and the request, nothing about anyone.
      ...studios.filter((s) => s.outcome === 'deleted').map((s) => logStatement(env, { actor: approver, studioId: s.id, action: 'studio_deleted_with_account', detail: { request: id } })),
      ...studios.filter((s) => s.outcome === 'handover').map((s) => logStatement(env, { actor: approver, studioId: s.id, action: 'studio_handed_over', detail: { to: s.to.name } })),
    ]);
  } catch (e) {
    await env.DB.prepare(`update account_deletions set status = case when approved_at is null then 'waiting' else 'approved' end, claimed_at = null where id = ?1`).bind(id).run();
    throw e;
  }
  for (const f of films) await clearStore(env, f);
  if (!claim.approved_at) await tellAdminsDone(env, id);
  await tellNewOwners(env, id, studios);
  await tellPerson(env, user.email, id);
  return { finishedAt, studios };
}

async function tellNewOwners(env, id, studios) {
  try {
    if (!(await emailReady(env))) return;
    for (const s of studios.filter((x) => x.outcome === 'handover')) {
      const u = await env.DB.prepare('select email from users where id = ?1').bind(s.to.id).first();
      await queueMail(env, { to: u.email, kind: 'studio_handover', dedupeKey: `handover:${id}:${s.id}`, subject: `You're now the owner of ${s.name}`,
        body: `The owner of ${s.name} deleted their account, so the studio is now yours to look after: ${appLink(env, `/studio/${s.id}`)}` });
    }
  } catch (e) { console.log(JSON.stringify({ where: 'handover_mail', error: String(e?.message || e).slice(0, 200) })); }
}

/** The last email they get. Its copy in the outbox is removed again, so their address doesn't stay there. */
async function tellPerson(env, email, id) {
  try {
    if (!(await emailReady(env))) return;
    await queueMail(env, { to: email, kind: 'account_deleted', dedupeKey: `deleted:${id}`, subject: 'Your account is deleted',
      body: `Your Indie Film Studio account is deleted.\n\nThe agreements you signed and the pay records stay with the productions they belong to. If you're a Collective member, your Collective account is separate and still open.` });
    await flushOutbox(env, 50);
  } catch (e) {
    console.log(JSON.stringify({ where: 'deletion_mail', error: String(e?.message || e).slice(0, 200) }));
  } finally {
    await env.DB.prepare('delete from outbox where dedupe_key = ?1').bind(`deleted:${id}`).run();
  }
}

function eraseStatements(env, user, studios, at) {
  const uid = user.id, email = user.email;
  const q = (sql, ...b) => env.DB.prepare(sql).bind(...b);
  const ids = (outcome) => JSON.stringify(studios.filter((s) => s.outcome === outcome).map((s) => s.id));
  const gone = ids('deleted');
  const given = JSON.stringify(studios.filter((s) => s.outcome === 'handover').map((s) => ({ s: s.id, u: s.to.id })));
  const goneProjects = 'select id from projects where studio_id in (select value from json_each(?1))';
  const signed = 'exists (select 1 from signatures g where g.person_id = people.id)';
  // Their cast and crew entries: the ones they joined, and ones made for their address that nobody has joined.
  const own = `(user_id = ?1 or (user_id is null and email = (select email from users where id = ?1)))`;
  const mine = `select id from people where ${own}`;
  const mineUnsigned = `${mine} and not ${signed}`;
  const jName = JSON.stringify(user.name || GONE_NAME), jGone = JSON.stringify(GONE_NAME);
  return [
    // Studios. First the ones only they use, with everything inside, and the mails that went out about them.
    q(`delete from outbox where exists (select 1 from projects x join people p on p.project_id = x.id where x.studio_id in (select value from json_each(?1))
         and outbox.to_email in (p.email, p.guardian_email) and (instr(outbox.subject, x.title) > 0 or instr(outbox.body, x.title) > 0))`, gone),
    q(`delete from activity_log where studio_id in (select value from json_each(?1)) or project_id in (${goneProjects})`, gone),
    q('delete from studios where id in (select value from json_each(?1))', gone),
    q(`update studios set owner_id = (select json_extract(value, '$.u') from json_each(?1) where json_extract(value, '$.s') = studios.id)
       where id in (select json_extract(value, '$.s') from json_each(?1))`, given),
    q(`update studio_members set role = 'owner' where exists (select 1 from json_each(?1) where json_extract(value, '$.s') = studio_members.studio_id and json_extract(value, '$.u') = studio_members.user_id)`, given),

    // Names in the activity log, while we still know where they worked.
    q(`update activity_log set detail = replace(detail, ?2, ?3) where instr(detail, ?2) > 0 and (actor_id = ?1
         or studio_id in (select studio_id from studio_members where user_id = ?1)
         or project_id in (select project_id from people where ${own}))`, uid, jName, jGone),
    q(`update activity_log set detail = replace(detail, ?1, ?2) where instr(detail, ?1) > 0`, JSON.stringify(email), jGone),
    q(`update editor_docs set revision_sets = replace(revision_sets, ?2, ?3) where instr(revision_sets, ?2) > 0
         and project_id in (select x.id from projects x join studio_members m on m.studio_id = x.studio_id where m.user_id = ?1)`, uid, `"startedBy":${jName}`, `"startedBy":${jGone}`),

    // Copies of mails to others that name them: emptied once sent, the name taken out of ones still waiting.
    ...(user.name ? [
      q(`update outbox set subject = '', body = '' where sent_at is not null and (instr(subject, ?1) > 0 or instr(body, ?1) > 0)`, user.name),
      ...(user.name.includes(' ') ? [q(`update outbox set subject = replace(subject, ?1, ?2), body = replace(body, ?1, ?2) where sent_at is null`, user.name, GONE_NAME)] : []),
    ] : []),

    // Cast and crew entries: call sheets and texts first, then the entries themselves.
    q(`delete from call_sheet_recipients where person_id = 'team:' || ?1 or person_id in (${mineUnsigned})`, uid),
    q(`delete from cs_link_tokens where person_id = 'team:' || ?1 or person_id in (${mine})`, uid),
    q(`update cs_send_log set name = ?2 where person_id = 'team:' || ?1 or person_id in (${mineUnsigned})`, uid, GONE_NAME),
    q(`delete from sms_outbox where person_id in (${mine}) and status = 'queued'`, uid),
    q(`update sms_outbox set to_phone = '', name = ?2, body = '' where person_id in (${mine})`, uid, GONE_NAME),
    q(`update sms_consent set phone = '', user_id = null, opted_in = 0, withdrawn_at = coalesce(withdrawn_at, ?2), updated_at = ?2 where user_id = ?1 or person_id in (${mine})`, uid, at),
    q(`delete from people where ${own} and not ${signed}`, uid),
    q(`update people set user_id = null, phone = '', guardian_email = '', guardian_token_hash = null, invite_token_hash = null, updated_at = ?2,
         profile = case when json_valid(profile) then json_remove(profile, '$.imdb', '$.address') else '{}' end where ${own}`, uid, at),

    // Their comments: gone, except that one others replied to stays as an empty line so the replies still read.
    q(`delete from editor_comments where author_id = ?1 and parent_id is not null`, uid),
    q(`delete from editor_comments where author_id = ?1 and not exists (select 1 from editor_comments r where r.parent_id = editor_comments.id)`, uid),
    q(`update editor_comments set body = '(Comment deleted)', quote = '' where author_id = ?1`, uid),
    q('delete from editor_presence where user_id = ?1', uid),
    q('update production_report_events set by_name = ?2 where by_user = ?1', uid, GONE_NAME),

    // Contact details that studios wrote down for them on their own lists: the name stays, the ways to reach them go.
    q(`update studio_list set email = '', details = '{}', version = version + 1, updated_at = ?2 where kind = 'person' and email = ?1 collate nocase`, email, at),

    // The account itself.
    q('delete from studio_list where user_id = ?1', uid),
    q('delete from profiles where user_id = ?1', uid),
    q('delete from studio_members where user_id = ?1', uid),
    q('delete from member_access where user_id = ?1', uid),
    q('delete from studio_invites where email = ?1', email),
    q('delete from access_invites where email = ?1', email),
    q('delete from email_codes where email = ?1', email),
    q('delete from outbox where to_email = ?1 collate nocase', email),
    q('delete from sessions where user_id = ?1', uid),
    q(`update users set email = ?2, name = ?3, community_id = null, role = 'user', paid_until = null, last_seen_at = null where id = ?1`, uid, `deleted-${uid}@deleted.invalid`, GONE_NAME),
  ];
}

// --- Daily ---------------------------------------------------------------------------------------------------

/**
 * Daily: erases the accounts whose date has come, approved or not, and reminds Super Admins of ones they haven't
 * approved: once in the last week, once on the last day.
 */
export async function runDeletions(env) {
  let rows;
  try {
    rows = await all(env, `select d.id, d.user_id, d.approved_at, d.finish_by, u.role from account_deletions d join users u on u.id = d.user_id
      where d.status in ${OPEN} and d.finish_by < ?1 order by d.finish_by`, nowIso(7 * 86400e3));
  } catch { return { finished: 0, reminded: 0 }; }
  const now = nowIso(), tomorrow = nowIso(86400e3);
  let finished = 0, reminded = 0;
  for (const r of rows) {
    if (finished >= 10) break;   // the rest go tomorrow
    try {
      if (r.finish_by <= now && !(await lastAdmin(env, { id: r.user_id, role: r.role }))) {
        if (await finishDeletion(env, r.id)) finished++;
      } else if (!r.approved_at) { await tellAdmins(env, r.id, r.finish_by < tomorrow ? 'day' : 'week', r.finish_by); reminded++; }
    } catch (e) { console.log(JSON.stringify({ where: 'deletion_run', error: String(e?.message || e).slice(0, 200) })); }
  }
  await flushOutbox(env, 20);
  return { finished, reminded };
}

export const deletionRoutes = [
  { method: 'GET', path: '/api/me/deletion', handler: myDeletion },
  { method: 'POST', path: '/api/me/deletion', handler: askDeletion },
  { method: 'DELETE', path: '/api/me/deletion', handler: cancelDeletion },
  { method: 'GET', path: '/api/deletion-receipt/:receipt', handler: receiptStatus },
  { method: 'GET', path: '/api/admin/deletions', handler: listDeletions },
  { method: 'PUT', path: '/api/admin/deletions/days', handler: setHoldDays },
  { method: 'POST', path: '/api/admin/deletions/:id/approve', handler: approveDeletion },
];
