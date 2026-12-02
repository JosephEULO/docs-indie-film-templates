// Per-person delivery dates and the statuses that follow from them.
// Defaults (from the onboarding flow): actors get their scenes 14 days after they're cut and the full copy
// 30 days after picture lock; crew get theirs 60 days after the first festival screening or public release,
// whichever comes first. One extension each, only until 7 days before the deadline.
import { parseJson } from './lib.js';

export const STAGES = ['Invite', 'Profile', 'Deal memo', 'Signing', 'Production', 'Delivery clock', 'Delivery', 'Credit', 'Complete'];
export const ONBOARDING_STATUSES = ['Invited', 'Profile complete', 'Memo sent', 'Memo agreed', 'Awaiting guardian', 'Awaiting countersign', 'Signed', 'Wrapped'];
export const SIGNED_STATUSES = ['Signed', 'Wrapped'];

const addDays = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400e3);

export function deliverySetting(person, project) {
  const defaults = parseJson(project.settings, {}).delivery?.[person.kind] ?? {};
  return { scenesOn: person.kind === 'actor', scenesDays: 14, fullTrigger: person.kind === 'actor' ? 'picture_lock' : 'festival_or_release',
    fullDays: person.kind === 'actor' ? 30 : 60, extensionDays: 30, fixedDate: null, backstop: null, ...defaults, ...parseJson(person.delivery, {}) };
}

const firstOf = (events, kinds) => events.filter((e) => kinds.includes(e.kind)).map((e) => e.happened_on).sort()[0] ?? null;

/** The person's delivery items with their due dates, and whether each is late. `today` is YYYY-MM-DD. */
export function deliveryPlan(person, project, events, deliveries, today) {
  const s = deliverySetting(person, project);
  const ext = parseJson(person.delivery, {}).extensionUsedDays || 0;
  const items = [];
  if (s.scenesOn) {
    const trigger = firstOf(events, ['scene_cut']);
    let due = trigger ? addDays(trigger, s.scenesDays) : null;
    if (due && s.backstop && s.backstop < due) due = s.backstop;
    items.push({ kind: 'scenes', label: 'Scenes', trigger, triggerLabel: 'their scenes are cut', due });
  }
  const triggerKinds = { picture_lock: ['picture_lock'], festival: ['festival'], release: ['release'], festival_or_release: ['festival', 'release'], scene_cut: ['scene_cut'] }[s.fullTrigger];
  let trigger = s.fullTrigger === 'fixed_date' ? s.fixedDate : firstOf(events, triggerKinds || []);
  let due = trigger ? addDays(trigger, (s.fullTrigger === 'fixed_date' ? 0 : s.fullDays) + ext) : null;
  if (s.backstop && (!due || s.backstop < due)) due = s.backstop;
  const triggerLabel = { picture_lock: 'picture lock', festival: 'the first festival screening', release: 'the public release', festival_or_release: 'the first festival screening or public release', scene_cut: 'their scenes are cut', fixed_date: 'a fixed date' }[s.fullTrigger];
  items.push({ kind: 'full', label: person.kind === 'actor' ? 'Full copy of their performance' : 'Copy of their work', trigger, triggerLabel, due });
  for (const it of items) {
    const d = deliveries.filter((x) => x.kind === it.kind).sort((a, b) => (a.delivered_at < b.delivered_at ? 1 : -1))[0];
    it.deliveredAt = d?.delivered_at ?? null;
    it.receivedAt = d?.received_at ?? null;
    it.late = Boolean(it.due && !it.deliveredAt && it.due < today);
    it.deliveredLate = Boolean(it.due && it.deliveredAt && it.deliveredAt.slice(0, 10) > it.due);
    it.daysLeft = it.due && !it.deliveredAt ? daysBetween(today, it.due) : null;
  }
  const notReleasing = events.some((e) => e.kind === 'not_releasing');
  return { setting: s, items, extensionUsed: ext > 0, notReleasing };
}

/** One status for the person's card, plus a side status, and which of the nine stages they're in. */
export function personState(person, plan) {
  const credit = parseJson(person.credit, {});
  let status = person.status;
  let side = person.side_status || null;
  if (status === 'Wrapped' || status === 'Signed') {
    const items = plan.items;
    const anyDue = items.some((i) => i.due);
    const allDelivered = items.every((i) => i.deliveredAt);
    const allReceived = items.every((i) => i.receivedAt);
    if (status === 'Wrapped') {
      if (allReceived) status = credit.live ? 'Complete' : credit.submitted ? 'Credit submitted' : 'Received';
      else if (allDelivered) status = 'Delivered';
      else status = anyDue ? 'Delivery due' : 'Awaiting release';
    }
    if (items.some((i) => i.late)) side = person.kind === 'actor' ? 'Deadline missed' : 'Delivery overdue';
    else if (side === 'Deadline missed' || side === 'Delivery overdue') side = null;
    if (person.kind === 'actor' && items.some((i) => i.deliveredLate) && person.side_status !== 'Image use restored') side = 'Deadline missed';
    if (person.side_status === 'Image use restored' && !items.some((i) => i.late)) side = 'Image use restored';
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
