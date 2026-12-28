// The five call sheet add-ons. Each has its own module switch and all start off:
//   cs_confirm   who opened and confirmed, resend to those who haven't, a log of every send
//   cs_sms       call times by text, only to people who said yes on their own page (needs a text provider)
//   cs_report    a production report for each call sheet, prefilled from it, then locked
//   cs_weather   weather, sunrise, sunset and a map link from the set location (free services, no key)
//   cs_templates a studio's reusable call sheet parts, usable by any project in that studio
import { json, readJson, HttpError, newId, nowIso, today, randomToken, sha256Hex, cleanText, parseJson } from '../lib.js';
import { needProject, needStudio, needModule, logStatement, moduleOn, requireUser } from '../access.js';
import { queueMail, flushOutbox, appLink, emailReady } from '../mail.js';
import { sheetContext, sheetPayload, sentCopy, cleanSheetData, DEFAULT_DATA } from './production.js';
import { findPlace } from '../geo.js';
import { takesFor } from './slate.js';
import { callFor, pinFor } from '../../../web/src/lib/callPlus.js';
import { dayCount } from '../../../web/src/lib/slate.js';

export { geocodeQueries } from '../geo.js';

const action = (asAdmin, name) => (asAdmin ? `admin_${name}` : name);

/** Minutes after midnight to "4:30 PM" (wraps past midnight). */
export function fmtTime(m) {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  let h = Math.floor(m / 60); const mi = m % 60; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${String(mi).padStart(2, '0')} ${ap}`;
}
const crewCall = (p, data) => callFor(p, data, data.precalls?.[p.department] || 0);
const multiline = (v, max) => String(v ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
const minsOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(48 * 60, n)) : null;
};
const intOrNull = (v, max) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : null;
};
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400e3);

function sheetData(sheet) { return { ...DEFAULT_DATA, ...parseJson(sheet.data, {}) }; }

// --- Extra links: used by production.js to open a sheet from a resend or a text ----------------------------------

/** The recipient row behind any link they were sent before the newest one. It opens the newest version. */
export async function extraLinkRecipient(env, tokenHash) {
  try {
    return (await env.DB.prepare(`select r.* from cs_link_tokens t join call_sheet_recipients r
      on r.call_sheet_id = t.call_sheet_id and r.person_id = t.person_id where t.token_hash = ?1`).bind(tokenHash).first()) || null;
  } catch { return null; } // table not there yet: there are no extra links
}

async function extraLink(env, sheetId, personId, version, channel) {
  const token = randomToken(24);
  return {
    link: appLink(env, `/c/${token}`),
    stmt: env.DB.prepare('insert into cs_link_tokens (token_hash, call_sheet_id, person_id, version, channel) values (?1, ?2, ?3, ?4, ?5)')
      .bind(await sha256Hex(token), sheetId, personId, version, channel),
  };
}

const sendLog = (env, { sheetId, personId, name, version, kind, channel, by }) =>
  env.DB.prepare('insert into cs_send_log (call_sheet_id, person_id, name, version, kind, channel, sent_by) values (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(sheetId, personId, name, version, kind, channel, by ?? null);

/**
 * Called by publishSheet once a version has gone out. Writes the send log, and when texting is switched on,
 * queues one text for each opted-in person on the sheet (and sends them if a text provider is set up).
 */
export async function afterPublish(env, { sheet, project, payload, sent, emailed, actor }) {
  const stmts = sent.map((r) => sendLog(env, { sheetId: sheet.id, personId: r.id, name: r.name, version: sheet.version, kind: 'publish', channel: emailed ? 'email' : 'link', by: actor?.id }));
  // The send log is a record only: if its table isn't there yet (code live before the Phase 2 tables), publishing still works.
  try { for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90)); } catch (e) { console.log(JSON.stringify({ where: 'cs_send_log', error: String(e?.message || e).slice(0, 200) })); }
  if (!(await moduleOn(env, 'cs_sms', project.id))) return {};
  const queued = await queueTexts(env, { sheet, project, payload, version: sheet.version });
  const sentTexts = await flushSms(env, sheet.id, project.id);
  return { texts: { queued, sent: sentTexts, providerReady: smsProviderReady(env) } };
}

// --- 1. Confirmations and resend (cs_confirm) ----------------------------------------------------------------

async function confirmations({ env, actor, params }) {
  const { sheet, project } = await sheetContext(env, actor, params.id);
  await needModule(env, 'cs_confirm', project.id);
  const recipients = (await env.DB.prepare(`select person_id, name, email, version, sent_at, first_viewed_at, view_count, confirmed_at from call_sheet_recipients
    where call_sheet_id = ?1 and version = ?2 order by name`).bind(sheet.id, sheet.version).all()).results;
  const log = (await env.DB.prepare('select person_id, version, kind, channel, at from cs_send_log where call_sheet_id = ?1 order by id').bind(sheet.id).all()).results;
  const rows = recipients.map((r) => ({
    personId: r.person_id, name: r.name, email: r.email, version: r.version, sentAt: r.sent_at,
    firstViewedAt: r.first_viewed_at, viewCount: r.view_count, confirmedAt: r.confirmed_at,
    sends: log.filter((l) => l.person_id === r.person_id).map((l) => ({ version: l.version, kind: l.kind, channel: l.channel, at: l.at })),
  }));
  return json({
    published: sheet.status === 'published' && sheet.version > 0, version: sheet.version, emailReady: await emailReady(env), recipients: rows,
    counts: { total: rows.length, opened: rows.filter((r) => r.firstViewedAt).length, confirmed: rows.filter((r) => r.confirmedAt).length },
  });
}

/**
 * Resends the current version to people who haven't opened it, or haven't confirmed it. Each person gets a new link
 * (only a hash of each link is kept, so the first one can't be sent again); their first link keeps working too.
 */
async function resend({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'producer');
  await needModule(env, 'cs_confirm', project.id);
  const b = await readJson(request);
  const who = ['unopened', 'unconfirmed'].includes(b.who) ? b.who : null;
  if (!who) return json({ error: 'Choose who to send it to again.' }, 400);
  if (sheet.status !== 'published' || !sheet.version) return json({ error: 'Publish this call sheet first.' }, 400);
  const rows = (await env.DB.prepare(`select person_id, name, email from call_sheet_recipients where call_sheet_id = ?1 and version = ?2
    and ${who === 'unopened' ? 'first_viewed_at is null' : 'confirmed_at is null'} order by name`).bind(sheet.id, sheet.version).all()).results;
  const ready = await emailReady(env);
  if (!rows.length) return json({ ok: true, resent: 0, emailed: ready, links: [] });
  const kind = who === 'unopened' ? 'resend_unopened' : 'resend_unconfirmed';
  const stamp = Date.now();
  const stmts = [], links = [];
  const dayLabel = `${project.title}, day ${sheet.day_number}${sheet.shoot_date ? ` (${sheet.shoot_date})` : ''}`;
  for (const r of rows) {
    const x = await extraLink(env, sheet.id, r.person_id, sheet.version, 'resend');
    stmts.push(x.stmt, sendLog(env, { sheetId: sheet.id, personId: r.person_id, name: r.name, version: sheet.version, kind, channel: ready ? 'email' : 'link', by: actor.id }));
    links.push({ personId: r.person_id, name: r.name, email: r.email, link: x.link });
    await queueMail(env, { to: r.email, kind: 'call_sheet', dedupeKey: `csr:${sheet.id}:${sheet.version}:${r.person_id}:${stamp}`,
      subject: `Reminder: call sheet for ${dayLabel}`,
      body: who === 'unopened'
        ? `Your call sheet for ${dayLabel} is waiting for you: ${x.link}`
        : `Please open your call sheet for ${dayLabel} and press "Confirm I got it": ${x.link}` });
  }
  stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'call_sheet_resent'),
    detail: { day: sheet.day_number, version: sheet.version, who, recipients: rows.length } }));
  await env.DB.batch(stmts);
  await flushOutbox(env, 50);
  return json({ ok: true, resent: rows.length, emailed: ready, links: ready ? [] : links });
}

// --- 2. Call times by text (cs_sms) ----------------------------------------------------------------------------

/** Twilio's text provider is ready when all three secrets are set in the Worker's settings. Nothing is hard-coded. */
export function smsProviderReady(env) {
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM);
}

/** Sends one text through Twilio's REST Messages API. TWILIO_FROM is a phone number, or a Messaging Service id (MG...). */
export async function sendViaTwilio(env, { to, body }) {
  const sid = String(env.TWILIO_ACCOUNT_SID);
  const form = new URLSearchParams({ To: to, Body: body });
  if (/^MG[0-9a-f]{32}$/i.test(String(env.TWILIO_FROM))) form.set('MessagingServiceSid', env.TWILIO_FROM); else form.set('From', env.TWILIO_FROM);
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${sid}:${env.TWILIO_AUTH_TOKEN}`)}`, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form.toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`The text provider answered ${res.status}${data.message ? `: ${String(data.message).slice(0, 120)}` : ''}`);
  return data.sid || null;
}

/** "+1 (555) 555-0123", "555-555-0123" -> "+15555550123". US numbers without a country code get +1. */
export function normalizePhone(v) {
  const raw = String(v ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
}

async function queueTexts(env, { sheet, project, payload, version }) {
  const consents = (await env.DB.prepare(`select c.person_id, c.phone from sms_consent c join people p on p.id = c.person_id
    where p.project_id = ?1 and c.opted_in = 1 and c.phone != ''`).bind(project.id).all()).results;
  const phoneOf = new Map(consents.map((c) => [c.person_id, c.phone]));
  const people = [
    ...payload.cast.map((c) => ({ id: c.id, name: c.name, call: callFor(c, payload.data) })),
    ...payload.crew.map((c) => ({ id: c.id, name: c.name, call: crewCall(c, payload.data) })),
  ].filter((p) => phoneOf.has(p.id));
  const title = project.title.length > 40 ? `${project.title.slice(0, 37).trim()}...` : project.title; // plain characters keep a text to one part
  const stmts = [];
  let queued = 0;
  for (const p of people) {
    const key = `sms:${sheet.id}:${version}:${p.id}`;
    if (await env.DB.prepare('select 1 as x from sms_outbox where dedupe_key = ?1').bind(key).first()) continue;
    const x = await extraLink(env, sheet.id, p.id, version, 'text');
    const body = `${title}, day ${sheet.day_number}${sheet.shoot_date ? ` (${sheet.shoot_date})` : ''}: your call is ${fmtTime(p.call)}. Call sheet: ${x.link} Reply STOP to opt out.`;
    stmts.push(x.stmt, env.DB.prepare('insert or ignore into sms_outbox (call_sheet_id, person_id, name, to_phone, body, version, dedupe_key) values (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
      .bind(sheet.id, p.id, p.name, phoneOf.get(p.id), body, version, key));
    queued++;
  }
  for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
  return queued;
}

/** Sends waiting texts for one call sheet, only while the switch is on and the provider is set up. */
async function flushSms(env, sheetId, projectId, max = 50) {
  if (!smsProviderReady(env) || !(await moduleOn(env, 'cs_sms', projectId))) return 0;
  const rows = (await env.DB.prepare(`select o.*, c.opted_in, c.phone as consent_phone from sms_outbox o left join sms_consent c on c.person_id = o.person_id
    where o.call_sheet_id = ?1 and o.status = 'queued' order by o.id limit ?2`).bind(sheetId, max).all()).results;
  let sent = 0;
  for (const m of rows) {
    if (m.opted_in !== 1) {
      await env.DB.prepare(`update sms_outbox set status = 'skipped', error = 'They turned texts off.' where id = ?1`).bind(m.id).run();
      continue;
    }
    try {
      const providerId = await sendViaTwilio(env, { to: m.consent_phone || m.to_phone, body: m.body });
      await env.DB.batch([
        env.DB.prepare(`update sms_outbox set status = 'sent', sent_at = ?2, provider_id = ?3, error = null where id = ?1`).bind(m.id, nowIso(), providerId),
        sendLog(env, { sheetId, personId: m.person_id, name: m.name, version: m.version, kind: 'text', channel: 'text', by: null }),
      ]);
      sent++;
    } catch (e) {
      await env.DB.prepare(`update sms_outbox set status = 'failed', error = ?2 where id = ?1`).bind(m.id, String(e.message || e).slice(0, 200)).run();
    }
  }
  return sent;
}

async function textsState(env, sheet, project) {
  const payload = await sheetPayload(env, sheet, project);
  const onSheet = [...payload.cast, ...payload.crew];
  const consents = (await env.DB.prepare(`select c.person_id from sms_consent c join people p on p.id = c.person_id where p.project_id = ?1 and c.opted_in = 1`).bind(project.id).all()).results;
  const yes = new Set(consents.map((c) => c.person_id));
  const texts = (await env.DB.prepare('select id, person_id, name, to_phone, body, version, status, error, created_at, sent_at from sms_outbox where call_sheet_id = ?1 order by id desc limit 200').bind(sheet.id).all()).results;
  return {
    providerReady: smsProviderReady(env), published: sheet.status === 'published' && sheet.version > 0, version: sheet.version,
    optedIn: onSheet.filter((p) => yes.has(p.id)).map((p) => p.name),
    notOptedIn: onSheet.filter((p) => !yes.has(p.id)).map((p) => p.name),
    texts: texts.map((t) => ({ id: t.id, personId: t.person_id, name: t.name, phone: t.to_phone, body: t.body, version: t.version, status: t.status, error: t.error, createdAt: t.created_at, sentAt: t.sent_at })),
  };
}

async function listTexts({ env, actor, params }) {
  const { sheet, project } = await sheetContext(env, actor, params.id, 'producer');
  await needModule(env, 'cs_sms', project.id);
  return json(await textsState(env, sheet, project));
}

/** "Text call times": queues any missing texts for the current version, retries failed ones if asked, sends what it can. */
async function sendTexts({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'producer');
  await needModule(env, 'cs_sms', project.id);
  const b = await readJson(request);
  if (sheet.status !== 'published' || !sheet.version) return json({ error: 'Publish this call sheet first. Texts carry the link to the published version.' }, 400);
  if (b.retryFailed) await env.DB.prepare(`update sms_outbox set status = 'queued', error = null where call_sheet_id = ?1 and version = ?2 and status = 'failed'`).bind(sheet.id, sheet.version).run();
  const payload = (await sentCopy(env, sheet))?.payload ?? await sheetPayload(env, sheet, project);   // the times that went out, not ones still being changed
  const queued = await queueTexts(env, { sheet, project, payload, version: sheet.version });
  const sent = await flushSms(env, sheet.id, project.id);
  await logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'call_sheet_texts'), detail: { day: sheet.day_number, version: sheet.version, queued, sent } }).run();
  return json({ ok: true, queued, sent, ...(await textsState(env, sheet, project)) });
}

async function myPerson(env, actor, personId) {
  requireUser(actor);
  const person = await env.DB.prepare('select * from people where id = ?1').bind(personId).first();
  if (!person || person.user_id !== actor.id) throw new HttpError(404, 'not_found', 'That isn\'t one of your projects.');
  const project = await env.DB.prepare('select * from projects where id = ?1 and archived_at is null').bind(person.project_id).first();
  if (!project) throw new HttpError(404, 'not_found', 'That project does not exist.');
  return { person, project };
}

async function getTextConsent({ env, actor, params }) {
  const { person, project } = await myPerson(env, actor, params.id);
  await needModule(env, 'cs_sms', project.id);
  const c = await env.DB.prepare('select * from sms_consent where person_id = ?1').bind(person.id).first();
  return json({ optedIn: c?.opted_in === 1, phone: c?.phone || person.phone || '', consentedAt: c?.opted_in === 1 ? c.consented_at : null, withdrawnAt: c?.withdrawn_at || null });
}

/** The person's own yes (or no) to call times by text. Only they can give it, on their own page. */
async function setTextConsent({ env, request, actor, params }) {
  const { person, project } = await myPerson(env, actor, params.id);
  await needModule(env, 'cs_sms', project.id);
  const b = await readJson(request);
  const now = nowIso();
  if (b.optIn) {
    const phone = normalizePhone(b.phone ?? person.phone);
    if (!phone) return json({ error: 'Add a mobile number that can get texts, with the country code if you\'re outside the US, like +1 555 555 0123.' }, 400);
    await env.DB.batch([
      env.DB.prepare(`insert into sms_consent (person_id, user_id, phone, opted_in, consented_at, withdrawn_at, updated_at) values (?1, ?2, ?3, 1, ?4, null, ?4)
        on conflict (person_id) do update set user_id = excluded.user_id, phone = excluded.phone, opted_in = 1, consented_at = excluded.consented_at, withdrawn_at = null, updated_at = excluded.updated_at`)
        .bind(person.id, actor.id, phone, now),
      logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'sms_consent_given', detail: { person: person.name } }),
    ]);
    return json({ ok: true, optedIn: true, phone, consentedAt: now });
  }
  await env.DB.batch([
    env.DB.prepare(`insert into sms_consent (person_id, user_id, phone, opted_in, withdrawn_at, updated_at) values (?1, ?2, '', 0, ?3, ?3)
      on conflict (person_id) do update set opted_in = 0, withdrawn_at = excluded.withdrawn_at, updated_at = excluded.updated_at`).bind(person.id, actor.id, now),
    env.DB.prepare(`update sms_outbox set status = 'skipped', error = 'They turned texts off.' where person_id = ?1 and status = 'queued'`).bind(person.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: 'sms_consent_withdrawn', detail: { person: person.name } }),
  ]);
  return json({ ok: true, optedIn: false, withdrawnAt: now });
}

// --- 3. Production report (cs_report) --------------------------------------------------------------------------

const SCENE_STATUSES = ['complete', 'partial', 'not_shot', ''];
const PEOPLE_STATUSES = ['present', 'late', 'absent'];

/** What the call sheet planned for the day: the prefilled half of the report. */
async function buildPlanned(env, sheet, project) {
  const payload = await sheetPayload(env, sheet, project);
  const data = payload.data;
  const setups = (await env.DB.prepare(`select s.letter, s.scene_number, s.description, s.est_minutes,
      (select count(*) from shots h where h.setup_id = s.id) as shots, (select count(*) from shots h where h.setup_id = s.id and h.done = 1) as done
      from setups s where s.project_id = ?1 and s.day_id = ?2 order by s.letter`).bind(project.id, sheet.id).all()).results;
  const sceneInfo = new Map(payload.scenes.map((s) => [s.number, s]));
  const numbers = [];
  for (const r of data.schedule) if (r.scene && !r.meal && !numbers.includes(r.scene)) numbers.push(r.scene);
  for (const s of setups) if (s.scene_number && !numbers.includes(s.scene_number)) numbers.push(s.scene_number);
  const scenes = numbers.map((n) => {
    const s = sceneInfo.get(n);
    const row = data.schedule.find((r) => r.scene === n);
    return { number: n, heading: s?.heading || row?.text || '', eighths: s?.eighths || 0 };
  });
  return {
    title: project.title, date: sheet.shoot_date, dayNumber: sheet.day_number, totalDays: sheet.total_days, version: sheet.version,
    general: data.general, shooting: data.shooting, wrap: data.wrap, location: data.location,
    scenes, plannedEighths: scenes.reduce((n, s) => n + (s.eighths || 0), 0),
    setups: setups.map((s) => ({ letter: s.letter, scene: s.scene_number, description: s.description, shots: s.shots, done: s.done })),
    shotsPlanned: setups.reduce((n, s) => n + s.shots, 0), shotsDone: setups.reduce((n, s) => n + s.done, 0),
    cast: payload.cast.map((c) => ({ id: c.id, name: c.name, role: c.character, call: callFor(c, data) })),
    crew: payload.crew.map((c) => ({ id: c.id, name: c.name, role: c.role, department: c.department, call: crewCall(c, data) })),
    ...(await soFar(env, sheet, project)),
  };
}
/** What the slate counted that day, and the film's totals over the days that already have a report. */
async function soFar(env, sheet, project) {
  const out = {}; if (await moduleOn(env, 'slate', project.id)) out.slate = dayCount(await takesFor(env, project.id), sheet.id);
  if (await moduleOn(env, 'cs_plus', project.id)) {
    const rows = (await env.DB.prepare('select r.actuals from production_reports r join call_sheets c on c.id = r.call_sheet_id where r.project_id = ?1 and c.day_number < ?2').bind(project.id, sheet.day_number).all()).results.map((r) => cleanActuals(parseJson(r.actuals, {})));
    if (rows.length) out.before = { days: rows.length, scenes: [...new Set(rows.flatMap((a) => a.scenes.filter((s) => s.status === 'complete').map((s) => s.number)))], pages: rows.reduce((n, a) => n + (a.pagesShot || 0), 0), setups: rows.reduce((n, a) => n + (a.setupsCompleted || 0), 0) };
  }
  return out;
}

function cleanActuals(b) {
  return {
    firstShot: minsOrNull(b.firstShot),
    meals: (Array.isArray(b.meals) ? b.meals.slice(0, 3) : []).map((m) => ({ start: minsOrNull(m?.start), end: minsOrNull(m?.end) })),
    cameraWrap: minsOrNull(b.cameraWrap),
    lastOut: minsOrNull(b.lastOut),
    scenes: (Array.isArray(b.scenes) ? b.scenes.slice(0, 120) : []).map((s) => ({
      number: cleanText(s?.number, 12), status: SCENE_STATUSES.includes(s?.status) ? s.status : '', note: cleanText(s?.note, 200),
    })).filter((s) => s.number),
    pagesShot: intOrNull(b.pagesShot, 9999),
    setupsCompleted: intOrNull(b.setupsCompleted, 999),
    people: (Array.isArray(b.people) ? b.people.slice(0, 300) : []).map((p) => ({
      id: cleanText(p?.id, 80), name: cleanText(p?.name, 100), status: PEOPLE_STATUSES.includes(p?.status) ? p.status : 'present', note: cleanText(p?.note, 200),
    })).filter((p) => p.id || p.name),
    injury: Boolean(b.injury),
    incidents: multiline(b.incidents, 3000),
    notes: multiline(b.notes, 3000),
  };
}

/** A draft follows the call sheet: everyone and every scene now on it gets a line, keeping what was already filled in. */
function mergeActuals(actuals, planned) {
  const a = cleanActuals(actuals || {});
  const people = [...planned.cast, ...planned.crew].map((p) => a.people.find((x) => x.id === p.id) || { id: p.id, name: p.name, status: 'present', note: '' });
  for (const x of a.people) if (!people.some((p) => p.id === x.id)) people.push(x);
  const scenes = planned.scenes.map((s) => a.scenes.find((x) => x.number === s.number) || { number: s.number, status: '', note: '' });
  for (const x of a.scenes) if (!scenes.some((s) => s.number === x.number)) scenes.push(x);
  return { ...a, people, scenes };
}

async function reportRow(env, sheetId) {
  return env.DB.prepare('select * from production_reports where call_sheet_id = ?1').bind(sheetId).first();
}

async function reportResponse(env, sheet, project) {
  const row = await reportRow(env, sheet.id);
  const locked = row?.status === 'locked';
  const planned = locked ? parseJson(row.planned, {}) : await buildPlanned(env, sheet, project);
  const stored = row ? parseJson(row.actuals, {}) : {};
  const actuals = locked ? cleanActuals(stored) : mergeActuals(stored, planned);
  const events = row ? (await env.DB.prepare('select action, reason, by_name, at from production_report_events where report_id = ?1 order by id').bind(row.id).all()).results : [];
  return {
    report: { exists: Boolean(row), status: row?.status || 'draft', lockedAt: row?.locked_at || null, updatedAt: row?.updated_at || null, actuals },
    planned, events,
  };
}

async function getReport({ env, actor, params }) {
  const { sheet, project } = await sheetContext(env, actor, params.id);
  await needModule(env, 'cs_report', project.id);
  return json(await reportResponse(env, sheet, project));
}

async function saveReport({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'editor');
  await needModule(env, 'cs_report', project.id);
  const b = await readJson(request, 256 * 1024);
  const row = await reportRow(env, sheet.id);
  if (row?.status === 'locked') return json({ error: 'This report is locked. A producer can unlock it to make changes.', code: 'locked' }, 409);
  const planned = await buildPlanned(env, sheet, project);
  const actuals = cleanActuals(b.actuals || {});
  const now = nowIso();
  const stmts = [env.DB.prepare(`insert into production_reports (id, call_sheet_id, project_id, planned, actuals, updated_by, updated_at) values (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    on conflict (call_sheet_id) do update set planned = excluded.planned, actuals = excluded.actuals, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
    .bind(row?.id || newId(), sheet.id, project.id, JSON.stringify(planned), JSON.stringify(actuals), actor.id, now)];
  if (!row) stmts.push(logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'production_report_started'), detail: { day: sheet.day_number } }));
  await env.DB.batch(stmts);
  return json({ ok: true, ...(await reportResponse(env, sheet, project)) });
}

