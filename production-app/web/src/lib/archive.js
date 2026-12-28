// The archive copy of a finished film (module 'archive'): the film, the final script, the poster and the credits, kept after the project
// is over. It never holds a phone number, an address, pay or a guardian's details. Shared by the server and the app.
import { emptyTitlePage, TYPES } from './screenplay.js';

export const HOLDS = [['film', 'The finished film'], ['script', 'The final script'], ['poster', 'The poster'], ['credits', 'The credits']];
export const LEAVES = ['Phone numbers and email addresses', 'Home addresses', 'Pay, budgets and receipts', 'Parents\' and guardians\' details', 'Agreements and signatures'];
export const NAMES = Object.fromEntries(HOLDS.map(([k, v]) => [k, v.replace(/^The/, 'the')]));

const EMAIL = /[^\s<>()@]+@[^\s<>()@]+\.[a-z]{2,}/gi; const PHONE = /(?:\+|\()?\d[\d\s().-]{7,}\d/g; const STREET = /\b\d{1,6}\s+(?:[\p{L}'.-]+\s+){1,4}(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|place|pl|way|terrace|highway|hwy|parkway|pkwy)\b\.?|\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/iu;
const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}@]/gu, '');
/** A front page without anybody's details. A line with an address on it goes whole, and so does one that was only a phone number or an email. */
export function scrub(text) {
  return String(text ?? '').split('\n').filter((l) => !STREET.test(l)).map((l) => { const t = l.replace(EMAIL, '').replace(PHONE, ''); return t === l ? l : /^[\s\W]*(?:tel|telephone|phone|cell|mobile|fax|email|e-mail|contact)?[\s\W]*$/i.test(t) ? '' : t.replace(/\s+/g, ' ').replace(/[\s,;:|(-]+$/, '').trim(); }).filter((l, i, all) => l.trim() || (all.length > 1 && i > 0 && i < all.length - 1 && !l)).join('\n').trim();
}
/** The script as it's kept: the words on the page and the scene numbers. The contact lines go, and so do the marks for revisions and beats. */
export function cleanScript(doc) {
  const tp = { ...emptyTitlePage() }; for (const k of Object.keys(tp)) tp[k] = k === 'contact' ? '' : scrub(doc?.titlePage?.[k]); const contact = String(doc?.titlePage?.contact ?? '').split('\n').map(plain).filter((l) => l.length > 5);
  for (const k of ['credit', 'author', 'source', 'draftDate']) tp[k] = tp[k].split('\n').filter((l) => k === 'author' || !contact.includes(plain(l))).join('\n');
  let begun = false; const elements = []; for (const e of doc?.elements ?? []) { if (!e || !TYPES.includes(e.type)) continue; if (e.type === 'scene') begun = true; const text = begun ? String(e.text ?? '') : scrub(e.text); if (!begun && !text) continue; elements.push({ id: String(e.id ?? elements.length), type: e.type, text, ...(e.sceneNumber && { sceneNumber: e.sceneNumber }), ...(e.omitted && { omitted: true }) }); } return { titlePage: tp, elements };
}
/** What isn't in a copy, in the order of the list. */
export const gaps = (c) => HOLDS.map(([k]) => k).filter((k) => (k === 'credits' ? !c.credits?.length : !c[k]));
/** What has changed in the project since the copy was made. */
export function newer(from = {}, now = {}) { const out = []; if (now.film && now.film !== from.film) out.push('film'); if (now.script && (now.script !== from.script || now.scriptAt > (from.scriptAt ?? ''))) out.push('script'); if (now.poster && now.poster !== from.poster) out.push('poster'); if (now.credits && now.credits !== from.credits) out.push('credits'); return out; }
export const listOf = (keys) => { const w = keys.map((k) => NAMES[k]); return w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1)}` : w[0] ?? ''; };
/** The shelf, newest year first. A film without a year stands under the year it was kept. */
export function shelf(copies) { const by = new Map(); for (const c of copies) { const y = /^\d{4}/.exec(c.year)?.[0] ?? c.keptAt.slice(0, 4); by.set(y, [...(by.get(y) ?? []), c]); } return [...by].sort((a, b) => b[0].localeCompare(a[0])).map(([year, films]) => ({ year, films: films.sort((a, b) => a.title.localeCompare(b.title)) })); }
export const lineOf = (c) => [c.year, c.type, c.minutes && `${c.minutes} ${c.minutes === '1' ? 'minute' : 'minutes'}`].filter(Boolean).join(', ');
export const jobLine = (j) => j.names.map((n) => (n.as ? `${n.name} as ${n.as}` : n.name)).join(', ');
const up = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** The page that goes with a saved copy. */
export function aboutText(c) { return [c.title, lineOf(c), c.studio.name, '', c.logline, '', ...(c.credits.length ? ['CREDITS', ...c.credits.map((j) => `${up(j.job)}: ${jobLine(j)}`), ''] : []), c.film ? `The film is kept in the app: ${c.film.name}` : 'The film itself isn\'t in this copy.', `Kept on ${c.keptAt.slice(0, 10)}.`].filter((l, i, a) => l || a[i - 1]).join('\n'); }
