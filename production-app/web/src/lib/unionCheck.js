// The union check (module 'union_check'), shared by the server, the app and the preview: whether the film needs an agreement with
// SAG-AFTRA, which one fits, and what that one asks for. Every limit and figure here was read on the union's own pages, or on SAGindie's
// (its guide for independent films), on CHECKED. "Check the latest" reads those pages again and says when one stops saying what's written
// here. It's a guide for a filmmaker, the union always has the last word, and the app sends the union nothing.
import { addDays } from '../../../worker/src/pay.js';
import { mergeFields, same } from './storyPlan.js';

export const CHECKED = '2026-12-27';
const K = 1e5;   // a thousand dollars, in cents
const HOME = 'https://www.sagaftra.org'; const page = (n) => `${HOME}/production-center/contract/${n}/getting-started`;
export const RULE_ONE = `${HOME}/contracts-industry-resources/global-rule-one`; export const ONLINE = `${HOME}/low-budget-contracts-0`; export const RATES_PAGE = 'https://www.sagindie.org/sagaftra/tv-theatrical-contract-2026/'; export const FAQ = 'https://www.sagindie.org/resources/faq/';

/** Where it will be seen, for the agreement that only allows some of them. */
export const SHOWS = [['festivals', 'Festivals'], ['online', 'Online, no charge to watch'], ['class', 'In a classroom'], ['theaters', 'Movie theaters'], ['sold', 'Streaming or sold']];
export const HAS = [['nudity', 'Nudity or simulated sex'], ['stunts', 'Dangerous stunts'], ['animation', 'Animation']];
export const LIMITS = { budget: 1e11, minutes: 1500, done: 60 };
export const EMPTY = { budget: null, minutes: null, usa: '', school: '', paid: '', asked: '', shows: [], has: [], none: '', firstDay: '', picked: '', done: [] };
export const FIELDS = Object.keys(EMPTY);
export const NAMES = { budget: 'the budget', minutes: 'the running time', usa: 'where it shoots', school: 'whether it\'s for a class', paid: 'whether it\'s sold already', asked: 'whether a union actor is wanted', shows: 'where it will be seen', has: 'what\'s in it', none: 'what\'s in it', firstDay: 'the first day of work', picked: 'the agreement', done: 'what\'s ticked off' };

