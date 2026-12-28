// The rest of a call sheet (module 'cs_plus'): who gets it and what's missing before it goes out, the nearest hospital, fixing a typo
// without a new version, sending it later, trying it on a phone first, "I can't make it", sharing a phone number, the calendar, and copying
// a day. The rules are in web/src/lib/callPlus.js. With the switch off, call sheets work the way they did without any of this.
import { json, readJson, HttpError, newId, nowIso, randomToken, sha256Hex, cleanText, parseJson } from '../lib.js';
import { needProject, needModule, moduleOn, logStatement, requireUser } from '../access.js';
import { queueMail, flushOutbox, appLink, emailReady } from '../mail.js';
import { SIGNED_STATUSES } from '../delivery.js';
import { findPlace, hospitalsNear } from '../geo.js';
import { calendarFor, callFor, changesFor, copyDay, mine, missing, MORE, noReach, pinFor, whatChanged } from '../../../web/src/lib/callPlus.js';
import { lineFor, mapOf } from '../../../web/src/lib/infoPage.js';
import { DEFAULT_DATA, keepCopy, mailState, onIt, recipientByToken, sendOut, sentCopy, sheetContext, sheetPayload } from './production.js';

const act = (asAdmin, name) => (asAdmin ? `admin_${name}` : name);
async function ctxFor(env, actor, id, need) { const ctx = await sheetContext(env, actor, id, need); await needModule(env, 'cs_plus', ctx.project.id); return ctx; }
const quiet = async (f, or) => { try { return await f(); } catch { return or; } };   // its table isn't there yet
const bodies = (list) => { let room = 200e3; return list.map((s) => { const body = String(s.body ?? '').slice(0, room); room -= body.length; return { number: s.number, heading: s.heading, body }; }).filter((s) => s.body); };

/** What a fuller sheet also carries: the other places it points to, the next shoot day, and the script pages when the producer wants them on it. */
export async function plusParts(env, sheet, project, data) {
  const more = data.more ?? MORE; const out = { places: [], next: null, sides: [] };
  if (more.spots.length && await moduleOn(env, 'info_page', project.id)) { const r = await quiet(() => env.DB.prepare('select places from film_infos where project_id = ?1').bind(project.id).first(), null); const all = parseJson(r?.places, []);
    out.places = more.spots.map((id) => all.find((p) => p.id === id)).filter(Boolean).map((p) => ({ id: p.id, kind: p.kind, name: p.name, text: lineFor(p), map: mapOf(p), contact: p.contact, phone: p.phone, note: p.note })); }
  if (sheet.shoot_date) { const n = await env.DB.prepare('select day_number, shoot_date, data from call_sheets where project_id = ?1 and shoot_date > ?2 order by shoot_date, day_number limit 1').bind(project.id, sheet.shoot_date).first();
    if (n) { const d = { ...DEFAULT_DATA, ...parseJson(n.data, {}) }; out.next = { dayNumber: n.day_number, date: n.shoot_date, location: d.location, scenes: [...new Set(d.schedule.filter((r) => r.scene && !r.meal).map((r) => r.scene))] }; } }
  if (more.sides) { const want = new Set(data.schedule.filter((r) => r.scene && !r.meal).map((r) => r.scene)); if (want.size) out.sides = bodies((await env.DB.prepare('select number, heading, body from scenes where project_id = ?1 order by position').bind(project.id).all()).results.filter((s) => want.has(s.number))); }
  return out;
}
const team = (id) => id.startsWith('team:');
const personOf = (env, id) => (team(id) ? null : env.DB.prepare('select id, kind, is_minor from people where id = ?1').bind(id).first());
/** One person's own part of their page. */
export async function plusYou(env, sheet, r, changes) {
  const p = await personOf(env, r.person_id); const kind = team(r.person_id) ? 'crew' : p?.kind === 'actor' ? 'cast' : 'crew';
  const [no, shares] = await Promise.all([quiet(() => env.DB.prepare('select reason, at from cs_answers where call_sheet_id = ?1 and person_id = ?2').bind(sheet.id, r.person_id).first(), null), quiet(() => env.DB.prepare('select shares from cs_contacts where person_id = ?1').bind(r.person_id).first(), null)]);
  return { kind, changes: changesFor(changes, r.person_id), declined: no ? { reason: no.reason, at: no.at } : null, canShare: p?.is_minor !== 1, shares: shares?.shares === 1 && p?.is_minor !== 1 };
}
/** Phone and email, only for the people who said yes to showing theirs. Someone under 18 never shows, whatever is saved. */
export async function contactsOf(env, payload) {
  const ids = [...payload.cast, ...payload.crew].map((p) => p.id); const mates = payload.team.map((t) => `team:${t.id}`); const out = {};
  const yes = new Set((await quiet(() => env.DB.prepare(`select c.person_id from cs_contacts c where c.shares = 1 and (c.person_id in (select id from people where project_id = ?1) or c.person_id like 'team:%')`).bind(payload.project.id).all(), { results: [] })).results.map((r) => r.person_id));
  if (ids.some((id) => yes.has(id))) for (const p of (await env.DB.prepare('select id, phone, email from people where project_id = ?1 and is_minor = 0').bind(payload.project.id).all()).results) if (yes.has(p.id) && ids.includes(p.id)) out[p.id] = { phone: p.phone, email: p.email };
  for (const id of mates) if (yes.has(id)) { const u = await env.DB.prepare('select u.email, p.phone from users u left join profiles p on p.user_id = u.id where u.id = ?1').bind(id.slice(5)).first(); if (u) out[id] = { phone: u.phone || '', email: u.email }; }
  return out;
}