async function lockReport({ env, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'producer');
  await needModule(env, 'cs_report', project.id);
  let row = await reportRow(env, sheet.id);
  if (row?.status === 'locked') return json({ error: 'This report is already locked.' }, 400);
  const planned = await buildPlanned(env, sheet, project);
  const actuals = mergeActuals(row ? parseJson(row.actuals, {}) : {}, planned);
  const id = row?.id || newId();
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare(`insert into production_reports (id, call_sheet_id, project_id, planned, actuals, status, locked_at, locked_by, updated_by, updated_at)
      values (?1, ?2, ?3, ?4, ?5, 'locked', ?6, ?7, ?7, ?6)
      on conflict (call_sheet_id) do update set planned = excluded.planned, actuals = excluded.actuals, status = 'locked', locked_at = excluded.locked_at,
        locked_by = excluded.locked_by, updated_at = excluded.updated_at`)
      .bind(id, sheet.id, project.id, JSON.stringify(planned), JSON.stringify(actuals), now, actor.id),
    env.DB.prepare(`insert into production_report_events (report_id, action, by_user, by_name) values (?1, 'locked', ?2, ?3)`).bind(id, actor.id, actor.name || ''),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'production_report_locked'), detail: { day: sheet.day_number } }),
  ]);
  return json({ ok: true, ...(await reportResponse(env, sheet, project)) });
}