/** Low enough for a no-budget film first. `max` is in cents and `look` is how the union's page says the limit. */
export const AGREEMENTS = [
  { id: 'student', name: 'Student Film Agreement', max: 35 * K, under: true, minutes: 35, minutesUnder: true, url: page(817), look: [/\$\s?35,000/], limit: 'Under $35,000 and under 35 minutes', about: 'For a film made for a class at an accredited school.', pay: '$125 a day, and it can be deferred.' },
  { id: 'micro', name: 'Micro-Budget Project Agreement', max: 20 * K, url: page(968), look: [/\$\s?20,000/], limit: '$20,000 or less', about: 'The simplest one, for small live action films. You apply online, and it\'s quicker than the others.', pay: 'You and the actor agree on it.' },
  { id: 'short', name: 'Short Project Agreement', max: 50 * K, minutes: 40, url: page(886), look: [/\$\s?50,000/], limit: '$50,000 or less, and 40 minutes or less', about: 'For short films.', pay: 'You and the actor agree on it.' },
  { id: 'ultra', name: 'Ultra Low Budget Project Agreement', max: 300 * K, url: page(819), look: [/\$\s?300,000/], limit: '$300,000 or less', about: 'For small features, shot entirely in the United States.', rate: 'ultra' },
  { id: 'moderate', name: 'Moderate Low Budget Project Agreement', max: 700 * K, under: true, url: page(815), look: [/\$\s?700,000/], limit: 'Under $700,000', about: 'For features, shot entirely in the United States. The limit goes up for diverse casting.', rate: 'moderate' },
  { id: 'low', name: 'Low Budget Theatrical Agreement', max: 2000 * K, under: true, url: page(814), look: [/\$\s?2,000,000/, /\$\s?2(?:\.0)? million/i], limit: 'Under $2,000,000', about: 'For features that open in movie theaters first, at least 80 minutes long, shot entirely in the United States.', rate: 'low' },
  { id: 'basic', name: 'Theatrical Agreement', max: null, url: page(818), look: [/\$\s?2,000,000/, /\$\s?2(?:\.0)? million/i, /basic agreement/i], limit: 'Over $2,000,000, or any budget when it shoots outside the United States', about: 'The full agreement.', pay: 'The union\'s full rates. Ask the union for the current ones.' },
];
export const agreement = (id) => AGREEMENTS.find((a) => a.id === id) ?? null;
/** The least each agreement pays, by the day the work happens. From RATES_PAGE. Days and weeks in dollars. */
const RATES = [['2026-07-01', { ultra: [257], moderate: [449, 1560], low: [834, 2896] }], ['2027-07-01', { ultra: [264], moderate: [462, 1607], low: [859, 2984] }], ['2028-07-01', { ultra: [272], moderate: [476, 1655], low: [885, 3073] }], ['2029-07-01', { ultra: [280], moderate: [491, 1705], low: [911, 3166] }]];
const RATES_END = '2030-06-30'; const usd = (n) => `$${n.toLocaleString('en-US')}`;
/** What the agreement pays at least, in words, for a shoot that starts on a day. */
export function payFor(a, start) {
  if (!a.rate) return a.pay; if (start && start > RATES_END) return 'The rates for that year aren\'t out yet. Ask the union.';
  const [d, w] = ([...RATES].reverse().find(([from]) => (start || CHECKED) >= from) ?? RATES[0])[1][a.rate]; return `At least ${usd(d)} a day${w ? `, or ${usd(w)} a week` : ''}${start ? '' : ' until June 30, 2027'}, plus about 22 percent for pension and health.`;
}

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max); const yes = (v) => (v === 'yes' || v === 'no' ? v : '');
const whole = (v, max, what) => { if (v === null || v === undefined || v === '') return null; const n = Math.round(Number(v)); if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(what); return n; };
const some = (v, list) => list.map(([k]) => k).filter((k) => Array.isArray(v) && v.includes(k));
/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanCheck(b) {
  const out = {};
  if ('budget' in b) out.budget = whole(b.budget, LIMITS.budget, 'Type the budget as a number, like 12000.'); if ('minutes' in b) out.minutes = whole(b.minutes, LIMITS.minutes, 'Type the running time in minutes.');
  for (const k of ['usa', 'school', 'paid', 'asked', 'none']) if (k in b) out[k] = yes(b[k]); if ('shows' in b) out.shows = some(b.shows, SHOWS); if ('has' in b) out.has = some(b.has, HAS);
  if ('firstDay' in b) out.firstDay = /^\d{4}-\d{2}-\d{2}$/.test(b.firstDay ?? '') && !Number.isNaN(Date.parse(b.firstDay)) ? b.firstDay : ''; if ('picked' in b) out.picked = agreement(b.picked)?.id ?? '';
  if ('done' in b) { const seen = new Set(); out.done = (Array.isArray(b.done) ? b.done : []).map((x) => ({ id: text(x?.id, 40), by: text(x?.by, 120), on: /^\d{4}-\d{2}-\d{2}$/.test(x?.on ?? '') ? x.on : '' })).filter((x) => x.id && !seen.has(x.id) && seen.add(x.id)).slice(0, LIMITS.done); }
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeCheck = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: ['done'], orders: ['shows', 'has'] }, from, mine, theirs);

// --- which one fits ----------------------------------------------------------------------------------------------------------------
const over = (n, max, under) => (under ? n >= max : n > max);
/** How one agreement sits with the film: `no` says why it can't be used, and `ask` says what isn't known yet. */
export function judge(a, f) {
  const no = []; const ask = []; const budget = () => { if (f.budget === null) ask.push('budget'); else if (a.max !== null && over(f.budget, a.max, a.under)) no.push(`The budget is over its limit. ${a.limit}.`); }; const inUsa = () => { if (!f.usa) ask.push('usa'); else if (f.usa === 'no') no.push('It has to be shot entirely in the United States.'); };
  if (a.id === 'student') { if (!f.school) ask.push('school'); else if (f.school === 'no') no.push('It\'s only for a film made for a class.'); }
  if (a.id !== 'basic') budget(); if (a.id !== 'basic') inUsa();
  if (a.minutes) { if (f.minutes === null) ask.push('minutes'); else if (over(f.minutes, a.minutes, a.minutesUnder)) no.push(`It's too long. ${a.limit}.`); }
  if (a.id === 'low') { if (f.minutes === null) ask.push('minutes'); else if (f.minutes < 80) no.push('It\'s for films of 80 minutes or more.'); if (!f.shows.length) ask.push('shows'); else if (!f.shows.includes('theaters')) no.push('It\'s for films that open in movie theaters.'); }
  if (a.id === 'micro') {
    if (f.has.length) no.push(`It can't have ${f.has.map((k) => ({ nudity: 'nudity or simulated sex', stunts: 'dangerous stunts', animation: 'animation' })[k]).join(' or ')}.`); else if (f.none !== 'yes') ask.push('has');
    if (f.shows.includes('sold') || f.shows.includes('theaters')) no.push('It covers festivals, showing it online at no charge, and classrooms. Selling it or a run in theaters needs another agreement.'); else if (!f.shows.length) ask.push('shows');
    if (!f.paid) ask.push('paid'); else if (f.paid === 'yes') no.push('Nobody can have paid already for the right to show it.');
  }
  return { a, no, ask, state: no.length ? 'no' : ask.length ? 'ask' : 'fits' };
}
/** Does the film need the union at all? A union actor, asked for or already on the project, is the whole answer. */
export function needOf(f, people) { if (people.length) return { need: 'yes', why: 'people' }; if (f.asked === 'yes') return { need: 'yes', why: 'asked' }; return { need: f.asked === 'no' ? 'no' : 'ask', why: '' }; }
/**
 * The first agreement that fits, the simplest one first. `first` names a simpler one that might still fit once `ask` is answered, so
 * nobody settles for a harder one because a question was left open.
 */
