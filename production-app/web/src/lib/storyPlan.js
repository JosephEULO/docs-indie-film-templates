// The rules for a story's logline, premise and beats (module 'story_plan'), shared by the server and the app so both agree on
// what is kept and on how two people's changes are put together. Nothing here is ever required, and everything can change later.
export const GENRES = ['Comedy', 'Drama', 'Horror', 'Thriller', 'Romance', 'Science fiction', 'Fantasy', 'Mystery', 'Action', 'Western', 'Musical', 'Coming of age'];
export const PLAN_TYPES = ['Feature', 'Short', 'Series', 'Documentary', 'Music video'];
export const LIMITS = { genre: 40, genres: 3, angle: 4000, logline: 600, tries: 12, premise: 8000, beats: 200, beat: 2000, hint: 120, stories: 8, groups: 60, people: 60, links: 400, name: 80, page: 4000, traits: 20, trait: 300 };
/** The parts that belong to the story board (module 'story_board'). The beats belong to both. */
export const BOARD = ['stories', 'groups', 'people', 'links', 'happens'];
export const FIELDS = ['genres', 'type', 'minutes', 'episodes', 'angle', 'logline', 'tries', 'premise', 'beats', ...BOARD];
export const LISTS = ['genres', 'tries', 'beats', ...BOARD];
export const EMPTY = { genres: [], type: '', minutes: null, episodes: null, angle: '', logline: '', tries: [], premise: '', beats: [], stories: [], groups: [], people: [], links: [], happens: [] };
/** What a character's page holds, besides a name and traits. */
export const PAGE = ['about', 'flaw', 'strength', 'want', 'catch', 'start', 'turns', 'end'];
/** What each field is called when the app has to talk about it. */
export const NAMES = { genres: 'genre', type: 'type', minutes: 'length', episodes: 'number of episodes', angle: 'version you\'re telling', logline: 'logline', tries: 'other loglines', premise: 'premise', beats: 'beats', stories: 'stories', groups: 'sequences', people: 'characters', links: 'links between beats', happens: 'order things happened in' };

/** Blank beats to write into, in plain words. They're only a start: any of them can go, move or be written over. */
export const SHAPES = {
  short: { label: 'A short shape, five beats', hints: ['Where we find them', 'What gets in the way', 'What they try', 'What it costs them', 'Where we leave them'] },
  three: { label: 'Three acts, nine beats', hints: ['Where we find them', 'What upsets it', 'Why they can\'t walk away', 'What they try first', 'The middle, where it all turns', 'It gets worse', 'The lowest point', 'The last try', 'Who they are now'] },
};

export const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max);
export const line = (v, max) => text(v, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const count = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(max, n) : null; };
const once = (list) => list.filter((x, i) => x && list.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);