async function unlockReport({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'producer');
  await needModule(env, 'cs_report', project.id);
  const b = await readJson(request);
  const reason = cleanText(b.reason, 300);
  const row = await reportRow(env, sheet.id);
  if (row?.status !== 'locked') return json({ error: 'This report isn\'t locked.' }, 400);
  if (reason.length < 3) return json({ error: 'Say why the report needs to change. The reason is kept with the report.' }, 400);
  await env.DB.batch([
    env.DB.prepare(`update production_reports set status = 'draft', locked_at = null, locked_by = null, updated_by = ?2, updated_at = ?3 where id = ?1`).bind(row.id, actor.id, nowIso()),
    env.DB.prepare(`insert into production_report_events (report_id, action, reason, by_user, by_name) values (?1, 'unlocked', ?2, ?3, ?4)`).bind(row.id, reason, actor.id, actor.name || ''),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'production_report_unlocked'), detail: { day: sheet.day_number, reason } }),
  ]);
  return json({ ok: true, ...(await reportResponse(env, sheet, project)) });
}

// --- 4. Weather, sunrise, sunset and map (cs_weather) ------------------------------------------------------------

const WMO = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow',
  73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorms', 96: 'Thunderstorms with hail', 99: 'Thunderstorms with hail',
};
const FORECAST_DAYS_AHEAD = 15; // Open-Meteo forecasts 16 days, today included
const PAST_DAYS = 60;

