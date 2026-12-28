// A film's festival run (module 'festivals'), shared by the server, the app and the preview: which festivals, their deadlines and fees,
// what each one said, the screenings, and what the cast and crew get when one says yes. FilmFreeway lets only festivals connect to it, so
// the app gets every answer ready to copy and keeps track, and the filmmaker presses submit there.
import { linkOf } from './casting.js';
import { creditsOf, newId, posterOf, said, stills } from './marketing.js';
import { mergeFields, same } from './storyPlan.js';

export const LIMITS = { list: 150, cuts: 40, name: 120, place: 80, link: 500, category: 120, note: 2000, deadlines: 8, shows: 20, asks: 30, awards: 12, who: 60, fee: 100000, budget: 10000000, cover: 2000, fact: 120, rights: 400 };
export const EMPTY = { list: [], cuts: [], online: '', screener: '', finished: '', shot_in: '', format: '', aspect: '', cost: '', student: '', first_film: '', rights: '', cover: '', budget: 0, run: '' };
export const FIELDS = Object.keys(EMPTY);
export const NAMES = { list: 'the festivals', cuts: 'the cuts to share', online: 'whether it\'s online', screener: 'the link to watch it', finished: 'when it was finished', shot_in: 'where it was shot', format: 'the camera format', aspect: 'the shape of the picture', cost: 'what it cost', student: 'whether it\'s a student film', first_film: 'whether it\'s your first film', rights: 'who has the rights', cover: 'the cover letter', budget: 'the money for fees', run: 'how the run ended' };
/** The answers a festival gives, in the words FilmFreeway uses for them. */
export const STATES = [['', 'Not sent yet'], ['sent', 'Submitted'], ['in', 'Selected'], ['no', 'Not selected'], ['out', 'Withdrawn']];
export const VIA = [['filmfreeway', 'FilmFreeway'], ['own', 'Its own site'], ['other', 'Somewhere else']];
export const WANTS = [['', 'No premiere needed'], ['world', 'World'], ['intl', 'International'], ['country', 'National'], ['region', 'Regional'], ['city', 'City']];
export const AWARDS = [['win', 'Winner'], ['finalist', 'Finalist'], ['semi', 'Semi-finalist'], ['quarter', 'Quarter-finalist'], ['nominee', 'Nominee'], ['mention', 'Honorable mention']];
export const RUN = [['', 'Still going'], ['done', 'It\'s finished'], ['deal', 'We have distribution']];
export const SHAPES = [['tall', 'Tall'], ['square', 'Square'], ['wide', 'Wide']];
export const YES_NO = [['yes', 'Yes'], ['no', 'No']];
export const FILMFREEWAY = 'https://filmfreeway.com/';
/** What festivals ask for once they've said yes. Taken from what the big ones send out; each festival has its own list. */
export const ASKS = ['Tell them you\'re coming', 'Send the film in the format they play', 'Send the captions', 'Send the poster', 'Send stills', 'Send the trailer', 'Send your photo and a short bio', 'Send the synopsis and credits', 'Tell them who press can write to'];