// --- before it goes out ----------------------------------------------------------------------------------------------------------------
async function plusState(env, { sheet, project }) {
  const payload = await sheetPayload(env, sheet, project); const kept = await sentCopy(env, sheet); const mail = await mailState(env, sheet);
  const [got, people, mates, answers, later, ready] = await Promise.all([
    env.DB.prepare('select person_id, email, version, sent_at, first_viewed_at, confirmed_at from call_sheet_recipients where call_sheet_id = ?1').bind(sheet.id).all().then((r) => new Map(r.results.map((x) => [x.person_id, x]))),
    env.DB.prepare('select id, email, phone, is_minor, guardian_name, guardian_email from people where project_id = ?1').bind(project.id).all().then((r) => new Map(r.results.map((x) => [x.id, x]))),
    env.DB.prepare('select u.id, u.email from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1').bind(project.studio_id).all().then((r) => new Map(r.results.map((x) => [x.id, x.email]))),
    quiet(() => env.DB.prepare('select person_id, reason, at from cs_answers where call_sheet_id = ?1').bind(sheet.id).all().then((r) => new Map(r.results.map((x) => [x.person_id, x]))), new Map()),
    quiet(() => env.DB.prepare('select send_at, only_ids, problem from cs_later where call_sheet_id = ?1').bind(sheet.id).first(), null), emailReady(env)]);
  const row = (id, name, kind, role, email, more = {}) => { const r = got.get(id); const no = answers.get(id); const now = Boolean(r && r.version === sheet.version);
    return { id, name, kind, role, email, why: noReach({ email, failed: mail.failed.includes(email) }), state: !r ? 'new' : now ? 'sent' : 'old', version: r?.version ?? 0, sentAt: r?.sent_at ?? null, opened: now ? r.first_viewed_at : null, confirmed: now ? r.confirmed_at : null, declined: no ? { reason: no.reason, at: no.at } : null, ...more }; };
  const one = (p, kind, role) => { const x = people.get(p.id); return row(p.id, p.name, kind, role, x?.email ?? '', { phone: x?.phone ?? '', call: callFor(p, payload.data, kind === 'crew' ? payload.data.precalls?.[p.department] || 0 : 0), ...(x?.is_minor === 1 && { minor: true, guardian: { name: x.guardian_name, email: x.guardian_email } }) }); };
  const list = [...payload.cast.map((p) => one(p, 'cast', p.character)), ...payload.crew.map((p) => one(p, 'crew', p.role)), ...payload.team.map((t) => row(`team:${t.id}`, t.name, 'team', t.title, mates.get(t.id) ?? '', { call: payload.data.general }))];
  const changes = kept ? whatChanged(kept.payload, payload) : [];
  return { list, idle: payload.idle ?? [], waiting: payload.waiting, missing: missing(payload), changes, canFix: Boolean(kept && changes.length && !changes.some((c) => c.big)), published: sheet.status === 'published' && sheet.version > 0, version: sheet.version, publishedAt: sheet.published_at, emailReady: ready, left: ready ? mail.left : 0, failed: mail.failed,
    later: later ? { at: later.send_at, only: parseJson(later.only_ids, null), problem: later.problem } : null };
}
async function getPlus({ env, actor, params }) { return json(await plusState(env, await ctxFor(env, actor, params.id, 'editor'))); }

