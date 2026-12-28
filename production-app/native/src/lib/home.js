// Someone's own dashboard without a screen: what's waiting on them in plain words, and which days are still ahead of them.
import { clock, many } from './calls.js';
import { todayIs } from './dates.js';
import { day } from './schedule.js';
import { titleOf } from './datesBoard.js';
import { sentence } from '../../../web/src/lib/activity.js';

const list = (names, n) => (n > names.length ? `${names.join(', ')} and ${n - names.length} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
/** `ask` is what to do, `why` is about what, `to` is where it's done. The film's name is said on every one. */
const DATE = { lock: 'Lock the picture', release: 'Release the film' };
const WORDS = {
  access: (n) => [`Answer ${many(n.n, 'request')} for access`, 'They want to start a studio', '/admin/access', 'team'],
  reports: (n) => [n.n === 1 ? 'Look at a report' : `Look at ${n.n} reports`, 'Someone said something is wrong', '/admin/reports', 'flag'],
  deletions: (n) => [n.n === 1 ? 'Approve deleting an account' : `Approve deleting ${n.n} accounts`, 'It\'s erased on its date either way', '/admin/deletions', 'card'],
  news: (n) => (n.n === 1 ? [sentence(n.latest), 'New in the activity log', '/admin/activity', 'activity'] : [`Look at ${n.n} new things in the activity log`, `The latest: ${sentence(n.latest)}`, '/admin/activity', 'activity']),
  own_profile: () => ['Fill in your profile', 'Your roles and gear, once, for every project', '/profile', 'card'],
  profile: (n) => ['Fill in your details', `${n.project} invited you`, `/work/${n.personId}`, 'card'],
  memo: (n) => ['Read your deal memo', n.project, `/work/${n.personId}`, 'story'],
  sign: (n) => ['Sign your agreement', n.project, `/work/${n.personId}`, 'story'],
  rate: (n) => ['Accept your rate', n.project, `/work/${n.personId}`, 'pay'],
  card_back: (n) => [n.n === 1 ? 'Fix a timecard that was sent back' : `Fix ${n.n} timecards that were sent back`, n.project, `/work/${n.personId}`, 'clock'],
  receipt_back: (n) => [n.n === 1 ? 'Fix a receipt that was sent back' : `Fix ${n.n} receipts that were sent back`, n.project, n.personId ? `/work/${n.personId}` : `/project/${n.projectId}/expenses`, 'pay'],
  got_copy: (n) => ['Say you have your copy', n.project, `/work/${n.personId}`, 'delivery'],
  festival: (n) => [n.n === 1 ? `${n.project} got into ${n.name || 'a festival'}` : `${n.project} got into ${n.n} festivals`, 'Good news, with pictures and words to share', `/work/${n.personId}`, 'delivery'],
  credit_live: (n) => ['Say when your credit is live', n.project, `/work/${n.personId}`, 'delivery'],
  call: (n) => ['Confirm your call', `${n.project}, ${day(n.date)} at ${clock(n.call)}`, `/call/${n.id}`, 'clock'],
  countersign: (n) => [`Countersign for ${list(n.names, n.n)}`, n.project, `/project/${n.projectId}/cast`, 'team'],
  memo_change: (n) => [n.n === 1 ? `${n.names[0]} asked for a change to the deal memo` : `${list(n.names, n.n)} asked for changes to their deal memos`, n.project, `/project/${n.projectId}/cast`, 'team'],
  memo_out: (n) => [`Send ${list(n.names, n.n)} ${n.n === 1 ? 'a deal memo' : 'their deal memos'}`, n.project, `/project/${n.projectId}/cast`, 'team'],
  copies: (n) => [`Send ${list(n.names, n.n)} ${n.n === 1 ? 'their copy' : 'their copies'}`, `${n.project}, ${n.late ? 'was due' : n.n === 1 ? 'due' : 'the first is due'} ${day(n.due)}`, `/project/${n.projectId}/cast`, 'delivery'],
  cards: (n) => [`Check ${many(n.n, 'timecard')}`, n.project, `/project/${n.projectId}/pay`, 'clock'],
  date: (n) => [n.auto === 'right' ? `Renew ${n.name}` : ['festival', 'deliver', 'send', 'money'].includes(n.auto) ? titleOf(n) : DATE[n.auto] ?? n.title, `${n.project}, ${n.auto === 'right' ? (n.late ? 'it ran out' : 'it runs out') : n.late ? 'was due' : 'due'} ${day(n.due)}`, `/project/${n.projectId}/${{ festival: 'festivals', deliver: 'distribution', send: 'send_out', money: 'money' }[n.auto] ?? 'dates'}`, 'schedule'],
  archive: (n) => ['Keep an archive copy of the film', `${n.project} is finished`, `/project/${n.projectId}/archive`, 'delivery'],
  receipts: (n) => [`Check ${many(n.n, 'receipt')}`, n.project, `/project/${n.projectId}/expenses`, 'pay'],
};
export const say = (n) => { const w = WORDS[n.kind]?.(n); return w && { key: [n.kind, n.card ? n.projectId + n.card : n.personId ?? n.projectId ?? n.id ?? ''].join(), ask: w[0], why: w[1], to: w[2], icon: w[3], late: Boolean(n.late) }; };

/** Days still ahead. A night shoot stays up past midnight, until it wraps. */
export function ahead(days, now = new Date()) {
  const today = todayIs(now); const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1); const gone = todayIs(y);
  return days.filter((d) => d.date >= today || (d.date === gone && d.wrap > 1440 && now.getHours() * 60 + now.getMinutes() < d.wrap - 1440));
}
/** What the dashboard shows: the next day they're called, what's waiting on them (late things first, then their own), and the days after. */
export function board({ needs = [], days = [] }, { profile, now } = {}) {
  const left = ahead(days, now); const next = left.find((d) => d.sent) ?? null;
  const calls = left.filter((d) => d.confirmed === false && d !== next).map((d) => ({ ...d, kind: 'call' }));
  const own = (n) => (['news', 'access', 'reports', 'deletions'].includes(n.kind) || n.kind === 'call' || n.personId ? 0 : 1);
  const all = [...calls, ...(profile === false ? [{ kind: 'own_profile' }] : []), ...needs].map((n, i) => ({ n, i, w: say(n) })).filter((x) => x.w)
    .sort((a, b) => Number(b.w.late) - Number(a.w.late) || own(a.n) - own(b.n) || a.i - b.i);
  return { next, needs: all.map((x) => x.w), later: left.filter((d) => d !== next) };
}
const NUMBERS = ['Nothing', 'One thing', 'Two things', 'Three things', 'Four things', 'Five things', 'Six things', 'Seven things', 'Eight things', 'Nine things'];
export const headline = (n) => `${NUMBERS[n] ?? `${n} things`} ${n === 0 || n === 1 ? 'needs' : 'need'} you${n ? '' : ' right now'}`;
