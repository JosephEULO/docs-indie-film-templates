// Getting the film listed and written about (module 'listings'), shared by the server, the app and the preview: everything IMDb asks for,
// checked against its own limits and ready to copy, a hand-off file for indieMdb, and the magazines. IMDb takes new titles by hand only,
// so the app gets the answers ready and the filmmaker sends them.
import { linkOf } from './casting.js';
import { creditsOf, KINDS, nameOk, newId, posterOf, said, stills } from './marketing.js';
import { mergeFields, same } from './storyPlan.js';

export const LIMITS = { outline: 239, proof: 500, link: 500, pitch: 1500, press: 60, name: 120, note: 1000 };
export const EMPTY = { outline: '', proof: '', imdb: '', imdb_link: '', mdb: '', pitch: '', press: [] };
export const FIELDS = Object.keys(EMPTY);
export const NAMES = { outline: 'the plot outline', proof: 'the proof', imdb: 'where IMDb stands', imdb_link: 'the IMDb link', mdb: 'where indieMdb stands', pitch: 'the message', press: 'the magazines' };
export const LISTED = [['', 'Not sent'], ['sent', 'Sent'], ['listed', 'Listed']];
export const PRESS = [['', 'Not sent'], ['sent', 'Sent'], ['yes', 'They\'re running it'], ['out', 'It\'s out'], ['no', 'They passed']];
export const FIRST_PRESS = { id: 'indie-film-magazine', name: 'Indie Film Magazine' };
export const IMDB = { add: 'https://contribute.imdb.com/czone/', rules: 'https://help.imdb.com/article/contribution/titles/adding-a-new-title/GNXTSSVTJTFCRZGN' };

const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); const words = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max); const one = (v, l) => (l.some(([k]) => k === v) ? v : ''); const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : '');
const cleanPress = (p) => ({ name: line(p.name, LIMITS.name), link: line(p.link, LIMITS.link), state: one(p.state, PRESS), on: day(p.on), note: words(p.note, LIMITS.note) });
export function cleanListing(b) {
  const out = {}; if ('outline' in b) out.outline = line(b.outline, LIMITS.outline); if ('pitch' in b) out.pitch = words(b.pitch, LIMITS.pitch); for (const k of ['proof', 'imdb_link']) if (k in b) out[k] = line(b[k], LIMITS.link); for (const k of ['imdb', 'mdb']) if (k in b) out[k] = one(b[k], LISTED);
  if ('press' in b) { if (!Array.isArray(b.press)) throw new Error('That isn\'t a list this can keep.'); if (b.press.length > LIMITS.press) throw new Error(`There's room for ${LIMITS.press} here.`); const ids = new Set(); out.press = b.press.filter((x) => x && typeof x === 'object').map((x) => { let id = String(x.id ?? '').replace(/[^\w-]/g, '').slice(0, 60) || newId('m'); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...cleanPress(x) }; }); }
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeListing = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: ['press'] }, from, mine, theirs);
export const blankPress = (more = {}) => ({ id: newId('m'), ...cleanPress({}), ...more });
/** The magazines, with Indie Film Magazine first whether or not anyone has written to it. */
export const pressOf = (now) => [now.press.find((p) => p.id === FIRST_PRESS.id) ?? { ...cleanPress({}), ...FIRST_PRESS }, ...now.press.filter((p) => p.id !== FIRST_PRESS.id)];
export const setPress = (now, p, more) => ({ press: now.press.some((x) => x.id === p.id) ? now.press.map((x) => (x.id === p.id ? { ...x, ...more } : x)) : [...now.press, { ...cleanPress(p), id: p.id, ...more }] });

/* IMDb. Its own pages, read Dec 27, 2026: a new title needs two basic facts, one about the production, three major credits, and a link by
   somebody else that shows it exists. A film's own site counts as the official site, never as that proof. */