const FREE_HAND = 'Type it in yourself, then tick that you checked it.';
async function findHospitals({ env, actor, params }) {
  const { sheet } = await ctxFor(env, actor, params.id, 'editor'); const data = { ...DEFAULT_DATA, ...parseJson(sheet.data, {}) }; const location = cleanText(data.location, 400); if (!location) return json({ error: 'Add the set location first.', code: 'no_location' }, 400);
  let place = null; let list = null;
  try { place = await findPlace(location, pinFor(data)); } catch { return json({ error: `The map service didn't answer just now. Try again in a minute. ${FREE_HAND}`, code: 'service_down' }, 502); }
  if (!place) return json({ error: `We couldn't find "${location}" on the map. Use the full street address. ${FREE_HAND}`, code: 'location_not_found' }, 422);
  try { list = await hospitalsNear(place); } catch { return json({ error: `The list of hospitals didn't answer just now. Try again in a minute. ${FREE_HAND}`, code: 'service_down' }, 502); }
  if (!list) return json({ error: `This only knows hospitals in the US. ${FREE_HAND}`, code: 'not_us' }, 422); if (!list.length) return json({ error: `Nothing came back close to there. ${FREE_HAND}`, code: 'none' }, 422);
  return json({ ok: true, near: place.label, exact: place.exact, state: place.state, hospitals: list });
}
/** Somebody looked at the hospital. Who and when are written here, never by the app, and it stops counting when the hospital or the location changes. */
async function checkHospital({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await ctxFor(env, actor, params.id, 'editor'); const b = await readJson(request); const data = { ...DEFAULT_DATA, ...parseJson(sheet.data, {}) };
  if ('text' in b) data.hospital = cleanText(b.text, 400); if (!data.hospital) throw new HttpError(400, 'empty', 'Write the hospital first.'); if (!data.location) throw new HttpError(400, 'no_location', 'Add the set location first.');
  data.more = { ...MORE, ...data.more, er: { ok: { by: actor.name || '', at: nowIso(), text: data.hospital, for: data.location } } };
  await env.DB.batch([env.DB.prepare('update call_sheets set data = ?2, updated_at = ?3 where id = ?1').bind(sheet.id, JSON.stringify(data), nowIso()), logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'call_sheet_hospital_checked'), detail: { day: sheet.day_number } })]);
  return json({ ok: true, data });
}
/** A typo, put right on the sheet everyone already has. Nobody is told, so anything someone would act on needs a new version. */
async function fixSheet({ env, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'producer'); const { sheet, project, asAdmin } = ctx; const kept = await sentCopy(env, sheet);
  if (sheet.status !== 'published' || !kept) throw new HttpError(400, 'not_sent', 'This one has to go out as a new version.'); const payload = await sheetPayload(env, sheet, project); const changes = whatChanged(kept.payload, payload); const big = changes.filter((c) => c.big);
  if (big.length) throw new HttpError(400, 'too_big', `People need to hear about this, so send a new version. ${big.map((c) => (c.who ? 'Someone\'s call time changed.' : c.text)).filter((t, i, a) => a.indexOf(t) === i).join(' ')}`);
  const stop = missing(payload).filter((m) => m.stop); if (stop.length) throw new HttpError(400, 'not_ready', stop.map((m) => m.text).join(' '));
  await keepCopy(env, sheet, payload, kept.changes); await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'call_sheet_fixed'), detail: { day: sheet.day_number, version: sheet.version } }).run();
  return json({ ok: true, ...(await plusState(env, ctx)) });
}
/** A link that shows the sheet as it stands now, for the producer's own phone. It stops after a day and never counts as opened. */
async function testLink({ env, request, actor, params }) {
  const { sheet, project } = await ctxFor(env, actor, params.id, 'producer'); const b = await readJson(request); const payload = await sheetPayload(env, sheet, project);
  const id = onIt(payload, String(b.personId ?? '')) ? String(b.personId) : payload.cast[0]?.id ?? payload.crew[0]?.id ?? `team:${actor.id}`; if (!onIt(payload, id)) throw new HttpError(400, 'nobody', 'Nobody is on this sheet yet.'); const token = randomToken(24);
  await env.DB.batch([env.DB.prepare('delete from cs_tests where expires_at < ?1').bind(nowIso()), env.DB.prepare('insert into cs_tests (token_hash, call_sheet_id, person_id, expires_at) values (?1, ?2, ?3, ?4)').bind(await sha256Hex(token), sheet.id, id, nowIso(86400e3))]);
  return json({ ok: true, link: appLink(env, `/c/${token}`), name: [...payload.cast, ...payload.crew].find((p) => p.id === id)?.name ?? actor.name });
}
export async function testView(env, hash) {
  const t = await quiet(() => env.DB.prepare('select * from cs_tests where token_hash = ?1 and expires_at > ?2').bind(hash, nowIso()).first(), null); if (!t) return null;
  const sheet = await env.DB.prepare('select * from call_sheets where id = ?1').bind(t.call_sheet_id).first(); const project = await env.DB.prepare('select * from projects where id = ?1 and archived_at is null').bind(sheet.project_id).first(); if (!project || !(await moduleOn(env, 'cs_plus', project.id))) return null;
  const { waiting, idle, ...payload } = await sheetPayload(env, sheet, project); if (!onIt(payload, t.person_id)) return null; const name = team(t.person_id) ? payload.team.find((x) => `team:${x.id}` === t.person_id).name : [...payload.cast, ...payload.crew].find((x) => x.id === t.person_id).name;
  return { ...payload, test: true, plusOn: true, contacts: await contactsOf(env, payload), you: { name, personId: t.person_id, confirmedAt: null, ...(await plusYou(env, sheet, t, [])), declined: null }, confirmOn: await moduleOn(env, 'cs_confirm', project.id), weatherOn: await moduleOn(env, 'cs_weather', project.id) };
}

