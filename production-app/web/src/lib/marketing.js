// A film's marketing kit (module 'marketing'), shared by the server, the app and the preview: the words, the facts, the poster and stills,
// the credits, and everyone's own photo. What the film already says somewhere else, like its logline, is read from there until somebody
// writes a different one here.
import { linkOf } from './casting.js';
import { hexOf, isJpeg, LIMITS as BOOK } from './visionBook.js';
import { GENRES, mergeFields, same } from './storyPlan.js';

export { isJpeg };
export const LIMITS = { tagline: 120, logline: 600, short: 700, long: 4000, statement: 12000, treatment: 40000, trailer: 500, contact: 200, place: 80, name: 120, role: 80, caption: 300, link: 500, genres: 4, pics: 40, credits: 120, links: 20, who: 40, bio: 500, small: BOOK.small, large: BOOK.large };
export const EMPTY = { tagline: '', logline: '', short: '', long: '', statement: '', treatment: '', year: '', minutes: '', country: '', language: '', picture: '', trailer: '', contact: '', genres: [], pics: [], credits: [], links: [] };
export const FIELDS = Object.keys(EMPTY); const LISTS = ['pics', 'credits', 'links'];
export const NAMES = { tagline: 'the tagline', logline: 'the logline', short: 'the short synopsis', long: 'the full synopsis', statement: 'the director\'s statement', treatment: 'the treatment', year: 'the year', minutes: 'the length', country: 'the country', language: 'the language', picture: 'color or black and white', trailer: 'the trailer', contact: 'who to contact', genres: 'the genres', pics: 'the pictures', credits: 'the credits', links: 'the links' };
export const KINDS = [['poster', 'Poster'], ['still', 'Still from the film'], ['set', 'On set']];
export const PICTURE = [['', 'Not said'], ['color', 'Color'], ['bw', 'Black and white'], ['both', 'Both']];
export { GENRES };
/** The words, in the order a page or a festival asks for them, with what each one is for. */
export const WORDS = [
  { id: 'tagline', name: 'Tagline', say: 'The line on the poster.', most: LIMITS.tagline, guide: true },
  { id: 'logline', name: 'Logline', say: 'One sentence: who, what they want, and what\'s in the way.', most: LIMITS.logline, from: 'your story plan', guide: true },
  { id: 'short', name: 'Short synopsis', say: 'About 50 words. Festivals print this one.', most: LIMITS.short, guide: true },
  { id: 'long', name: 'Full synopsis', say: 'About 200 words. Leave the ending out.', most: LIMITS.long, guide: true },
  { id: 'statement', name: 'Director\'s statement', say: 'Why you made it, in your own voice.', most: LIMITS.statement, from: 'your vision book' },
  { id: 'treatment', name: 'Treatment', say: 'The whole story in prose, ending included. It stays off the film\'s page unless you turn it on.', most: LIMITS.treatment },
];

let made = 0; export const newId = (k = 'x') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); const words = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const one = (v, list, or = '') => (list.some(([k]) => k === v) ? v : or); const size = (v) => { const n = Math.round(Number(v)); return n > 0 ? Math.min(10000, n) : 0; }; const idOf = (v) => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 60);
const CLEAN = {
  pics: (p) => ({ kind: one(p.kind, KINDS, 'still'), caption: line(p.caption, LIMITS.caption), by: line(p.by, LIMITS.name), who: [...new Set((Array.isArray(p.who) ? p.who : []).map(idOf).filter(Boolean))].slice(0, LIMITS.who), lead: Boolean(p.lead), off: Boolean(p.off), w: size(p.w) || 3, h: size(p.h) || 2, colors: (Array.isArray(p.colors) ? p.colors : []).map(hexOf).filter(Boolean).slice(0, 8) }),
  credits: (r) => ({ role: line(r.role, LIMITS.role), name: line(r.name, LIMITS.name) }),
  links: (l) => ({ name: line(l.name, LIMITS.name), link: line(l.link, LIMITS.link) }),
};
const ONE = { tagline: LIMITS.tagline, logline: LIMITS.logline, country: LIMITS.place, language: LIMITS.place, trailer: LIMITS.trailer, contact: LIMITS.contact };
/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanKit(b) {
  const out = {};
  for (const [k, n] of Object.entries(ONE)) if (k in b) out[k] = line(b[k], n);
  for (const k of ['short', 'long', 'statement', 'treatment']) if (k in b) { if (String(b[k] ?? '').length > LIMITS[k]) throw new Error(`That's longer than ${NAMES[k]} can be here. It holds ${LIMITS[k].toLocaleString('en-US')} letters.`); out[k] = words(b[k], LIMITS[k]); }
  if ('year' in b) out.year = /^(18|19|20|21)\d\d$/.test(String(b.year ?? '').trim()) ? String(b.year).trim() : ''; if ('minutes' in b) out.minutes = /^\d{1,4}$/.test(String(b.minutes ?? '').trim()) && Number(b.minutes) > 0 ? String(Number(b.minutes)) : ''; if ('picture' in b) out.picture = one(b.picture, PICTURE);
  if ('genres' in b) out.genres = [...new Set((Array.isArray(b.genres) ? b.genres : []).map((g) => line(g, 40)).filter(Boolean))].slice(0, LIMITS.genres);
  for (const k of LISTS) {
    if (!(k in b)) continue; if (!Array.isArray(b[k])) throw new Error('That isn\'t a list this can keep.'); if (b[k].length > LIMITS[k]) throw new Error(`There's room for ${LIMITS[k]} here.`);
    const ids = new Set(); out[k] = b[k].filter((x) => x && typeof x === 'object').map((x) => { let id = idOf(x.id) || newId(k[0]); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...CLEAN[k](x) }; });
  }
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeKit = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: LISTS }, from, mine, theirs);
export const blank = (list, more = {}) => ({ id: newId(list[0]), ...CLEAN[list]({}), ...more });
export const setIn = (now, list, id, more) => ({ [list]: now[list].map((x) => (x.id === id ? { ...x, ...more } : x)) });
export const dropIn = (now, list, id) => ({ [list]: now[list].filter((x) => x.id !== id) });