const TYPES = { Short: 'Film, short subject', Feature: 'Film', Series: 'TV series', Documentary: 'Film, with the genre Documentary', 'Music video': 'Music video' };
const MAJOR = ['directed by', 'written by', 'starring', 'produced by', 'director of photography', 'edited by', 'music by'];
const JOB = { 'directed by': 'Directors', 'written by': 'Writers', starring: 'Cast', 'produced by': 'Producers', 'executive producer': 'Producers (executive)', 'director of photography': 'Cinematographers', 'edited by': 'Editors', 'music by': 'Composers' };
const OWN = /(^|\.)(facebook|instagram|x|twitter|tiktok|kickstarter|indiegogo|gofundme|seedandspark|wikipedia|letterboxd|imdb|linkedin|threads|fandom)\.(com|org|net)$/i;
/** Why a link won't do as proof, or ''. `own` is the hosts that belong to the film itself. */
export function proofTrouble(link, own = []) {
  if (!String(link).trim()) return ''; const u = linkOf(link); if (!u) return 'That doesn\'t look like a link.'; const host = new URL(u).hostname.replace(/^www\./, '').toLowerCase();
  if (own.some((h) => h && (host === h || host.endsWith(`.${h}`)))) return 'IMDb doesn\'t take a film\'s own site as proof. It wants a page by someone else.'; if (OWN.test(host)) return 'IMDb doesn\'t take social pages, crowdfunding pages or sites anyone can edit. A festival\'s schedule, a review or a streaming page works.'; return '';
}
/** Every answer IMDb's form wants, in its order. `state` is ok, short (it's there but won't be taken) or missing. */
export function imdbPack({ now, listing, from, people, film, site = '', own = [] }) {
  const jobs = creditsOf(now, people); const get = (k) => said(now, from, k); const row = (id, name, value, more = {}) => ({ id, name, value: String(value ?? '').trim(), state: String(value ?? '').trim() ? 'ok' : more.extra ? 'extra' : 'missing', say: '', ...more });
  const long = (now.long || now.short).replace(/\s*\n+\s*/g, ' ').trim(); const poor = proofTrouble(listing.proof, own); const outline = listing.outline.trim();
  const basic = [row('title', 'Title', film.title), row('type', 'Type', TYPES[film.type] ?? film.type), row('year', 'Year', now.year, { say: now.year ? '' : 'The year it first plays for an audience.' }), row('genres', 'Genres', get('genres').join(', ')), row('country', 'Country of origin', now.country), row('language', 'Language', now.language), row('minutes', 'Running time', get('minutes') ? `${get('minutes')} minutes` : '', { extra: true }), row('picture', 'Color', { color: 'Color', bw: 'Black and White', both: 'Color, Black and White' }[now.picture] ?? '', { extra: true })];
  const made = [row('site', 'Official site', site, { say: site ? '' : 'The film\'s page, once it\'s up.' })];
  const who = jobs.filter((r) => JOB[r.job]).map((r) => row(`job-${r.job}`, JOB[r.job], r.names.map((n) => (r.job === 'starring' && n.as ? `${n.name} as ${n.as}` : n.name)).join('\n'))); const major = jobs.filter((r) => MAJOR.includes(r.job)).reduce((n, r) => n + r.names.length, 0);
  const plot = [row('outline', 'Plot outline', outline, { most: LIMITS.outline, say: outline ? `${outline.length} of ${LIMITS.outline} letters` : 'One or two sentences, under 240 letters.', ...(/^this (film|movie|short|documentary) is about/i.test(outline) && { state: 'short', say: 'IMDb doesn\'t take one that starts "This film is about".' }) }), row('summary', 'Plot summary', long, { extra: !long, ...(long && long.length < 240 && { state: 'short', say: 'IMDb wants 240 letters or more here. Write the full synopsis in the marketing kit.' }) })];
  const proof = [row('proof', 'A page by someone else', listing.proof, { say: poor || (listing.proof ? '' : 'A festival\'s schedule with your screening on it, a review, or a page where it streams. The film\'s own page doesn\'t count.'), ...(poor && { state: 'short' }) })];
  const n = basic.slice(3, 6).filter((r) => r.state === 'ok').length + (jobs.some((r) => r.job === 'directed by') ? 1 : 0); const left = []; if (!now.year) left.push('the year'); if (n < 2) left.push('two of genre, director, language and country'); if (!site) left.push('the film\'s page as its official site'); if (major < 3) left.push(`three main credits, and there ${major === 1 ? 'is' : 'are'} ${major || 'none'} so far`); if (proof[0].state !== 'ok') left.push('a page by someone else that shows the film exists');
  return { groups: [['The film', basic], ['Production', made], ['Credits', who], ['The story', plot], ['Proof', proof]], left, ready: !left.length };
}
/** What goes to indieMdb: one plain file with the film, its credits and its pictures' details, and nothing private. */
export function mdbFile({ now, from, people, film, site = '', on = '' }) {
  const get = (k) => said(now, from, k); const pic = (p) => p && { kind: KINDS.find(([k]) => k === p.kind)?.[1], caption: p.caption, photo: p.by };
  return { file: 'indieMdb film record', version: 1, made: on, film: { title: film.title, type: film.type, year: now.year, minutes: Number(get('minutes')) || null, genres: get('genres'), country: now.country, language: now.language, tagline: now.tagline, logline: get('logline'), synopsis: now.long || now.short, trailer: linkOf(now.trailer), page: site }, credits: creditsOf(now, people).flatMap((r) => r.names.map((n) => ({ job: r.job, name: n.name, ...(n.as && { character: n.as }) }))), pictures: [posterOf(now), ...stills(now).filter((p) => !p.off)].filter(Boolean).map(pic), people: people.filter(nameOk).length };
}
const an = (t) => `${/^(8|11(?!\d)|18(?!\d)|[aeio])/i.test(t) ? 'an' : 'a'} ${t}`;
export const pitchFor = ({ now, from, film }) => { const l = said(now, from, 'logline'); return `Hello,\n\nI've just finished ${film.title}, ${an([said(now, from, 'minutes') && `${said(now, from, 'minutes')}-minute`, said(now, from, 'genres')[0]?.toLowerCase(), (film.type ?? 'film').toLowerCase()].filter(Boolean).join(' '))}.${l ? `\n\n${l}` : ''}\n\nI can send a link to watch it, stills, the poster and a statement about how we made it. Would your readers like to hear about it?`; };