// --- sending it later ---------------------------------------------------------------------------------------------------------------------
async function sendLater({ env, request, actor, params }) {
  const ctx = await ctxFor(env, actor, params.id, 'producer'); const { sheet, project, asAdmin } = ctx; const b = await readJson(request); const at = Date.parse(b.at ?? '');
  if (!(await emailReady(env))) throw new HttpError(400, 'no_email', 'The app\'s email isn\'t on yet, so nothing can go out by itself. Send it when you\'re ready and copy the links.');
  if (!Number.isFinite(at) || at < Date.now() + 5 * 60e3) throw new HttpError(400, 'too_soon', 'Pick a time at least five minutes from now, or send it now.'); if (at > Date.now() + 60 * 86400e3) throw new HttpError(400, 'too_far', 'Pick a time in the next 60 days.');
  const stop = missing(await sheetPayload(env, sheet, project)).filter((m) => m.stop); if (stop.length) throw new HttpError(400, 'not_ready', stop.map((m) => m.text).join(' ')); const only = Array.isArray(b.only) ? b.only.map(String).slice(0, 1000) : null; if (only && !only.length) throw new HttpError(400, 'nobody', 'Pick at least one person to send it to.');
  await env.DB.batch([env.DB.prepare("insert into cs_later (call_sheet_id, send_at, only_ids, by_user) values (?1, ?2, ?3, ?4) on conflict (call_sheet_id) do update set send_at = excluded.send_at, only_ids = excluded.only_ids, by_user = excluded.by_user, problem = ''").bind(sheet.id, new Date(at).toISOString(), only && JSON.stringify(only), actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'call_sheet_later'), detail: { day: sheet.day_number, at: new Date(at).toISOString() } })]);
  return json({ ok: true, ...(await plusState(env, ctx)) });
}
async function dropLater({ env, actor, params }) { const ctx = await ctxFor(env, actor, params.id, 'producer'); await env.DB.prepare('delete from cs_later where call_sheet_id = ?1').bind(ctx.sheet.id).run(); return json({ ok: true, ...(await plusState(env, ctx)) }); }
/** Every ten minutes: one sheet whose time has come, or the emails the last one left behind. Whatever stops it is kept for the producer to read. */
export async function runLater(env) {
  const due = await quiet(() => env.DB.prepare("select * from cs_later where send_at <= ?1 and problem = '' order by send_at limit 1").bind(nowIso()).first(), null);
  if (!due) { const n = await env.DB.prepare("select count(*) as n from outbox where kind = 'call_sheet' and sent_at is null and error is null").first(); return n?.n ? { sent: 0, mailed: await flushOutbox(env, 40) } : { sent: 0 }; }
  if (!(await env.DB.prepare("update cs_later set problem = 'Sending now.' where call_sheet_id = ?1 and problem = '' and send_at = ?2").bind(due.call_sheet_id, due.send_at).run()).meta?.changes) return { sent: 0 };   // another run has it
  try {
    const actor = await env.DB.prepare('select * from users where id = ?1').bind(due.by_user).first(); const ctx = await sheetContext(env, actor, due.call_sheet_id, 'producer'); for (const m of ['calls', 'cs_plus']) await needModule(env, m, ctx.project.id); if (!(await emailReady(env))) throw new HttpError(400, 'no_email', 'The app\'s email was off, so it didn\'t go out.');
    const r = await sendOut(env, { ...ctx, actor, only: parseJson(due.only_ids, null) }); await env.DB.prepare('delete from cs_later where call_sheet_id = ?1').bind(due.call_sheet_id).run(); return { sent: r.sent };
  } catch (e) { await env.DB.prepare('update cs_later set problem = ?2 where call_sheet_id = ?1').bind(due.call_sheet_id, e instanceof HttpError ? e.message : 'Something went wrong, so it didn\'t go out.').run(); return { sent: 0, problem: true }; }
}