// --- reading it ---------------------------------------------------------------------------------------------------------------------------
/** One of the kit's own words or facts, or what the film already says about it. `from` is what the server found in the other modules. */
export const said = (now, from, k) => { const own = now[k]; return (Array.isArray(own) ? own.length : String(own ?? '').trim()) ? own : from?.[k] ?? EMPTY[k]; };
export const borrowed = (now, from, k) => !(Array.isArray(now[k]) ? now[k].length : String(now[k] ?? '').trim()) && Boolean(Array.isArray(from?.[k]) ? from[k].length : from?.[k]);
export const posters = (now) => now.pics.filter((p) => p.kind === 'poster'); export const stills = (now) => now.pics.filter((p) => p.kind !== 'poster');
export const posterOf = (now) => posters(now).find((p) => p.lead) ?? posters(now)[0] ?? null; export const leadStill = (now) => stills(now).find((p) => p.lead && !p.off) ?? stills(now).find((p) => p.kind === 'still' && !p.off) ?? null;
export const wordsIn = (t) => (String(t ?? '').trim().match(/\S+/g) ?? []).length;

/**
 * Somebody's own photo: whether it may show, and what it waits for. `p` is a person as the server sends them: signed, stopped (an actor whose
 * copy is late, so their image can't be used), minor, and their face.
 */
export function faceState(p) {
  const f = p.face; if (p.stopped) return ['stopped', 'Can\'t be used until their copy is delivered', 'bad']; if (!f?.has) return ['none', 'No photo yet', '']; if (!p.signed) return ['unsigned', 'Shows once they\'ve signed', 'warn'];
  if (!f.ok) return ['waiting', 'Waiting for their OK', 'warn']; if (p.minor && !f.guardianOk) return ['guardian', 'Waiting for their guardian\'s OK', 'warn']; return ['ok', 'Ready to use', 'ok'];
}
export const faceOk = (p) => faceState(p)[0] === 'ok';
/** Whose name may be on something public: everyone who has signed, and someone under 18 only with their guardian's OK. */
export const nameOk = (p) => p.signed && (!p.minor || Boolean(p.face?.guardianOk));
/** Why a picture can't go out, or ''. Someone in it hasn't signed, or their image can't be used right now. */
export function heldBack(pic, people) { const by = new Map(people.map((p) => [p.id, p])); for (const id of pic.who) { const p = by.get(id); if (!p) continue; if (p.stopped) return `${p.name}'s image can't be used until their copy is delivered.`; if (!p.signed) return `${p.name} hasn't signed yet.`; if (p.minor && !p.face?.guardianOk) return `${p.name} is under 18, and their guardian hasn't said yes yet.`; } return ''; }