/** The beats as they're kept: in order, each with its own id, so a beat stays the same beat when it's moved or rewritten. */
export function cleanBeats(raw) {
  const seen = new Set(); const out = [];
  for (const b of (Array.isArray(raw) ? raw : []).slice(0, LIMITS.beats)) {
    const id = String(b?.id ?? '').replace(/[^\w-]/g, '').slice(0, 40); if (!id || seen.has(id)) continue;
    seen.add(id); out.push({ id, text: text(b.text, LIMITS.beat), hint: line(b.hint, LIMITS.hint), moves: b.moves === true, reveals: b.reveals === true, ...onBoard(b) });
  }
  return out;
}
export const ids = (v, max) => [...new Set((Array.isArray(v) ? v : []).map((x) => String(x ?? '').replace(/[^\w-]/g, '').slice(0, 40)).filter(Boolean))].slice(0, max);
export const idOf = (v) => ids([v], 1)[0] ?? '';
/** What the story board adds to a beat. Only what's been set is kept, so a beat written before the board stays as it was. */
function onBoard(b) {
  const o = {}; const mins = Math.round(Number(b.mins) * 2) / 2;
  const stories = ids(b.in, LIMITS.stories); if (stories.length) o.in = stories;          // the stories it serves, its own first
  const who = ids(b.who, LIMITS.people); if (who.length) o.who = who;                     // the characters in it
  const shows = ids(b.shows, 200); if (shows.length) o.shows = shows;                     // the traits it shows
  if (idOf(b.seq)) o.seq = idOf(b.seq);                                                   // the sequence it's stacked in
  if (Number.isFinite(mins) && mins > 0) o.mins = Math.min(600, mins);                    // how long it runs, when someone has said
  if (count(b.ep, 100)) o.ep = count(b.ep, 100);                                          // a series: the episode it belongs to; without one it's part of the season
  if (b.turn === '+' || b.turn === '-') o.turn = b.turn;                                  // things get better or worse, where that applies
  if (b.parked === true) o.parked = true;                                                 // out of the story, kept to one side
  return o;
}
export const listOf = (raw, max, make) => { const seen = new Set(); const out = []; for (const x of (Array.isArray(raw) ? raw : []).slice(0, max)) { const id = idOf(x?.id); if (!id || seen.has(id)) continue; const y = make(x, id); if (y) { seen.add(id); out.push(y); } } return out; };
const tint = (v) => Math.max(0, Math.min(11, Math.trunc(Number(v)) || 0));
const cleanPerson = (p, id) => ({ id, name: line(p.name, LIMITS.name), tint: tint(p.tint), traits: listOf(p.traits, LIMITS.traits, (t, tid) => ({ id: tid, text: line(t.text, LIMITS.trait) })), ...Object.fromEntries(PAGE.map((k) => [k, text(p[k], LIMITS.page)])) });
/** Takes only the fields that were sent. Words that are too long are refused by `tooLong` before this, never cut short without saying so. */
export function cleanPlan(b) {
  const o = {};
  if ('genres' in b) o.genres = once((Array.isArray(b.genres) ? b.genres : []).map((g) => line(g, LIMITS.genre))).slice(0, LIMITS.genres);
  if ('type' in b) o.type = PLAN_TYPES.includes(b.type) ? b.type : '';
  if ('minutes' in b) o.minutes = count(b.minutes, 600);
  if ('episodes' in b) o.episodes = count(b.episodes, 100);
  if ('angle' in b) o.angle = text(b.angle, LIMITS.angle);
  if ('logline' in b) o.logline = text(b.logline, LIMITS.logline);
  if ('tries' in b) o.tries = once((Array.isArray(b.tries) ? b.tries : []).map((t) => line(t, LIMITS.logline))).slice(0, LIMITS.tries);
  if ('premise' in b) o.premise = text(b.premise, LIMITS.premise);
  if ('beats' in b) o.beats = cleanBeats(b.beats);
  if ('stories' in b) o.stories = listOf(b.stories, LIMITS.stories, (x, id) => ({ id, name: line(x.name, LIMITS.name), tint: tint(x.tint) }));
  if ('groups' in b) o.groups = listOf(b.groups, LIMITS.groups, (x, id) => ({ id, name: line(x.name, LIMITS.name) }));
  if ('people' in b) o.people = listOf(b.people, LIMITS.people, cleanPerson);
  if ('links' in b) o.links = listOf(b.links, LIMITS.links, (x, id) => { const from = idOf(x.from); const to = idOf(x.to); return from && to && from !== to ? { id, from, to, kind: x.kind === 'cause' ? 'cause' : 'setup' } : null; });
  if ('happens' in b) o.happens = ids(b.happens, LIMITS.beats);
  return o;
}
/** The first field that holds more than there is room for, or null. */
export function tooLong(b) {
  for (const k of ['angle', 'logline', 'premise']) if (String(b[k] ?? '').length > LIMITS[k]) return k;
  if (Array.isArray(b.beats) && (b.beats.length > LIMITS.beats || b.beats.some((x) => String(x?.text ?? '').length > LIMITS.beat))) return 'beats';
  for (const k of ['stories', 'groups', 'people', 'links']) if (Array.isArray(b[k]) && b[k].length > LIMITS[k]) return k;
  if (Array.isArray(b.people) && b.people.some((p) => PAGE.some((k) => String(p?.[k] ?? '').length > LIMITS.page) || (Array.isArray(p?.traits) && p.traits.length > LIMITS.traits))) return 'people';
  return null;
}

// The order a beat's parts were filled in doesn't make it a different beat.
const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => [k, plain(v[k])])) : v ?? null);
export const same = (a, b) => a === b || JSON.stringify(plain(a)) === JSON.stringify(plain(b));
/** Only what changed since `from`, so two people working on different parts never get in each other's way. */
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));