// --- the person on the sheet ----------------------------------------------------------------------------------------------------------------
async function byToken(env, token) {
  const r = await recipientByToken(env, token); if (!r) throw new HttpError(404, 'not_found', 'This call sheet link isn\'t valid any more.'); const sheet = await env.DB.prepare('select * from call_sheets where id = ?1').bind(r.call_sheet_id).first(); await needModule(env, 'cs_plus', sheet.project_id); return { r, sheet };
}
/** "I can't make it." It takes the place of a confirmation, and the producers hear about it. */
export async function declineFor(env, sheet, r, why) {
  if (!(await moduleOn(env, 'cs_confirm', sheet.project_id))) throw new HttpError(403, 'module_off', 'Confirmations are switched off for this project.'); const reason = cleanText(why, 300); if (reason.length < 2) throw new HttpError(400, 'no_reason', 'Say why in a few words, so the producer can plan.');
  const project = await env.DB.prepare('select * from projects where id = ?1').bind(sheet.project_id).first(); const run = (await env.DB.prepare(`select u.email from studio_members m join users u on u.id = m.user_id where m.studio_id = ?1 and m.role in ('owner', 'producer')`).bind(project.studio_id).all()).results;
  await env.DB.batch([env.DB.prepare('insert into cs_answers (call_sheet_id, person_id, version, reason, at) values (?1, ?2, ?3, ?4, ?5) on conflict (call_sheet_id, person_id) do update set version = excluded.version, reason = excluded.reason, at = excluded.at').bind(sheet.id, r.person_id, sheet.version, reason, nowIso()), env.DB.prepare('update call_sheet_recipients set confirmed_at = null where call_sheet_id = ?1 and person_id = ?2').bind(sheet.id, r.person_id)]);
  for (const u of run) await queueMail(env, { to: u.email, kind: 'call_answer', dedupeKey: `cs-no:${sheet.id}:${sheet.version}:${r.person_id}:${u.email}`, subject: `${r.name} can't make day ${sheet.day_number} of ${project.title}`, body: `${r.name} answered their call sheet for day ${sheet.day_number}${sheet.shoot_date ? ` (${sheet.shoot_date})` : ''}: "${reason}"\n\nOpen the day: ${appLink(env, `/p/${project.id}/calls`)}` });
  await flushOutbox(env, 10); return { ok: true, declined: { reason, at: nowIso() } };
}
/** Their own yes to the others on the sheet seeing their phone and email. */
export async function shareFor(env, r, share) {
  const p = await personOf(env, r.person_id); if (share && p?.is_minor === 1) throw new HttpError(403, 'minor', 'Contact details of anyone under 18 stay with the producer.');
  await env.DB.prepare('insert into cs_contacts (person_id, shares, updated_at) values (?1, ?2, ?3) on conflict (person_id) do update set shares = excluded.shares, updated_at = excluded.updated_at').bind(r.person_id, share ? 1 : 0, nowIso()).run(); return { ok: true, shares: Boolean(share) };
}
async function answer({ env, request, params }) { const { r, sheet } = await byToken(env, params.token); return json(await declineFor(env, sheet, r, (await readJson(request)).reason)); }
async function contact({ env, request, params }) { const { r } = await byToken(env, params.token); return json(await shareFor(env, r, Boolean((await readJson(request)).share))); }
async function calendar({ env, params }) {
  const { r, sheet } = await byToken(env, params.token); const p = (await sentCopy(env, sheet))?.payload; if (!p || !onIt(p, r.person_id) || !p.sheet.date) throw new HttpError(404, 'not_found', 'There\'s no day to add yet.');
  const me = [...p.cast, ...p.crew].find((x) => x.id === r.person_id); const call = me ? callFor(me, p.data, p.data.precalls?.[me.department] || 0) : p.data.general;
  return new Response(calendarFor(p, { id: r.person_id, call }, appLink(env, `/c/${params.token}`)), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="call-sheet.ics"', 'Cache-Control': 'no-store' } });
}

// --- whole days ------------------------------------------------------------------------------------------------------------------------------
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '');
/** A new day made from an earlier one, or a second unit beside it on the same day. */
async function copySheet({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'editor'); await needModule(env, 'calls', project.id); await needModule(env, 'cs_plus', project.id); const b = await readJson(request);
  const from = await env.DB.prepare('select * from call_sheets where id = ?1 and project_id = ?2').bind(String(b.from ?? ''), project.id).first(); if (!from) throw new HttpError(404, 'not_found', 'That call sheet doesn\'t exist.'); const last = await env.DB.prepare('select max(day_number) as n, max(total_days) as t from call_sheets where project_id = ?1').bind(project.id).first();
  const same = Boolean(b.sameDay); const day = same ? from.day_number : (last.n || 0) + 1; const total = Math.max(day, last.t || day); const id = newId(); const date = isDate(b.date) ? b.date : same ? from.shoot_date : '';
  const data = copyDay({ ...DEFAULT_DATA, ...parseJson(from.data, {}) }); data.more.unit = cleanText(b.unit, 40) || (same ? 'Second unit' : data.more.unit);
  await env.DB.batch([env.DB.prepare('insert into call_sheets (id, project_id, day_number, total_days, shoot_date, data) values (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, project.id, day, total, date, JSON.stringify(data)), logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: act(asAdmin, 'call_sheet_copied'), detail: { from: from.day_number, day } })]);
  return json({ id, dayNumber: day });
}
/** The studio's other films with a shoot day on one of this film's days, and who's on both. Only people already on both lists are named. */
async function shootDays({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id, 'editor'); await needModule(env, 'calls', project.id); await needModule(env, 'cs_plus', project.id); const list = SIGNED_STATUSES.map((s) => `'${s}'`).join(', ');
  const rows = (await env.DB.prepare(`select c.id, c.project_id, c.day_number, c.shoot_date, c.data, p.title from call_sheets c join projects p on p.id = c.project_id where p.studio_id = ?1 and p.archived_at is null and c.shoot_date <> '' and c.shoot_date in (select shoot_date from call_sheets where project_id = ?2) order by c.shoot_date, p.title, c.day_number`).bind(project.studio_id, project.id).all()).results;
  const both = rows.some((r) => r.project_id !== project.id) ? (await env.DB.prepare(`select a.id as mine, b.id as theirs, b.project_id, a.name from people a join people b on b.email = a.email and b.project_id <> a.project_id join projects p on p.id = b.project_id where a.project_id = ?1 and p.studio_id = ?2 and p.archived_at is null and a.status in (${list}) and b.status in (${list})`).bind(project.id, project.studio_id).all()).results : [];
  const off = (r, id) => mine(parseJson(r.data, {}), id)?.status === 'off'; const ours = rows.filter((r) => r.project_id === project.id); const out = [];
  for (const r of rows) { if (r.project_id === project.id) continue; const d = { ...DEFAULT_DATA, ...parseJson(r.data, {}) }; const day = ours.filter((o) => o.shoot_date === r.shoot_date); out.push({ projectId: r.project_id, title: r.title, date: r.shoot_date, dayNumber: r.day_number, general: d.general, wrap: d.wrap, location: d.location, both: [...new Set(both.filter((x) => x.project_id === r.project_id && !off(r, x.theirs) && day.some((o) => !off(o, x.mine))).map((x) => x.name))] }); }
  return json({ days: out });
}
/** Every call sheet someone was sent for one film, so they can show they were on that set. */
async function myDays({ env, actor, params }) {
  requireUser(actor); const p = await env.DB.prepare('select p.id, p.name, p.role, p.kind, p.department, p.call_offset, x.id as project_id, x.title from people p join projects x on x.id = p.project_id where p.id = ?1 and p.user_id = ?2 and x.archived_at is null').bind(params.id, actor.id).first(); if (!p) throw new HttpError(404, 'not_found', 'That isn\'t one of your projects.'); await needModule(env, 'cs_plus', p.project_id);
  const rows = (await env.DB.prepare(`select c.*, r.confirmed_at from call_sheet_recipients r join call_sheets c on c.id = r.call_sheet_id where r.person_id = ?1 and c.project_id = ?2 and c.status = 'published' order by c.shoot_date, c.day_number`).bind(p.id, p.project_id).all()).results; const days = [];
  for (const s of rows) { const k = (await sentCopy(env, s))?.payload; const line = k && [...k.cast, ...k.crew].find((x) => x.id === p.id); if (!line) continue; days.push({ id: s.id, dayNumber: k.sheet.dayNumber, date: k.sheet.date, unit: k.data.more?.unit ?? '', location: k.data.location, call: callFor(line, k.data, k.data.precalls?.[line.department] || 0), wrap: k.data.wrap, role: line.character ?? line.role, confirmed: Boolean(s.confirmed_at) }); }
  return json({ name: p.name, title: p.title, days });
}

export const csPlusRoutes = [
  { method: 'GET', path: '/api/callsheets/:id/plus', handler: getPlus },
  { method: 'POST', path: '/api/callsheets/:id/hospitals', handler: findHospitals, slow: true },
  { method: 'POST', path: '/api/callsheets/:id/hospital-ok', handler: checkHospital },
  { method: 'POST', path: '/api/callsheets/:id/fix', handler: fixSheet },
  { method: 'POST', path: '/api/callsheets/:id/test', handler: testLink },
  { method: 'POST', path: '/api/callsheets/:id/later', handler: sendLater },
  { method: 'DELETE', path: '/api/callsheets/:id/later', handler: dropLater },
  { method: 'POST', path: '/api/c/:token/answer', handler: answer },
  { method: 'POST', path: '/api/c/:token/contact', handler: contact },
  { method: 'GET', path: '/api/c/:token/day.ics', handler: calendar },
  { method: 'POST', path: '/api/projects/:id/callsheets/copy', handler: copySheet },
  { method: 'GET', path: '/api/projects/:id/shoot-days', handler: shootDays },
  { method: 'GET', path: '/api/me/work/:id/days', handler: myDays },
];