const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); const words = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const one = (v, l) => (l.some(([k]) => k === v) ? v : ''); const day = (v) => { const t = String(v ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ''; const d = new Date(`${t}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : ''; };
const cents = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; }; const idOf = (v) => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 60); const many = (v) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object');
/** Rows that each need an id nobody else in the list has. */
const rows = (v, max, make, k) => { const ids = new Set(); return many(v).slice(0, max).map((x) => { let id = idOf(x.id) || newId(k); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...make(x) }; }); };
const DEADLINE = (d) => ({ name: line(d.name, 40), on: day(d.on), fee: cents(d.fee, LIMITS.fee) });
const SHOW = (s) => ({ on: day(s.on), at: Number.isInteger(s.at) && s.at >= 0 && s.at < 1440 ? s.at : null, venue: line(s.venue, LIMITS.name), tickets: line(s.tickets, LIMITS.link), talk: Boolean(s.talk) });
const cleanOne = (f) => ({
  name: line(f.name, LIMITS.name), city: line(f.city, LIMITS.place), region: line(f.region, LIMITS.place), country: line(f.country, LIMITS.place), link: line(f.link, LIMITS.link), via: one(f.via, VIA) || 'filmfreeway', category: line(f.category, LIMITS.category),
  deadlines: rows(f.deadlines, LIMITS.deadlines, DEADLINE, 'd'), wants: one(f.wants, WANTS), offline: Boolean(f.offline), longest: Math.min(999, Math.max(0, Math.round(Number(f.longest)) || 0)),
  state: one(f.state, STATES), sent_on: day(f.sent_on), paid: cents(f.paid, LIMITS.fee), tracking: line(f.tracking, 60), hears: day(f.hears), starts: day(f.starts), ends: day(f.ends), quiet: day(f.quiet),
  shows: rows(f.shows, LIMITS.shows, SHOW, 's'), schedule: line(f.schedule, LIMITS.link), asks: rows(f.asks, LIMITS.asks, (a) => ({ name: line(a.name, LIMITS.name), by: day(a.by), done: Boolean(a.done) }), 'a'), awards: rows(f.awards, LIMITS.awards, (a) => ({ kind: one(a.kind, AWARDS) || 'win', name: line(a.name, LIMITS.name) }), 'w'), note: words(f.note, LIMITS.note),
});
const cleanCut = (q) => ({ name: line(q.name, LIMITS.name), link: line(q.link, LIMITS.link), shape: one(q.shape, SHAPES) || 'tall', who: [...new Set((Array.isArray(q.who) ? q.who : []).map(idOf).filter(Boolean))].slice(0, LIMITS.who) });
/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanRun(b) {
  const out = {}; for (const [k, make, id] of [['list', cleanOne, 'f'], ['cuts', cleanCut, 'q']]) { if (!(k in b)) continue; if (!Array.isArray(b[k])) throw new Error('That isn\'t a list this can keep.'); if (b[k].length > LIMITS[k]) throw new Error(`There's room for ${LIMITS[k]} here.`); out[k] = rows(b[k], LIMITS[k], make, id); }
  for (const k of ['shot_in', 'format', 'aspect', 'cost']) if (k in b) out[k] = line(b[k], LIMITS.fact); for (const k of ['online', 'student', 'first_film']) if (k in b) out[k] = one(b[k], YES_NO); if ('screener' in b) out.screener = line(b.screener, LIMITS.link); if ('rights' in b) out.rights = line(b.rights, LIMITS.rights); if ('cover' in b) out.cover = words(b.cover, LIMITS.cover); if ('finished' in b) out.finished = day(b.finished); if ('budget' in b) out.budget = cents(b.budget, LIMITS.budget); if ('run' in b) out.run = one(b.run, RUN); return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeRun = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: ['list', 'cuts'] }, from, mine, theirs);
export const blankFest = (more = {}) => ({ id: newId('f'), ...cleanOne({}), ...more }); export const blankCut = (more = {}) => ({ id: newId('q'), ...cleanCut({}), ...more });
export const setFest = (now, id, more) => ({ list: now.list.map((f) => (f.id === id ? { ...f, ...more } : f)) }); export const dropFest = (now, id) => ({ list: now.list.filter((f) => f.id !== id) }); export const setCut = (now, id, more) => ({ cuts: now.cuts.map((q) => (q.id === id ? { ...q, ...more } : q)) });
/** One row inside one festival: a deadline, a screening, something it asked for, an award. */
export const setIn = (f, part, id, more) => ({ [part]: f[part].map((x) => (x.id === id ? { ...x, ...more } : x)) }); export const dropIn = (f, part, id) => ({ [part]: f[part].filter((x) => x.id !== id) });
const FRESH = { deadlines: () => ({ name: '', on: '', fee: 0 }), shows: () => ({ on: '', at: null, venue: '', tickets: '', talk: false }), asks: () => ({ name: '', by: '', done: false }), awards: () => ({ kind: 'win', name: '' }) };
export const addIn = (f, part, more = {}) => ({ [part]: [...f[part], { id: newId(part[0]), ...FRESH[part](), ...more }] });

// --- days and money -----------------------------------------------------------------------------------------------------------------------
export const placeOf = (f) => [f.city, f.region, f.country].filter(Boolean).join(', '); export const nameOf = (f) => f.name || 'A festival without a name';
const inOrder = (l) => [...l].sort((a, b) => (a.on || '9').localeCompare(b.on || '9') || (a.at ?? 1440) - (b.at ?? 1440));
export const showsOf = (f) => inOrder(f.shows); export const startOf = (f) => showsOf(f).find((s) => s.on)?.on || f.starts; const lastOf = (f) => [f.ends, f.starts, ...f.shows.map((s) => s.on)].filter(Boolean).sort().at(-1) ?? '';
/** The next deadline that hasn't gone by, or null. */
export const nextDeadline = (f, today) => inOrder(f.deadlines.filter((d) => d.on && d.on >= today))[0] ?? null;
export const isClosed = (f, today) => f.deadlines.some((d) => d.on) && !nextDeadline(f, today); export const isOver = (f, today) => Boolean(lastOf(f)) && lastOf(f) < today;
export const feeNow = (f, today) => nextDeadline(f, today)?.fee ?? 0;
/** A festival that asks for quiet announces its films itself, and nobody posts before that day. */
export const hushed = (f, today) => Boolean(f.quiet) && f.quiet > today;
export function moneyOf(now, today) { const paid = now.list.filter((f) => f.state).reduce((n, f) => n + f.paid, 0); const ahead = now.list.filter((f) => !f.state).reduce((n, f) => n + feeNow(f, today), 0); return { paid, ahead, left: now.budget ? now.budget - paid : null, short: now.budget ? Math.max(0, paid + ahead - now.budget) : 0 }; }
/** The list as it's worked through: what to send, what's out, what said yes, and the rest. */
export function groupsOf(now, today) {
  const of = (...k) => now.list.filter((f) => k.includes(f.state)); const by = (key) => (a, b) => (key(a) || '9').localeCompare(key(b) || '9') || nameOf(a).localeCompare(nameOf(b));
  return [['todo', 'To submit', of('').sort(by((f) => nextDeadline(f, today)?.on ?? (isClosed(f, today) ? '99' : '9')))], ['sent', 'Waiting to hear', of('sent').sort(by((f) => f.hears))], ['in', 'They said yes', of('in').sort(by((f) => (isOver(f, today) ? `9${startOf(f)}` : startOf(f))))], ['rest', 'Not this time', of('no', 'out').sort(by((f) => f.starts))]].filter(([, , l]) => l.length);
}
/** The very next thing with a day on it, across all of them. */
export function comingUp(now, today) {
  const out = []; for (const f of now.list) { const d = !f.state && nextDeadline(f, today); if (d) out.push({ f, on: d.on, kind: 'deadline', d }); if (f.state === 'sent' && f.hears >= today) out.push({ f, on: f.hears, kind: 'hears' }); if (f.state === 'in') { for (const s of f.shows) if (s.on >= today) out.push({ f, on: s.on, kind: 'show', s }); for (const a of f.asks) if (!a.done && a.by) out.push({ f, on: a.by, kind: 'ask', a }); } } return out.sort((a, b) => a.on.localeCompare(b.on));
}

// --- premieres ----------------------------------------------------------------------------------------------------------------------------
const SAME = { us: 'united states', usa: 'united states', 'u s a': 'united states', 'united states of america': 'united states', america: 'united states', uk: 'united kingdom', 'great britain': 'united kingdom', england: 'united kingdom', scotland: 'united kingdom', wales: 'united kingdom', czechia: 'czech republic', holland: 'netherlands', 'the netherlands': 'netherlands' };
const plain = (v) => { const t = String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return SAME[t] ?? t; };
const before = (a, b) => !startOf(b) || (Boolean(startOf(a)) && startOf(a) < startOf(b));
/** Where the film will already have played by the time it gets to `f`: every festival that said yes and comes first. */
const played = (list, f) => list.filter((o) => o.id !== f.id && o.state === 'in' && before(o, f));
const here = (a, b, ...k) => k.every((x) => plain(a[x]) && plain(a[x]) === plain(b[x]));
/** What playing at `f` would count as, or ''. `home` is the film's own country. Festivals count these in their own ways, so it's a guide. */
export function premiereAt(list, f, home) {
  const was = played(list, f); if (!was.length) return 'World premiere'; const away = (o) => plain(o.country) && plain(o.country) !== plain(home); if (plain(home) && away(f) && !was.some(away)) return 'International premiere';
  if (f.country && !was.some((o) => here(o, f, 'country'))) return `${f.country} premiere`; if (f.region && !was.some((o) => here(o, f, 'country', 'region'))) return `${f.region} premiere`; if (f.city && !was.some((o) => here(o, f, 'country', 'city'))) return `${f.city} premiere`; return '';
}
/** Whether `f` can still have the premiere it asks for, and who took it if not. */
export function premiereLost(list, f, home) {
  if (!f.wants) return null; const was = played(list, f); const away = (o) => plain(o.country) && plain(o.country) !== plain(home);
  const took = { world: was, intl: was.filter(away), country: was.filter((o) => here(o, f, 'country')), region: was.filter((o) => here(o, f, 'country', 'region')), city: was.filter((o) => here(o, f, 'country', 'city')) }[f.wants]; return took[0] ?? null;
}
/** The festivals still ahead that would lose the premiere they ask for if the film plays at `f`. */
export const wouldLose = (list, f, home) => { const then = list.map((o) => (o.id === f.id ? { ...o, state: 'in' } : o)); return list.filter((o) => o.id !== f.id && ['', 'sent'].includes(o.state) && o.wants && !premiereLost(list, o, home) && premiereLost(then, o, home)?.id === f.id); };
const WANT = { world: 'a world premiere', intl: 'an international premiere', country: 'a national premiere', region: 'a regional premiere', city: 'a city premiere' };
/** What to know before sending it to `f`, worst first: [words, tone]. */
export function warningsFor(now, f, { home = '', minutes = 0, today }) {
  const out = []; if (['no', 'out'].includes(f.state)) return out; const lost = premiereLost(now.list, f, home); if (lost) out.push([`It asks for ${WANT[f.wants]}, and ${nameOf(lost)} comes first.`, 'bad']); if (f.offline && now.online === 'yes') out.push(['It wants films that aren\'t online yet, and yours is.', 'bad']); if (f.longest && Number(minutes) > f.longest) out.push([`It takes films up to ${f.longest} minutes, and yours runs ${minutes}.`, 'bad']);
  if (!f.state && isClosed(f, today)) out.push(['Its last deadline has gone by.', 'bad']); const lose = f.state === 'in' ? [] : wouldLose(now.list, f, home); if (lose.length) out.push([`If you play here, ${lose.map(nameOf).join(' and ')} can't have the premiere ${lose.length === 1 ? 'it asks' : 'they ask'} for.`, 'warn']); return out;
}

// --- what goes in the form ------------------------------------------------------------------------------------------------------------------
/** Every answer FilmFreeway asks a film for, in groups, ready to copy. `state` is ok, extra (fine to leave out) or missing. */
export function packOf({ now, kit, from, people, film, site = '', today = '' }) {
  const get = (k) => said(kit, from, k); const yes = (v) => YES_NO.find(([k]) => k === v)?.[1] ?? ''; const row = (id, name, value, fix, more = {}) => { const v = String(value ?? '').trim(); return { id, name, value: v, fix, say: '', state: v ? 'ok' : more.extra ? 'extra' : 'missing', ...more }; }; const jobs = creditsOf(kit, people); const shown = stills(kit).filter((p) => !p.off).length;
  const inOnes = now.list.filter((f) => f.state === 'in'); const held = inOnes.filter((f) => hushed(f, today)); const wins = inOnes.filter((f) => !hushed(f, today)).flatMap((f) => [[nameOf(f), placeOf(f), startOf(f).slice(0, 4), f.awards.map((a) => [AWARDS.find(([k]) => k === a.kind)[1], a.name].filter(Boolean).join(', ')).join('; ')].filter(Boolean).join(', ')]).join('\n');
  const kitOf = (id) => ({ room: 'marketing', card: { kind: 'word', id } }); const facts = { room: 'marketing', card: { kind: 'facts', id: 'facts' } }; const mine = { card: { kind: 'facts', id: 'facts' } };
  const about = [row('title', 'Title', film.title), row('short', 'Short synopsis', kit.short, kitOf('short'), { say: 'The one they read first, and print.' }), row('long', 'Full synopsis', kit.long, kitOf('long'), { extra: true }), row('site', 'Website', site, { room: 'film_page' }, { extra: true, say: site ? '' : 'The film\'s page, once it\'s up.' }), ...kit.links.filter((l) => linkOf(l.link)).map((l) => row(`link-${l.id}`, l.name || 'Link', linkOf(l.link)))];
  const specs = [row('type', 'Project type', film.type), row('genres', 'Genres', get('genres').join(', '), facts), row('minutes', 'Run time', get('minutes') ? `${get('minutes')} minutes` : '', facts), row('finished', 'Completion date', now.finished ? dayWords(now.finished) : '', mine), row('cost', 'Production budget', now.cost, mine, { extra: true, say: now.cost ? '' : 'You can leave this out if you\'d rather not say.' }), row('country', 'Country of origin', kit.country, facts), row('shot_in', 'Country of filming', now.shot_in || kit.country, mine), row('language', 'Language', kit.language, facts), row('format', 'Shooting format', now.format, mine, { extra: true }), row('aspect', 'Aspect ratio', now.aspect, mine), row('picture', 'Film color', { color: 'Color', bw: 'Black & White', both: 'Black & White and Color' }[kit.picture] ?? '', facts), row('student', 'Student project', yes(now.student), mine), row('first', 'First-time filmmaker', yes(now.first_film), mine)];
  const who = jobs.map((r) => row(`job-${r.job}`, r.job.replace(/^./, (x) => x.toUpperCase()), r.names.map((n) => (n.as ? `${n.name} as ${n.as}` : n.name)).join('\n'))); if (!jobs.some((r) => r.job === 'directed by')) who.unshift(row('job-none', 'Directed by', '', { room: 'marketing', card: { kind: 'credits', id: 'credits' } }));
  const press = [row('screener', 'Link to watch the film', now.screener, mine, { say: now.screener && !linkOf(now.screener) ? 'That doesn\'t look like a link.' : 'If it has a password, type that in on their site. It\'s never kept here.', ...(now.screener && !linkOf(now.screener) && { state: 'missing' }) }), row('trailer', 'Trailer', linkOf(kit.trailer), { room: 'marketing' }, { extra: true }), row('poster', 'Poster', posterOf(kit) ? 'In the marketing kit' : '', { room: 'marketing' }, { file: true }), row('stills', 'Stills', shown ? `${shown} in the marketing kit` : '', { room: 'marketing' }, { file: true }), row('statement', 'Director\'s statement', get('statement'), kitOf('statement'), { extra: true }), row('cover', 'Cover letter', now.cover, { card: { kind: 'cover', id: 'cover' } }, { extra: true })];
  const past = [row('past', 'Screenings and awards', wins, null, { extra: true, say: held.length ? `Left out until they announce it: ${held.map(nameOf).join(', ')}.` : wins ? '' : 'These fill in as festivals say yes.' }), row('rights', 'Distribution', now.rights, mine, { extra: true })]; const groups = [['The film', about], ['The details', specs], ['Credits', who], ['What they watch and look at', press], ['Where it\'s been', past]]; const left = groups.flatMap(([, l]) => l).filter((r) => r.state === 'missing'); return { groups, left, ready: !left.length };
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayWords = (d) => { const [y, m, n] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${n}, ${y}`; }; const dayName = (d) => { const [, m, n] = d.split('-').map(Number); return `${DAYS[new Date(`${d}T00:00:00Z`).getUTCDay()]}, ${MONTHS[m - 1]} ${n}`; };
export const clockWords = (m) => (m === null ? '' : `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} ${m >= 720 ? 'PM' : 'AM'}`);
export const showWords = (s) => [s.on && dayName(s.on), clockWords(s.at)].filter(Boolean).join(' at '); const an = (t) => `${/^(8|11(?!\d)|18(?!\d)|[aeio])/i.test(t) ? 'an' : 'a'} ${t}`; const theName = (n) => (/\bfestival|\bfest\b|awards|week\b/i.test(n) && !/^the /i.test(n) ? `the ${n}` : n);
/** A cover letter to start from. */
export function coverFor({ kit, from, film, now }) { const l = said(kit, from, 'logline'); const kind = [said(kit, from, 'minutes') && `${said(kit, from, 'minutes')}-minute`, said(kit, from, 'genres')[0]?.toLowerCase(), (film.type ?? 'film').toLowerCase()].filter(Boolean).join(' '); return `Hello,\n\nThank you for looking at ${film.title}, ${an(kind)}.${l ? `\n\n${l}` : ''}${now.first_film === 'yes' ? '\n\nIt\'s my first film.' : ''}\n\nI'd love to show it to your audience, and I'll be there if you pick it.`; }
/** Asking a festival to drop its fee. Plenty say yes to a small film that asks early and politely. */
export const waiverFor = (f, { kit, from, film }) => `Hello,\n\nI've made ${film.title}, ${an([said(kit, from, 'minutes') && `${said(kit, from, 'minutes')}-minute`, (film.type ?? 'film').toLowerCase()].filter(Boolean).join(' '))}, and I'd love to submit it to ${theName(nameOf(f))}. We made it with what we had, so entry fees are hard for us. Do you have a fee waiver or a discount for independent filmmakers?\n\nThank you for reading, whatever the answer.`;

// --- telling people -------------------------------------------------------------------------------------------------------------------------
/** The laurels: a line over the name, the name, and the year. */
export function laurelOf(f) { const a = f.awards.find((x) => x.kind === 'win') ?? f.awards[0]; return { top: a ? [AWARDS.find(([k]) => k === a.kind)[1], a.name].filter(Boolean).join(', ') : 'Official selection', name: nameOf(f), year: (startOf(f) || '').slice(0, 4) }; }
export const newsFor = (f, film) => `${film.title} got into ${theName(nameOf(f))}${placeOf(f) ? ` in ${f.city || placeOf(f)}` : ''}. Thank you for making it with us.`;
/** Words somebody can post about their own part in it. `me` is { credit, role, kind }. */
export function postFor(f, film, me, today) {
  const role = String(me?.role ?? '').trim(); const s = showsOf(f).find((x) => x.on >= today); const a = f.awards.find((x) => x.kind === 'win');
  const first = !role ? `${film.title} is an official selection of ${theName(nameOf(f))}.` : me.kind === 'actor' ? `I play ${role} in ${film.title}, an official selection of ${theName(nameOf(f))}.` : `I worked on ${film.title} as ${role.toLowerCase()}, and it's an official selection of ${theName(nameOf(f))}.`;
  return [first, a && `It won${a.name ? ` ${a.name}` : ''}.`, s && `Come see it ${showWords(s)}${s.venue ? `, ${s.venue}` : ''}${f.city ? `, ${f.city}` : ''}.`, s && linkOf(s.tickets) && `Tickets: ${linkOf(s.tickets)}`].filter(Boolean).join(' ');
}
export const cutsFor = (now, personId) => now.cuts.filter((q) => linkOf(q.link) && (!q.who.length || q.who.includes(personId)));
/** What the film's page says about the run: only what a festival has let out. */
export const forPage = (now, today) => now.list.filter((f) => f.state === 'in' && f.name && !hushed(f, today)).sort((a, b) => (startOf(b) || '').localeCompare(startOf(a) || '')).map((f) => ({ ...laurelOf(f), place: placeOf(f), link: linkOf(f.link), shows: showsOf(f).filter((s) => s.on).map((s) => ({ on: s.on, words: showWords(s), venue: s.venue, tickets: linkOf(s.tickets) })) }));
export const proofLinks = (now) => now.list.filter((f) => f.state === 'in' && linkOf(f.schedule)).map((f) => ({ id: f.id, name: nameOf(f), link: linkOf(f.schedule) }));