const asList = (v) => (Array.isArray(v) ? v : []);
/** One beat, or one character, that two people changed. Different parts of it go together; undefined when both changed the same part. */
function mergeOne(was, my, their) {
  const out = { ...their };
  for (const k of new Set([...Object.keys(was), ...Object.keys(my), ...Object.keys(their)])) {
    const [w, m, t] = [was[k], my[k], their[k]]; if (same(w, m) || same(m, t)) continue;
    if (same(w, t)) { if (m === undefined) delete out[k]; else out[k] = m; continue; }
    const list = [w, m, t].find((x) => Array.isArray(x) && x.length); if (!list) return undefined;
    if (typeof list[0] === 'object') { const both = mergeList(asList(w), asList(m), asList(t)); if (!both) return undefined; out[k] = both; continue; }
    const [a, b] = [asList(w), asList(t)]; out[k] = [...asList(m).filter((x) => b.includes(x) || !a.includes(x)), ...b.filter((x) => !a.includes(x) && !asList(m).includes(x))];
  }
  return out;
}
/** Two people's lists put together, by id. Null when they rewrote the same part of the same thing, so a person has to choose. */
export function mergeList(from, mine, theirs) {
  const was = new Map(from.map((b) => [b.id, b])); const my = new Map(mine.map((b) => [b.id, b])); const their = new Map(theirs.map((b) => [b.id, b])); const out = [];
  for (const b of mine) {
    const t = their.get(b.id); const w = was.get(b.id);
    if (!t) { if (!w || !same(b, w)) out.push(b); continue; }   // new here, or changed here after they took it out: it stays
    if (same(b, t) || same(t, w)) out.push(b); else if (same(b, w)) out.push(t); else { const both = w && mergeOne(w, b, t); if (!both) return null; out.push(both); }
  }
  theirs.forEach((t, i) => {   // what they added goes in after the beat they put it after
    if (my.has(t.id)) return; const w = was.get(t.id); if (w && same(t, w)) return; if (w) return void out.push(t);
    const before = theirs.slice(0, i).reverse().find((x) => out.some((y) => y.id === x.id)); out.splice(before ? out.findIndex((y) => y.id === before.id) + 1 : 0, 0, t);
  });
  // If only they changed the order, theirs is the one to keep.
  const order = (list) => list.filter((b) => was.has(b.id)).map((b) => b.id); const both = from.filter((b) => my.has(b.id) && their.has(b.id)).map((b) => b.id);
  const mineMoved = !same(order(mine).filter((x) => both.includes(x)), both); if (mineMoved) return out;
  const at = new Map(theirs.map((b, i) => [b.id, i])); const spots = out.map((b, i) => (at.has(b.id) ? i : -1)).filter((i) => i >= 0); const sorted = spots.map((i) => out[i]).sort((a, b) => at.get(a.id) - at.get(b.id));
  spots.forEach((i, n) => { out[i] = sorted[n]; }); return out;
}
export const mergeBeats = mergeList;
/**
 * Two people's versions of one thing put together, field by field. `byId` are lists of things with ids, `orders` are only an order, so
 * the later one stands. `clashes` names the parts they both changed to something different; mine stands there until someone picks.
 */
export function mergeFields({ fields, byId, orders = [] }, from, mine, theirs) {
  const now = { ...theirs }; const clashes = [];
  for (const k of fields) {
    if (same(from[k], mine[k]) || same(mine[k], theirs[k])) continue;
    if (same(from[k], theirs[k]) || orders.includes(k)) { now[k] = mine[k]; continue; }
    const both = byId.includes(k) ? mergeList(asList(from[k]), asList(mine[k]), asList(theirs[k])) : null;
    now[k] = both ?? mine[k]; if (!both) clashes.push(k);
  }
  return { now, clashes };
}
export const mergePlans = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: ['beats', ...BOARD], orders: ['happens'] }, from, mine, theirs);

export const words = (t) => (String(t).trim().match(/\S+/g) ?? []).length;
/** Written, but not yet said to move the story or show who someone is. */
export const undecided = (b) => Boolean(b.text.trim()) && !b.moves && !b.reveals;
/** The beats a plan's own list shows: the ones in the story, leaving out what's parked and what belongs to one episode. */
export const listed = (beats) => beats.filter((b) => !b.parked && !b.ep);
/** The steps in the order a story takes shape, and how far each one is. */
export function stepsOf(plan, idea = '') {
  const beats = listed(plan.beats); const written = beats.filter((b) => b.text.trim()).length;
  return [
    { id: 'idea', label: 'Idea', done: Boolean(String(idea).trim()) }, { id: 'genre', label: 'Genre', done: plan.genres.length > 0 }, { id: 'angle', label: 'Your version', done: Boolean(plan.angle.trim()) },
    { id: 'logline', label: 'Logline', done: Boolean(plan.logline.trim()) }, { id: 'premise', label: 'Premise', done: Boolean(plan.premise.trim()) },
    { id: 'beats', label: 'Beats', done: beats.length > 0 && written === beats.length, count: beats.length ? `${written} of ${beats.length}` : '' },
  ];
}
/** "Horror and romance, short, about 12 minutes" */
export function lineOf(plan) {
  const low = (x) => (GENRES.includes(x) || PLAN_TYPES.includes(x) ? x.toLowerCase() : x); const g = plan.genres.map(low);
  const long = plan.type === 'Series' ? [plan.episodes && `${plan.episodes} ${plan.episodes === 1 ? 'episode' : 'episodes'}`, plan.minutes && `${plan.minutes} minutes each`].filter(Boolean).join(', ') : plan.minutes ? `about ${plan.minutes} ${plan.minutes === 1 ? 'minute' : 'minutes'}` : '';
  const s = [g.length > 1 ? `${g.slice(0, -1).join(', ')} and ${g.at(-1)}` : g[0], low(plan.type), long].filter(Boolean).join(', ');
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
