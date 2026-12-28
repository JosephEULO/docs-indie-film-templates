// What's waiting on someone, worked out from the state things are already in. Nothing here is stored, so nothing can go stale.
// The app turns each `kind` into words. Kept apart from the database so the preview uses the same rules.
import { SIGNED_STATUSES } from './delivery.js';

export const SOON = 14; // days ahead a copy someone is owed starts to show

/** The newest copy of each kind they were sent, when they haven't said they have it or that something's wrong with it. */
const unanswered = (deliveries) => ['scenes', 'full', 'unfinished'].map((k) => deliveries.filter((d) => d.kind === k).sort((a, b) => (a.delivered_at < b.delivered_at ? 1 : -1))[0]).filter((d) => d && !d.received_at && !d.problem);

/** For someone on a project as cast or crew. `rate` is { accepted } or null; `cards` and `receipts` count what was sent back to them. */
export function yourNeeds({ status, deliveries = [], credit = {}, rate = null, cards = 0, receipts = 0 }) {
  const step = { Invited: 'profile', 'Memo sent': 'memo', 'Memo agreed': 'sign' }[status];
  return [
    step && { kind: step },
    rate && !rate.accepted && !['Invited', 'Profile complete'].includes(status) && { kind: 'rate' },
    cards > 0 && { kind: 'card_back', n: cards },
    receipts > 0 && { kind: 'receipt_back', n: receipts },
    unanswered(deliveries).length > 0 && { kind: 'got_copy' },
    credit.submitted && !credit.live && { kind: 'credit_live' },
  ].filter(Boolean);
}

/** For a project's owner and producers. `people` each carry { name, status, asked, items } where items come from their delivery plan. */
export function teamNeeds({ people = [], cards = 0, receipts = 0 }) {
  const who = (kind, list) => list.length > 0 && { kind, n: list.length, names: list.slice(0, 3).map((p) => p.name) };
  const owed = people.filter((p) => SIGNED_STATUSES.includes(p.status)).flatMap((p) => p.items.filter((i) => i.due && !i.deliveredAt && i.daysLeft <= SOON).map((i) => ({ name: p.name, due: i.due, late: i.late })));
  const first = [...owed].sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  return [
    who('countersign', people.filter((p) => p.status === 'Awaiting countersign')),
    who('memo_change', people.filter((p) => p.status === 'Memo sent' && p.asked)),
    who('memo_out', people.filter((p) => p.status === 'Profile complete')),
    first && { ...who('copies', [...new Set(owed.map((o) => o.name))].map((name) => ({ name }))), due: first.due, late: owed.some((o) => o.late) },
    cards > 0 && { kind: 'cards', n: cards },
    receipts > 0 && { kind: 'receipts', n: receipts },
  ].filter(Boolean);
}