/** "2026-12-05T07:05" (local time from the forecast) -> "7:05 AM". */
function localIsoToClock(s) {
  const m = /T(\d{2}):(\d{2})/.exec(String(s || ''));
  return m ? fmtTime(Number(m[1]) * 60 + Number(m[2])) : '';
}

/** Sunrise and sunset for a date and place, worked out here (the sunrise equation), for dates too far out for a forecast. */
export function sunTimes(ymd, lat, lon, timeZone) {
  const rad = Math.PI / 180;
  const [y, mo, d] = ymd.split('-').map(Number);
  const jDate = Date.UTC(y, mo - 1, d) / 86400e3 + 2440587.5;
  const n = Math.ceil(jDate - 2451545.0 + 0.0008);
  const jStar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * lambda * rad);
  const sinDec = Math.sin(lambda * rad) * Math.sin(23.4397 * rad);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosW = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * sinDec) / (Math.cos(lat * rad) * cosDec);
  if (cosW < -1 || cosW > 1) return { sunrise: '', sunset: '' }; // midnight sun or polar night
  const w = Math.acos(cosW) / rad;
  const clock = (j) => {
    const date = new Date((j - 2440587.5) * 86400e3);
    let tz = timeZone;
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { tz = 'UTC'; }
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value), m = Number(parts.find((p) => p.type === 'minute')?.value);
    return fmtTime(h * 60 + m);
  };
  return { sunrise: clock(jTransit - w / 360), sunset: clock(jTransit + w / 360) };
}

