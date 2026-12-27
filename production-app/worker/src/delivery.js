// Per-person delivery dates and the statuses that follow from them.
//
// Actors on the December 23, 2026 agreement (sections 1.1, 1.3 and 1.6):
// - Work copy (their footage and scenes): N days after principal photography is completed, or before the release,
//   whichever comes first. One extension, with written notice at least 7 days ahead, that can't move it past the release.
// - Final film: N days after the release. Only a late work copy revokes the use of their image.
// Until the shoot wraps, the date is worked out from the last scheduled shoot day and marked as expected; an expected
// date never counts as missed. The numbers are the blanks on their deal memo.
//
// Actors on the April 8, 2025 agreement: scenes 14 days after they're cut, the full copy 30 days after picture lock.
// Crew: 60 days after the first festival screening or public release, whichever comes first.
import { parseJson } from './lib.js';
import { documentFor } from './agreements.js';

export const STAGES = ['Invite', 'Profile', 'Deal memo', 'Signing', 'Production', 'Delivery clock', 'Delivery', 'Credit', 'Complete'];
export const ONBOARDING_STATUSES = ['Invited', 'Profile complete', 'Memo sent', 'Memo agreed', 'Awaiting guardian', 'Awaiting countersign', 'Signed', 'Wrapped'];
export const SIGNED_STATUSES = ['Signed', 'Wrapped'];

const addDays = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400e3);

/** The numbers a new actor's deal memo starts with. The project's settings can change them, and so can each memo. */
export const ACTOR_STANDARD = { workCopyDays: 90, finalFilmDays: 30, linkOpenDays: 30 };

export function actorStandard(project) {
  const d = parseJson(project.settings, {}).delivery?.actor ?? {};
  return Object.fromEntries(Object.entries(ACTOR_STANDARD).map(([k, v]) => [k, d[k] ?? v]));
}

/** True for actors whose agreement counts from the end of the shoot. */
export const countsFromShootEnd = (person) => person.kind === 'actor' && documentFor(person).version >= '2026-12-23';

export function deliverySetting(person, project) {
  if (countsFromShootEnd(person)) {
    const deal = parseJson(person.deal, {});
    const extensionDays = parseJson(person.delivery, {}).extensionDays ?? parseJson(project.settings, {}).delivery?.actor?.extensionDays ?? 30;
    return { fromShootEnd: true, extensionDays, ...Object.fromEntries(Object.entries(actorStandard(project)).map(([k, v]) => [k, deal[k] ?? v])) };
  }
  const defaults = parseJson(project.settings, {}).delivery?.[person.kind] ?? {};
  return { scenesOn: person.kind === 'actor', scenesDays: 14, fullTrigger: person.kind === 'actor' ? 'picture_lock' : 'festival_or_release',
    fullDays: person.kind === 'actor' ? 30 : 60, extensionDays: 30, fixedDate: null, backstop: null, ...defaults, ...parseJson(person.delivery, {}) };
}

/** What delivery dates count from: everything logged on the project, plus each call sheet's shoot day. */
export async function loadEvents(env, projectId) {
  return (await env.DB.prepare(`select kind, happened_on from project_events where project_id = ?1
    union all select 'shoot_day', shoot_date from call_sheets where project_id = ?1 and shoot_date <> ''`).bind(projectId).all()).results;
}

const firstOf = (events, kinds) => events.filter((e) => kinds.includes(e.kind)).map((e) => e.happened_on).sort()[0] ?? null;
const earliest = (...dates) => dates.filter(Boolean).sort()[0] ?? null;

/** When the shoot ended, or else the last day it's scheduled for (key dates or call sheets, whichever is later). */
export function shootEnd(project, events) {
  const scheduled = [parseJson(project.dates, {}).shootEnd, ...events.filter((e) => e.kind === 'shoot_day').map((e) => e.happened_on)].filter(Boolean).sort().at(-1) ?? null;
  return { wrapped: firstOf(events, ['wrap']), scheduled };
}

function shootEndItems(s, project, events, deliveries, ext, today) {
  const { wrapped, scheduled } = shootEnd(project, events);
  const released = firstOf(events, ['release']);
  // A planned release only counts while it's still ahead: once its day has passed, only a logged release does.
  const planned = parseJson(project.dates, {}).release;
  const plannedRelease = !released && planned >= today ? planned : null;
  const days = s.workCopyDays + ext;
  const firmDue = earliest(wrapped && addDays(wrapped, days), released && addDays(released, -1));
  const due = earliest(firmDue, !wrapped && scheduled && addDays(scheduled, days), plannedRelease && addDays(plannedRelease, -1));
  const releaseCap = released || plannedRelease ? addDays(released || plannedRelease, -1) : null;
  const items = [{ kind: 'scenes', label: 'Work copy (your footage and scenes)', trigger: wrapped, triggerLabel: 'the end of the shoot', due, firmDue, expected: due !== firmDue, revokes: true, releaseCap,
    terms: `${s.workCopyDays} days after the end of the shoot, or before the release, whichever comes first` }];
  // No release, no final film (1.6). The work copy is owed either way (1.1).
  if (released || !events.some((e) => e.kind === 'not_releasing') || deliveries.some((d) => d.kind === 'full')) {
    const finalFirm = released && addDays(released, s.finalFilmDays);
    const finalDue = finalFirm || (plannedRelease && addDays(plannedRelease, s.finalFilmDays));
    items.push({ kind: 'full', label: 'Final film', trigger: released, triggerLabel: 'the release', due: finalDue || null, firmDue: finalFirm || null, expected: finalDue !== finalFirm, revokes: false,
      terms: `${s.finalFilmDays} days after the release` });
  }
  return items;
}