/* The credits, the way a poster has them: who made it first, then who's in it, then everyone else. */
const JOBS = [[/^(co-?)?director$|^directed by$/i, 'directed by'], [/^(co-?|screen)?writer$|^screenplay|^written by$/i, 'written by'], [/^producer$|^produced by$/i, 'produced by'], [/^executive producer$/i, 'executive producer'], [/cinematograph|director of photography|^dp$|^dop$/i, 'director of photography'], [/^(picture |film )?editor$|^edited by$/i, 'edited by'], [/composer|^music( by)?$|^score$/i, 'music by']];
const FIRST = ['directed by', 'written by', 'starring', 'produced by', 'executive producer', 'director of photography', 'edited by', 'music by'];
export const jobOf = (role) => JOBS.find(([re]) => re.test(String(role).trim()))?.[1] ?? (String(role).trim().toLowerCase() || 'crew');
/** [{ job, names: [{ name, as }] }]. `as` is the character for an actor. */
export function creditsOf(now, people) {
  const by = new Map(); const put = (job, name, as = '') => { if (!name) return; if (!by.has(job)) by.set(job, []); const l = by.get(job); if (!l.some((x) => x.name.toLowerCase() === name.toLowerCase())) l.push({ name, as }); };
  const roles = (t) => String(t || 'crew').split(/\s*[,/&]\s*|\s+and\s+/).filter(Boolean);
  for (const r of now.credits) for (const n of r.name.split(/\s*,\s*/)) for (const j of roles(r.role)) put(/^(actor|cast|starring)$/i.test(j) ? 'starring' : jobOf(j), n); for (const p of people.filter(nameOk)) if (p.kind === 'actor') put('starring', p.credit, p.role); else for (const j of roles(p.role)) put(jobOf(j), p.credit);
  const at = (j) => { const i = FIRST.indexOf(j); return i < 0 ? 99 : i; }; return [...by].map(([job, names]) => ({ job, names })).sort((a, b) => at(a.job) - at(b.job));
}

/** What a film needs before it goes to festivals, and where each piece stands. */
export function piecesOf(now, all) {
  const { from, people } = all; const signed = people.filter((p) => p.signed); const faces = signed.filter(faceOk).length; const jobs = creditsOf(now, people); const has = (j) => jobs.some((x) => x.job === j); const n = ['logline', 'short', 'long'].filter((k) => String(said(now, from, k)).trim()).length; const url = linkOf(now.trailer); const s = stills(now).filter((p) => !p.off).length;
  const row = (id, name, done, say, tone) => ({ id, name, done, say, tone: done ? 'ok' : tone ?? '' });
  return [
    row('poster', 'Poster', Boolean(posterOf(now)), posterOf(now) ? 'In' : 'The page takes its colors from it'),
    row('trailer', 'Trailer', Boolean(url), url ? 'Linked' : now.trailer ? 'That doesn\'t look like a link' : 'Cut it in DaVinci, then add its link'),
    row('words', 'Words', n === 3, n === 3 ? 'Logline and both synopses are in' : `${n} of 3 in: logline, short and full synopsis`),
    row('treatment', 'Treatment', wordsIn(now.treatment) > 0, wordsIn(now.treatment) ? `${wordsIn(now.treatment).toLocaleString('en-US')} words` : 'The whole story in prose'),
    row('people', 'Photos of everyone', signed.length > 0 && faces === signed.length, signed.length ? `${faces} of ${signed.length} ready to use` : 'People add their own once they\'ve signed'),
    row('credits', 'Credits', has('directed by') && has('written by') && has('produced by'), jobs.length ? ['directed by', 'written by', 'produced by'].filter((j) => !has(j)).map((j) => `nobody is ${j === 'directed by' ? 'the director' : j === 'written by' ? 'the writer' : 'the producer'} yet`).join(', ').replace(/^n/, 'N') || 'Director, writer, producer and cast are in' : 'Nobody is credited yet'),
    row('stills', 'Stills', s >= 3, s ? `${s} in${s < 3 ? ', festivals often ask for three' : ''}` : 'Three or more frames from the film'),
  ];
}
export const lengthWord = (m) => (m ? `${m} ${Number(m) === 1 ? 'minute' : 'minutes'}` : '');

/* The guide's suggestions for one of the words. */
export const ASK = { type: 'object', additionalProperties: false, required: ['ways'], properties: { ways: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'why'], properties: { text: { type: 'string' }, why: { type: 'string' } } } } } };
export const ASKABLE = { tagline: [LIMITS.tagline, 'a tagline for the poster: under ten words, no explaining'], logline: [LIMITS.logline, 'a logline: one sentence with who it\'s about, what they want and what stands in the way'], short: [LIMITS.short, 'a short synopsis of about 50 words, in the present tense, without the ending'], long: [LIMITS.long, 'a full synopsis of about 200 words, in the present tense, that sets up the story and stops before the ending'], outline: [239, 'a plot outline for IMDb: under 239 characters, one or two sentences in the present tense, no names of actors, no ending, no line breaks, and it never begins with "This film is about"'], pitch: [1500, 'a short message to a film magazine\'s editor of about 120 words, written by the filmmaker in the first person: what the film is, why its readers would care, and what\'s ready to send. No flattery, and no made-up awards, names or screenings'] };
export function cleanAsk(what) { return (r) => { if (!Array.isArray(r?.ways)) return null; const [max] = ASKABLE[what]; const flat = !['long', 'pitch'].includes(what); const out = r.ways.slice(0, 3).map((w, i) => ({ id: `way-${i + 1}`, text: flat ? line(w?.text, 5000) : words(w?.text, 5000).trim(), why: line(w?.why, 240) })).filter((w) => w.text && w.text.length <= max); return out.length ? out : null; }; }