export function bestFor(f) {
  const all = AGREEMENTS.map((a) => judge(a, f)); const i = all.findIndex((x) => x.state === 'fits'); const maybe = all.find((x, n) => x.state === 'ask' && (i < 0 || n < i)) ?? null;
  // The full agreement takes any film, so it's only the answer once the smaller ones are ruled out.
  const best = i >= 0 && !(all[i].a.id === 'basic' && maybe) ? all[i] : null; return { all, best, first: maybe, ask: maybe ? maybe.ask : [] };
}
/** The one they're going with: their own pick while it still fits, or the best one. */
export const chosenFor = (f, r) => { const p = r.all.find((x) => x.a.id === f.picked); return p && p.state !== 'no' ? p : r.best; };

// --- what it asks for --------------------------------------------------------------------------------------------------------------
/** What to do for an agreement, in order. `at` is the screen of this app that has it. */
export function stepsFor(a) {
  const small = a.id === 'micro'; const steps = [];
  if (!small) steps.push(['company', 'Papers that show your company exists', 'business'], ['title', 'Proof that the script is yours to film', 'cot']);
  steps.push(['script', 'The script, as it will be shot', 'editor']);
  if (!small) steps.push(['days', 'A list of which actor works which day', 'schedule'], ['budget', 'The budget, line by line', 'budgets'], ['cast', 'The cast list as it stands now', 'cast']);
  steps.push(['apply', small ? 'Apply on the union\'s site' : 'Apply on the union\'s site, at least 4 to 6 weeks before anyone works', '']);
  if (!small) steps.push(['deposit', 'Put down a deposit if the union asks. It\'s often 40 to 100 percent of what the actors are paid, and it comes back', ''], ['payroll', 'Set up payroll. Union actors are paid as employees', 'business']);
  steps.push(['insurance', 'Get workers\' compensation and liability insurance', '']);
  steps.push(['cleared', 'The union says you\'re cleared to hire', '']);
  if (!small) steps.push(['contracts', 'A union contract with each actor, before they work', 'cast'], ['times', 'A time sheet for every actor, every day of the shoot', 'calls'], ['final', 'After the shoot: the final cast list and what it cost', 'binder']);
  return steps.map(([id, label, at]) => ({ id: `${a.id}:${id}`, label, at }));
}
export const isDone = (f, id) => f.done.some((x) => x.id === id);
export const clearedFor = (f, a) => Boolean(a) && isDone(f, `${a.id}:cleared`);
export const tick = (now, id, me, on) => ({ done: isDone(now, id) ? now.done.filter((x) => x.id !== id) : [...now.done, { id, by: me, on }] });
/** The first day anyone works, and the day to have applied by: six weeks before. A rehearsal or a travel day counts as work. */
export const firstDay = (f, dates = {}) => f.firstDay || dates.shootStart || '';
export const applyBy = (f, dates, a) => { const d = firstDay(f, dates); return d && a.id !== 'micro' ? addDays(d, -42) : ''; };
export const applyLast = (f, dates) => { const d = firstDay(f, dates); return d ? addDays(d, -28) : ''; };

// --- is it still right? ------------------------------------------------------------------------------------------------------------
/** Every page the answers rest on, and what each has to say for the answer here to still be right. */
export const PAGES = [{ id: 'rule', name: 'Global Rule One', url: RULE_ONE, look: [/basic minimum agreement/i], says: 'members only work for producers who have signed' },
  ...AGREEMENTS.map((a) => ({ id: a.id, name: a.name, url: a.url, look: a.look, says: a.limit })), { id: 'rates', name: 'Pay rates, from SAGindie', url: RATES_PAGE, look: [/\$\s?257\b/], and: [/\$\s?449\b/, /\$\s?834\b/], says: '$257, $449 and $834 a day' }];
/** A page's words without its code. */
export const wordsOf = (html) => String(html ?? '').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&#36;|&dollar;/g, '$').replace(/&#0?39;|&rsquo;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/**
 * What a page answered. 'same' is still what's written here, 'changed' means read it before relying on this, and 'unread' means nobody
 * could tell: the page didn't open, or it came back without the union's name on it.
 */
export function readPage(p, html) { const t = wordsOf(html); if (t.length < 200 || !/sag-?\s?aftra|sagindie/i.test(t)) return 'unread'; return p.look.some((r) => r.test(t)) && (p.and ?? []).every((r) => r.test(t)) ? 'same' : 'changed'; }