function clockItems(person, s, events, ext) {
  const revokes = person.kind === 'actor';
  const items = [];
  if (s.scenesOn) {
    const trigger = firstOf(events, ['scene_cut']);
    let due = trigger ? addDays(trigger, s.scenesDays) : null;
    if (due && s.backstop && s.backstop < due) due = s.backstop;
    items.push({ kind: 'scenes', label: 'Scenes', trigger, triggerLabel: 'their scenes are cut', due, revokes, terms: `${s.scenesDays} days after their scenes are cut` });
  }
  const triggerKinds = { picture_lock: ['picture_lock'], festival: ['festival'], release: ['release'], festival_or_release: ['festival', 'release'], scene_cut: ['scene_cut'] }[s.fullTrigger];
  const trigger = s.fullTrigger === 'fixed_date' ? s.fixedDate : firstOf(events, triggerKinds || []);
  let due = trigger ? addDays(trigger, (s.fullTrigger === 'fixed_date' ? 0 : s.fullDays) + ext) : null;
  if (s.backstop && (!due || s.backstop < due)) due = s.backstop;
  const triggerLabel = { picture_lock: 'picture lock', festival: 'the first festival screening', release: 'the public release', festival_or_release: 'the first festival screening or public release', scene_cut: 'their scenes are cut', fixed_date: 'a fixed date' }[s.fullTrigger];
  items.push({ kind: 'full', label: person.kind === 'actor' ? 'Full copy of their performance' : 'Copy of their work', trigger, triggerLabel, due, revokes, terms: `${s.fullDays} days after ${triggerLabel}` });
  return items.map((i) => ({ ...i, firmDue: i.due, expected: false }));
}

/** The person's delivery items with their due dates, and whether each is late. `today` is YYYY-MM-DD. */
export function deliveryPlan(person, project, events, deliveries, today) {
  const s = deliverySetting(person, project);
  const ext = parseJson(person.delivery, {}).extensionUsedDays || 0;
  const items = s.fromShootEnd ? shootEndItems(s, project, events, deliveries, ext, today) : clockItems(person, s, events, ext);
  for (const it of items) {
    const d = deliveries.filter((x) => x.kind === it.kind).sort((a, b) => (a.delivered_at < b.delivered_at ? 1 : -1))[0];
    it.deliveredAt = d?.delivered_at ?? null;
    it.receivedAt = d?.received_at ?? null;
    it.late = Boolean(it.firmDue && !it.deliveredAt && it.firmDue < today);
    it.deliveredLate = Boolean(it.firmDue && it.deliveredAt && it.deliveredAt.slice(0, 10) > it.firmDue);
    it.daysLeft = it.due && !it.deliveredAt ? daysBetween(today, it.due) : null;
  }
  const notReleasing = events.some((e) => e.kind === 'not_releasing');
  return { setting: s, items, extensionUsed: ext > 0, extensionNotice: ext > 0 ? { days: ext, at: parseJson(person.delivery, {}).extensionNoticeAt ?? null } : null, notReleasing };
}

/** One status for the person's card, plus a side status, and which of the nine stages they're in. */
export function personState(person, plan) {
  const credit = parseJson(person.credit, {});
  let status = person.status;
  let side = person.side_status || null;
  if (status === 'Wrapped' || status === 'Signed') {
    const items = plan.items;
    const anyDue = items.some((i) => i.due && !(plan.setting.fromShootEnd && i.deliveredAt));
    const allDelivered = items.every((i) => i.deliveredAt);
    const allReceived = items.every((i) => i.receivedAt);
    if (status === 'Wrapped') {
      if (allReceived) status = credit.live ? 'Complete' : credit.submitted ? 'Credit submitted' : 'Received';
      else if (allDelivered) status = 'Delivered';
      else status = anyDue ? 'Delivery due' : 'Awaiting release';
    }
    if (items.some((i) => i.revokes && (i.late || (i.deliveredLate && person.side_status !== 'Image use restored')))) side = 'Deadline missed';
    else if (items.some((i) => i.late)) side = 'Delivery overdue';
    else if (side === 'Deadline missed' || side === 'Delivery overdue') side = null;
    if (!side && plan.extensionUsed) side = 'Extension granted';
    if (!side && plan.notReleasing) side = 'Not releasing';
  }
  const stageOf = {
    Invited: 0, 'Profile complete': 1, 'Memo sent': 2, 'Memo agreed': 3, 'Awaiting guardian': 3, 'Awaiting countersign': 3, Signed: 4, Wrapped: 5,
    'Awaiting release': 5, 'Delivery due': 5, Delivered: 6, Received: 7, 'Credit submitted': 7, Complete: 8,
  };
  const tone = { Complete: 'ok', Signed: 'ok', Received: 'ok', 'Credit submitted': 'ok', Delivered: 'ok', 'Awaiting guardian': 'warn', 'Awaiting countersign': 'warn',
    'Memo sent': 'info', 'Memo agreed': 'info', 'Profile complete': 'info', 'Delivery due': 'info', 'Awaiting release': 'info', Wrapped: 'info' }[status] || '';
  return { status, side, stage: stageOf[status] ?? 0, tone, sideTone: side === 'Deadline missed' || side === 'Delivery overdue' ? 'bad' : side ? 'info' : '' };
}

/** Reminder checkpoints for the producer: 30, 14, 7, 3 and 1 days out, and on the day. */
export const PRODUCER_CHECKPOINTS = [30, 14, 7, 3, 1, 0];
export const PERSON_CHECKPOINTS = [7, 0];