/** Fills the sheet's weather, sunrise and sunset from its set location and shoot date, and keeps a map link. */
async function fillWeather({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'editor');
  await needModule(env, 'cs_weather', project.id);
  const b = await readJson(request);
  const data = sheetData(sheet);
  const location = cleanText(data.location, 400);
  if (!location) return json({ error: 'Add the set location first, then try again.', code: 'no_location' }, 400);
  if (!sheet.shoot_date) return json({ error: 'Set the shoot date first, then try again.', code: 'no_date' }, 400);
  const units = b.units === 'c' ? 'c' : b.units === 'f' ? 'f' : (data.geo?.units || 'f');
  let place;
  try { place = await findPlace(location, pinFor(data)); } catch {
    return json({ error: 'The map service didn\'t answer just now. Try again in a minute.', code: 'service_down' }, 502);
  }
  if (!place) return json({ error: `We couldn't find "${location}" on the map. Try the town or neighborhood on its own, like "Red Hook, Brooklyn".`, code: 'location_not_found' }, 422);

  const ahead = daysBetween(today(), sheet.shoot_date);
  let weather = null, sunrise = '', sunset = '', message = '';
  if (ahead > FORECAST_DAYS_AHEAD) {
    message = `${sheet.shoot_date} is more than 16 days away, too far out for a forecast. Sunrise and sunset are filled in. Try the weather again closer to the shoot.`;
  } else if (ahead < -PAST_DAYS) {
    message = 'That date is too far in the past for the weather. Sunrise and sunset are filled in.';
  } else {
    try {
      const q = new URLSearchParams({ latitude: String(place.lat), longitude: String(place.lon), daily: 'weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
        timezone: 'auto', start_date: sheet.shoot_date, end_date: sheet.shoot_date, temperature_unit: units === 'c' ? 'celsius' : 'fahrenheit' });
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
      const f = await res.json().catch(() => ({}));
      const i = (f.daily?.time || []).indexOf(sheet.shoot_date);
      if (res.ok && i >= 0) {
        const d = f.daily;
        const deg = units === 'c' ? '°C' : '°F';
        const bits = [WMO[d.weathercode?.[i]] || 'Mixed'];
        if (Number.isFinite(d.temperature_2m_max?.[i])) bits.push(`high ${Math.round(d.temperature_2m_max[i])}${deg}`);
        if (Number.isFinite(d.temperature_2m_min?.[i])) bits.push(`low ${Math.round(d.temperature_2m_min[i])}${deg}`);
        if (Number.isFinite(d.precipitation_probability_max?.[i])) bits.push(`${Math.round(d.precipitation_probability_max[i])}% chance of rain`);
        weather = bits.join(', ');
        sunrise = localIsoToClock(d.sunrise?.[i]);
        sunset = localIsoToClock(d.sunset?.[i]);
      } else {
        message = 'There\'s no forecast for that date yet. Sunrise and sunset are filled in. Try the weather again closer to the shoot.';
      }
    } catch {
      message = 'The weather service didn\'t answer just now, so only sunrise and sunset are filled in. Try again in a minute.';
    }
  }
  if (!sunrise || !sunset) { const s = sunTimes(sheet.shoot_date, place.lat, place.lon, place.timezone); sunrise = sunrise || s.sunrise; sunset = sunset || s.sunset; }

  const lat = Math.round(place.lat * 1e5) / 1e5, lon = Math.round(place.lon * 1e5) / 1e5;
  const geo = { lat, lon, place: place.label, timezone: place.timezone, mapUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`,
    forLocation: location, date: sheet.shoot_date, units, forecast: weather !== null, fetchedAt: nowIso() };
  const next = { ...data, sunrise, sunset, geo, ...(weather !== null ? { weather } : {}) };
  await env.DB.batch([
    env.DB.prepare('update call_sheets set data = ?2, updated_at = ?3 where id = ?1').bind(sheet.id, JSON.stringify(next), nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'call_sheet_weather_filled'), detail: { day: sheet.day_number, place: place.label, forecast: weather !== null } }),
  ]);
  return json({ ok: true, forecast: weather !== null, weather: next.weather, sunrise, sunset, place: place.label, mapUrl: geo.mapUrl, geo, message });
}

// --- 5. Studio call sheet templates (cs_templates) ---------------------------------------------------------------

/** The reusable parts of a sheet: never the date, the location or anyone on it. */
function templateFromData(d) {
  const off = (v) => Math.max(-720, Math.min(1440, Math.round(Number(v) || 0)));
  return {
    layout: d.layout, hidden: d.hidden || [], notes: d.notes || {}, precalls: d.precalls || {}, banner: d.banner || '', walkie: d.walkie || '',
    ...(d.more && { more: { banners: d.more.banners, safety: d.more.safety, quote: d.more.quote } }), general: d.general, shootingOffset: off(d.shooting - d.general), wrapOffset: off(d.wrap - d.general),
    schedule: (d.schedule || []).slice(0, 40).map((r) => ({ offset: off(r.time - d.general), meal: Boolean(r.meal), text: r.scene && !r.meal ? '' : cleanText(r.text, 200) })),
  };
}

function dataFromTemplate(tpl, old) {
  const general = Number.isFinite(tpl.general) ? tpl.general : old.general;
  return cleanSheetData({
    layout: tpl.layout, hidden: tpl.hidden, notes: tpl.notes, precalls: tpl.precalls, banner: tpl.banner, walkie: tpl.walkie, ...(tpl.more && { more: tpl.more }),
    general, shooting: general + (tpl.shootingOffset || 0), wrap: general + (tpl.wrapOffset || 0),
    schedule: (tpl.schedule || []).map((r) => ({ time: general + (r.offset || 0), scene: '', text: r.text || '', setups: '', meal: Boolean(r.meal) })),
  }, old);
}

const templateSummary = (t) => {
  const d = parseJson(t.data, {});
  return { id: t.id, name: t.name, createdAt: t.created_at, updatedAt: t.updated_at, general: d.general ?? null,
    scheduleRows: (d.schedule || []).length, hidden: d.hidden || [], notes: Object.values(d.notes || {}).filter(Boolean).length };
};

async function listTemplates({ env, actor, params }) {
  const { project } = await needProject(env, actor, params.id);
  await needModule(env, 'cs_templates', project.id);
  const rows = (await env.DB.prepare('select * from cs_templates where studio_id = ?1 order by name collate nocase').bind(project.studio_id).all()).results;
  return json({ templates: rows.map(templateSummary) });
}

async function saveTemplate({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'editor');
  await needModule(env, 'cs_templates', project.id);
  const b = await readJson(request);
  const name = cleanText(b.name, 60);
  if (name.length < 2) return json({ error: 'Give the template a name.' }, 400);
  const tpl = JSON.stringify(templateFromData(sheetData(sheet)));
  const existing = await env.DB.prepare('select id from cs_templates where studio_id = ?1 and name = ?2 collate nocase').bind(project.studio_id, name).first();
  if (existing && !b.replace) return json({ error: `This studio already has a template called "${name}".`, code: 'name_taken' }, 409);
  const id = existing?.id || newId();
  await env.DB.batch([
    existing
      ? env.DB.prepare('update cs_templates set data = ?2, updated_at = ?3 where id = ?1').bind(id, tpl, nowIso())
      : env.DB.prepare('insert into cs_templates (id, studio_id, name, data, created_by) values (?1, ?2, ?3, ?4, ?5)').bind(id, project.studio_id, name, tpl, actor.id),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, existing ? 'cs_template_replaced' : 'cs_template_saved'), detail: { name, day: sheet.day_number } }),
  ]);
  return json({ ok: true, id, name });
}

async function studioTemplate(env, studioId, templateId) {
  const t = await env.DB.prepare('select * from cs_templates where id = ?1 and studio_id = ?2').bind(String(templateId || ''), studioId).first();
  if (!t) throw new HttpError(404, 'not_found', 'That template doesn\'t exist in this studio.');
  return t;
}

async function applyTemplate({ env, request, actor, params }) {
  const { sheet, project, asAdmin } = await sheetContext(env, actor, params.id, 'editor');
  await needModule(env, 'cs_templates', project.id);
  const b = await readJson(request);
  const t = await studioTemplate(env, project.studio_id, b.templateId);
  const data = dataFromTemplate(parseJson(t.data, {}), sheetData(sheet));
  await env.DB.batch([
    env.DB.prepare('update call_sheets set data = ?2, updated_at = ?3 where id = ?1').bind(sheet.id, JSON.stringify(data), nowIso()),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'cs_template_applied'), detail: { name: t.name, day: sheet.day_number } }),
  ]);
  return json({ ok: true, data });
}

/** A new shoot day that starts from a template. */
async function newDayFromTemplate({ env, request, actor, params }) {
  const { project, asAdmin } = await needProject(env, actor, params.id, 'editor');
  await needModule(env, 'calls', project.id);
  await needModule(env, 'cs_templates', project.id);
  const b = await readJson(request);
  const t = await studioTemplate(env, project.studio_id, b.templateId);
  const last = await env.DB.prepare('select max(day_number) as n, max(total_days) as t from call_sheets where project_id = ?1').bind(project.id).first();
  const day = (last.n || 0) + 1;
  const total = Math.max(day, last.t || day);
  const id = newId();
  const data = dataFromTemplate(parseJson(t.data, {}), { ...DEFAULT_DATA });
  await env.DB.batch([
    env.DB.prepare('insert into call_sheets (id, project_id, day_number, total_days, shoot_date, data) values (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(id, project.id, day, total, /^\d{4}-\d{2}-\d{2}$/.test(b.date ?? '') ? b.date : '', JSON.stringify(data)),
    logStatement(env, { actor, studioId: project.studio_id, projectId: project.id, action: action(asAdmin, 'call_sheet_from_template'), detail: { name: t.name, day } }),
  ]);
  return json({ id, dayNumber: day });
}

async function templateForStudioProducer(env, actor, id) {
  requireUser(actor);
  await needModule(env, 'cs_templates');
  const t = await env.DB.prepare('select * from cs_templates where id = ?1').bind(id).first();
  if (!t) throw new HttpError(404, 'not_found', 'That template doesn\'t exist.');
  const s = await needStudio(env, actor, t.studio_id, 'producer');
  return { t, ...s };
}

async function renameTemplate({ env, request, actor, params }) {
  const { t, asAdmin } = await templateForStudioProducer(env, actor, params.id);
  const b = await readJson(request);
  const name = cleanText(b.name, 60);
  if (name.length < 2) return json({ error: 'Give the template a name.' }, 400);
  const clash = await env.DB.prepare('select id from cs_templates where studio_id = ?1 and name = ?2 collate nocase and id != ?3').bind(t.studio_id, name, t.id).first();
  if (clash) return json({ error: `This studio already has a template called "${name}".`, code: 'name_taken' }, 409);
  await env.DB.batch([
    env.DB.prepare('update cs_templates set name = ?2, updated_at = ?3 where id = ?1').bind(t.id, name, nowIso()),
    logStatement(env, { actor, studioId: t.studio_id, action: action(asAdmin, 'cs_template_renamed'), detail: { from: t.name, to: name } }),
  ]);
  return json({ ok: true });
}

async function deleteTemplate({ env, actor, params }) {
  const { t, asAdmin } = await templateForStudioProducer(env, actor, params.id);
  await env.DB.batch([
    env.DB.prepare('delete from cs_templates where id = ?1').bind(t.id),
    logStatement(env, { actor, studioId: t.studio_id, action: action(asAdmin, 'cs_template_deleted'), detail: { name: t.name } }),
  ]);
  return json({ ok: true });
}

export const csAddonRoutes = [
  { method: 'GET', path: '/api/callsheets/:id/confirmations', handler: confirmations },
  { method: 'POST', path: '/api/callsheets/:id/resend', handler: resend },
  { method: 'GET', path: '/api/callsheets/:id/texts', handler: listTexts },
  { method: 'POST', path: '/api/callsheets/:id/texts', handler: sendTexts },
  { method: 'GET', path: '/api/me/work/:id/text-consent', handler: getTextConsent },
  { method: 'PUT', path: '/api/me/work/:id/text-consent', handler: setTextConsent },
  { method: 'GET', path: '/api/callsheets/:id/report', handler: getReport },
  { method: 'PUT', path: '/api/callsheets/:id/report', handler: saveReport },
  { method: 'POST', path: '/api/callsheets/:id/report/lock', handler: lockReport },
  { method: 'POST', path: '/api/callsheets/:id/report/unlock', handler: unlockReport },
  { method: 'POST', path: '/api/callsheets/:id/weather', handler: fillWeather },
  { method: 'GET', path: '/api/projects/:id/cs-templates', handler: listTemplates },
  { method: 'POST', path: '/api/callsheets/:id/templates', handler: saveTemplate },
  { method: 'POST', path: '/api/callsheets/:id/apply-template', handler: applyTemplate },
  { method: 'POST', path: '/api/projects/:id/callsheets/from-template', handler: newDayFromTemplate },
  { method: 'PATCH', path: '/api/cs-templates/:id', handler: renameTemplate },
  { method: 'DELETE', path: '/api/cs-templates/:id', handler: deleteTemplate },
];
