// Cast & Crew without a screen: the choices on a deal memo, where someone is on the way from invite to credit, and what's due to them.
import { day } from './schedule.js';

export const STAGES = ['Invite', 'Profile', 'Deal memo', 'Signing', 'Production', 'Delivery clock', 'Delivery', 'Credit', 'Complete'];
/** Which page's colour each stage is drawn in, the same colours as the schedule strip. */
export const STAGE_TRACK = ['prep', 'prep', 'prep', 'prep', 'shoot', 'post', 'delivery', 'delivery', 'delivery'];
export const EVENTS = [['scene_cut', 'Scenes cut'], ['picture_lock', 'Picture lock'], ['festival', 'First festival screening'], ['release', 'Public release'], ['not_releasing', 'Not releasing'], ['wrap', 'Wrap']];
export const COMP = [['ownership_equity', 'Ownership equity'], ['credit', 'Credit'], ['deferred', 'Deferred pay'], ['profit', 'Profit share'], ['work_exchange', 'Work exchange'], ['investment', 'Investment'], ['day_rate', 'Day rate']];
export const CREW_ROLES = ['Writer', 'Director', 'Producer', 'Cinematographer', 'Editor/Colorist', 'Sound Designer', 'Actor', 'PA', '1st AD', 'Grip/Electric', 'Sound Mixer', 'Boom Op', 'HMU', '1st AC', 'Craft Services', 'Script Supervisor', 'Other'];
export const ROLE_TYPES = ['Lead', 'Supporting', 'Background', 'Under-five'];
export const PAYOUTS = [['quarterly', 'Quarterly'], ['semi-annually', 'Semi-annually'], ['annually', 'Annually']];
export const TRIGGERS = [['scene_cut', 'Their scenes are cut'], ['picture_lock', 'Picture lock'], ['festival', 'First festival screening'], ['release', 'Public release'], ['festival_or_release', 'Festival or release, whichever is first'], ['fixed_date', 'A fixed date']];
export const COPIES = [['scenes', 'Scenes'], ['full', 'Full copy'], ['unfinished', 'Unfinished']];

export const doing = (p) => p.role || (p.kind === 'actor' ? 'Cast' : 'Crew');
const days = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
/** The next thing owed to them, in a few words. */
export function nextDue(p) {
  const { items } = p.delivery; const next = items.filter((x) => x.due && !x.deliveredAt).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  if (next) return { what: next.label, when: next.late ? `${day(next.due)}, late` : `${day(next.due)}, ${days(next.daysLeft)}`, late: next.late };
  return p.status === 'Signed' && items.length && items.every((x) => x.deliveredAt) ? { what: 'Delivered', when: '' } : null; // after wrap, the status says it
}
export function owedLine(i) {
  if (i.deliveredAt) return `Delivered ${day(i.deliveredAt)}${i.receivedAt ? ', and they have it' : ''}`;
  return i.due ? (i.late ? `Was due ${day(i.due)}` : `Due ${day(i.due)}, ${days(i.daysLeft)}`) : `Clock starts at ${i.triggerLabel}`;
}
/** Where things stand once someone has wrapped. `producer` is whoever sends the copies and submits the credit. */
export function afterWrap(p, producer) {
  const says = {
    'Awaiting release': 'They\'ve wrapped. Their date starts once what it counts from is logged.',
    'Delivery due': producer ? 'They\'ve wrapped. Send their copy before it\'s due.' : 'They\'ve wrapped. A producer sends their copies.',
    Delivered: 'Their copy is with them. They say they have it on their own page, and then their credit is next.',
    Received: producer ? 'They have everything. Submit their credit next.' : 'They have everything. A producer submits their credit next.',
    'Credit submitted': 'Their credit is submitted. They say when it\'s live.',
    Complete: 'All done. They have their copy, and their credit is live.',
  };
  return says[p.status] || (producer ? 'They\'ve wrapped.' : says['Delivery due']);
}
/** The counts at the top are filters too, so each one is worked out the way the server counts it. */
export const FILTERS = [
  { id: 'sign', label: 'To sign', of: (p) => ['Invited', 'Profile complete', 'Memo sent', 'Memo agreed', 'Awaiting countersign'].includes(p.status) },
  { id: 'guardian', label: 'Awaiting guardian', of: (p) => p.status === 'Awaiting guardian' },
  { id: 'due', label: 'Due in 30 days', of: (p) => p.delivery.items.some((i) => i.daysLeft !== null && i.daysLeft >= 0 && i.daysLeft <= 30) },
  { id: 'late', label: 'Overdue', alert: true, of: (p) => p.side === 'Deadline missed' || p.side === 'Delivery overdue' },
  { id: 'credit', label: 'Credit pending', of: (p) => ['Received', 'Credit submitted'].includes(p.status) },
];
const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const totalOf = (d) => (Number(d.laborValue) || 0) + (Number(d.kitValue) || 0);
export function totalLine(d) { const t = totalOf(d); return `Total contribution ${money(t)}${(d.compensation || []).includes('investment') ? `. Investment payout at 1.3 times: ${money(Math.round(t * 130) / 100)}` : ''}`; }

/** A deal memo as plain lines, for whoever is reading it and not filling it in. */
export function memoLines(p) {
  const d = p.deal || {}; const comp = d.compensation || []; const crew = p.kind === 'crew';
  return [
    ['Pay and terms', comp.map((k) => COMP.find(([x]) => x === k)?.[1]).filter(Boolean).join(', ')],
    ['Equity', d.equityPct != null && `${d.equityPct}%`], ['Deferred', d.deferredAmount != null && money(d.deferredAmount)], ['Profit share', d.profitPct != null && `${d.profitPct}%`],
    ['Exchange', d.workExchange], ['Paid out', PAYOUTS.find(([k]) => k === d.payoutSchedule)?.[1]],
    ['Roles', d.roles?.join(', ')], ['Work', d.scopeOfWork], ['Contribution', crew && d.totalContribution ? money(d.totalContribution) : ''], ['Payout', comp.includes('investment') && d.investmentPayout ? money(d.investmentPayout) : ''],
    ['Credit as', d.creditAs], ['Notice', d.terminationDays != null && `${d.terminationDays} days`], ['Arbitration', d.arbitrationRules], ['Work copy', d.workCopyTimeframe],
    ['Company', d.productionCompany], ['Producer', d.producerName], ['Locations', d.locations], ['Law', [d.jurisdictionCounty, d.jurisdictionState].filter(Boolean).join(', ')], ['IP owner', d.ipOwner],
  ].filter(([, v]) => v);
}
/** Minutes from the general call, as someone would say it. A phone's number pad has no minus sign, so these are picked, not typed. */
export const offsetLine = (m) => { const n = Math.abs(m); if (!n) return 'With the general call'; const h = Math.floor(n / 60); const r = n % 60; return `${[h && `${h} hr`, r && `${r} min`].filter(Boolean).join(' ')} ${m < 0 ? 'earlier' : 'later'}`; };
export const offsets = (now = 0) => { const all = Array.from({ length: 33 }, (_, i) => (i - 16) * 15); if (!all.includes(now)) all.push(now); return all.sort((a, b) => a - b).map((m) => [m, offsetLine(m)]); };
const WHO = { person: 'Signed by', guardian: 'Guardian', producer: 'Producer' };
export const signedLine = (s) => [WHO[s.signer] ?? s.signer, `${s.signer_name}, ${day(s.signed_at)}`];
