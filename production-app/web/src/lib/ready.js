// Getting ready to shoot (module 'ready'), shared by the server, the app and the preview: the crew, rehearsals, places, things, papers and
// food a film needs before its first day. What the film needs is read from the script, the schedule, What You Got, the cast list and
// Chain of Title every time, and never copied. Only the answers are kept here. Nothing in it stops anyone, and nothing is sent to anyone.
import { linkOf, sameName, whenLine } from './casting.js';
import { isOmitted, isOutside, laidOut, namesIn, placeOf, spanOf } from './shootPlan.js';
import { mergeFields, same } from './storyPlan.js';
import { couldCover, JOBS as ROLES_FOR, keyOf, titled } from './twoBudgets.js';

export const LIMITS = { people: 200, crew: 120, rehearsals: 100, spots: 300, things: 800, papers: 300, food: 200, name: 120, line: 200, note: 1000, link: 500, diets: 1000 };
export const EMPTY = { people: [], crew: [], rehearsals: [], spots: [], things: [], papers: [], food: [], diets: '' };
export const FIELDS = Object.keys(EMPTY); const LISTS = FIELDS.filter((k) => Array.isArray(EMPTY[k]));
export const NAMES = { people: 'the people', crew: 'who does what', rehearsals: 'rehearsals', spots: 'places', things: 'things to get', papers: 'paperwork', food: 'meals', diets: 'what people can\'t eat' };
export const SAID = [['', 'Not asked'], ['asked', 'Asked'], ['yes', 'Said yes'], ['no', 'Can\'t']];
export const SPOT = [['idea', 'An idea'], ['asked', 'Asked'], ['locked', 'Locked']];
/** Where a thing comes from. '' is not settled yet. */
export const FROM = [['own', 'Ours'], ['borrow', 'Borrowing'], ['rent', 'Renting'], ['buy', 'Buying'], ['make', 'Making it'], ['without', 'Doing without']];
export const PAPER = [['', 'Not started'], ['asked', 'Asked for'], ['done', 'Done'], ['none', 'Not needed']];

let made = 0; export const newId = (k = 'x') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const line = (v, max = LIMITS.line) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const words = (v, max = LIMITS.note) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : '');
const one = (v, list, or = '') => (list.some(([k]) => k === v) ? v : or);
const CLEAN = {
  people: (p) => ({ card: line(p.card, 80), name: line(p.name, LIMITS.name), email: line(p.email), phone: line(p.phone, 40), said: one(p.said, SAID), note: words(p.note) }),
  crew: (j) => ({ job: line(j.job, LIMITS.name), who: line(j.who, 80), skip: Boolean(j.skip) }),
  rehearsals: (r) => ({ on: day(r.on), at: Number.isInteger(r.at) && r.at >= 0 && r.at < 1440 ? r.at : null, online: Boolean(r.online), where: line(r.where, LIMITS.link), who: [...new Set((Array.isArray(r.who) ? r.who : []).map((n) => line(n, LIMITS.name)).filter(Boolean))].slice(0, 40), scenes: [...new Set((Array.isArray(r.scenes) ? r.scenes : []).map((n) => line(n, 20)).filter(Boolean))].slice(0, 60), note: words(r.note), done: Boolean(r.done) }),
  spots: (p) => ({ place: line(p.place, 160), card: line(p.card, 80), name: line(p.name, LIMITS.name), address: line(p.address), contact: line(p.contact, LIMITS.name), phone: line(p.phone, 40), link: line(p.link, LIMITS.link), state: one(p.state, SPOT, 'idea'), note: words(p.note) }),
  things: (t) => ({ name: line(t.name, LIMITS.name), kind: line(t.kind, 20), source: one(t.source, FROM), from: line(t.from), got: Boolean(t.got), by: day(t.by), note: words(t.note) }),
  papers: (p) => ({ name: line(p.name, LIMITS.name), state: one(p.state, PAPER), who: line(p.who), until: day(p.until), link: line(p.link, LIMITS.link), note: words(p.note) }),
  food: (m) => ({ plan: words(m.plan, 300), ok: Boolean(m.ok) }),
};
/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanReady(b) {
  const out = {};
  for (const k of LISTS) {
    if (!(k in b)) continue; if (!Array.isArray(b[k])) throw new Error('That isn\'t a list this can keep.'); if (b[k].length > LIMITS[k]) throw new Error(`There's room for ${LIMITS[k]} here.`);
    const ids = new Set(); out[k] = b[k].filter((x) => x && typeof x === 'object').map((x) => { let id = String(x.id ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, 200) || newId(k[0]); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...CLEAN[k](x) }; });
  }
  if ('diets' in b) out.diets = words(b.diets, LIMITS.diets);
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeReady = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: LISTS }, from, mine, theirs);

/** Changes one answer, or writes the first one. An answer is kept under what it answers, like "props|matchbook". */
export const setIn = (now, list, id, more) => { const had = now[list].some((x) => x.id === id); return { [list]: had ? now[list].map((x) => (x.id === id ? { ...x, ...more } : x)) : [...now[list], { id, ...CLEAN[list]({}), ...more }] }; };
export const dropIn = (now, list, id) => ({ [list]: now[list].filter((x) => x.id !== id) });
export const blank = (list, more = {}) => ({ id: newId(list[0]), ...CLEAN[list]({}), ...more });

const real = (all) => (all.scenes ?? []).filter((s) => !isOmitted(s)); const tagged = (all, ...kinds) => real(all).flatMap((s) => (s.items ?? []).filter((i) => kinds.includes(i.category)).map((i) => ({ ...i, scene: s.number })));
const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : String(l[0] ?? '')); const many = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`; const some = (l, max) => (l.length > max ? and([...l.slice(0, max), `${l.length - max} more`]) : and(l)); const lower = (n) => n.charAt(0).toLowerCase() + n.slice(1); const inScenes = (list) => { const n = [...new Set(list)]; return `${n.length === 1 ? 'scene' : 'scenes'} ${and(n)}`; };
/** The first and last day of the shoot: the schedule's own dates when it has them, then the project's. */
export const datesOf = (all) => spanOf((all.days ?? []).filter((d) => d.scenes?.length)) ?? { start: all.film?.dates?.start ?? '', end: all.film?.dates?.end || all.film?.dates?.start || '' };
export const shootDays = (all) => laidOut(all.days ?? [], all.scenes ?? []).days.filter((d) => d.list.length);

// --- crew --------------------------------------------------------------------------------------------------------------------------
// Joey's basic crew, in the order people are found: director, DP, then the department heads. One person can do several of these, and an
// empty one never holds anything up. The editor can come later.
const BASIC = [['first', 'director', 'Director'], ['first', 'producer', 'Producer'], ['first', 'dp', 'Director of photography'], ['first', 'ad', 'First assistant director'], ['heads', 'gaffer', 'Gaffer'], ['heads', 'sound', 'Sound recordist and boom operator'], ['heads', 'art', 'Art department'], ['heads', 'wardrobe', 'Wardrobe'], ['heads', 'hmu', 'Hair and makeup'],
  ['hands', 'pa1', 'Production assistant'], ['hands', 'pa2', 'Second production assistant'], ['hands', 'driver', 'Driver'], ['later', 'editor', 'Editor']];
export const GROUPS = [['first', 'Find these first'], ['heads', 'Department heads'], ['script', 'Because of the script'], ['hands', 'More hands'], ['own', 'You added'], ['later', 'Can come later']];
const DEPT = { director: 'Production', producer: 'Production', dp: 'Camera', ad: 'Production', gaffer: 'Grip & Electric', sound: 'Sound', art: 'Art', wardrobe: 'Wardrobe', hmu: 'Hair & Makeup', pa1: 'Production', pa2: 'Production', driver: 'Transport', editor: 'Post' };
const GUN = /\b(guns?|rifles?|pistols?|revolvers?|shotguns?|firearms?|handguns?)\b/i; const rolesOf = (id) => ROLES_FOR[id.replace(/\d$/, '')] ?? [];
/** What the script asks for that a small crew doesn't cover, each with the reason. */
function fromScript(all) {
  const out = []; const stunts = tagged(all, 'stunts'); const guns = tagged(all, 'props', 'sfx').filter((i) => GUN.test(i.label)); const sfx = tagged(all, 'sfx').filter((i) => !guns.includes(i)); const kids = (all.cast ?? []).filter((p) => p.minor);
  if (stunts.length) out.push(['stunts', 'Stunt coordinator', `There's a stunt in ${inScenes(stunts.map((i) => i.scene))}.`]); if (guns.length) out.push(['armorer', 'Armorer', `There's a gun in ${inScenes(guns.map((i) => i.scene))}, even if it's a prop.`]);
  if (sfx.length) out.push(['effects', 'Special effects', `${titled(sfx[0].label)}${sfx.length > 1 ? ` and ${sfx.length - 1} more` : ''} in ${inScenes(sfx.map((i) => i.scene))}.`]); if (kids.length) out.push(['guardian', 'Someone to look after the under-18s', `${kids.length === 1 ? 'One actor is' : `${kids.length} actors are`} under 18.`]);
  return out;
}
const WHY = { wardrobe: ['wardrobe', 'piece of clothing', 'pieces of clothing'], hmu: ['makeup', 'look to make', 'looks to make'], art: ['props', 'prop', 'props'], driver: ['vehicle', 'vehicle', 'vehicles'] };
const whyOf = (id, all) => { const w = WHY[id]; const n = w ? new Set(tagged(all, w[0]).map((i) => i.label.toLowerCase())).size : 0; return n ? `The script has ${many(n, w[1], w[2])}.` : ''; };
/** Someone on the studio's list is shown as their own card says, so a new phone number there is the one here. */
export function personOf(p, all) { const c = p.card && (all.list ?? []).find((x) => x.kind === 'person' && x.id === p.card); return c ? { ...p, name: c.name, email: c.email || p.email, phone: c.phone || p.phone, available: c.available ?? '', roles: c.roles ?? [] } : p; }
export const listed = (p, all) => (all.crewList ?? []).find((x) => (p.email && x.email ? x.email.toLowerCase() === p.email.toLowerCase() : sameName(x.name, p.name))) ?? null;
/** Every job, in the order to fill them, with who has it. Someone who's already on the cast and crew list fills theirs without being asked for twice. */
export function jobsOf(now, all) {
  const rows = [...BASIC.map(([group, id, name]) => ({ id, name, group, why: whyOf(id, all) })), ...fromScript(all).map(([id, name, why]) => ({ id, name, group: 'script', why })), ...now.crew.filter((j) => j.job).map((j) => ({ id: j.id, name: j.job, group: 'own', why: '' }))]; const used = new Set();
  return rows.map((j) => {
    const a = now.crew.find((x) => x.id === j.id); const mine = a?.who && now.people.find((p) => p.id === a.who); if (mine) { const p = personOf(mine, all); return { ...j, skip: false, person: p, listed: listed(p, all) }; }
    if (a?.skip) return { ...j, skip: true, person: null, listed: null };
    const at = (all.crewList ?? []).find((x) => !used.has(`${x.id}|${j.id.replace(/\d$/, '')}`) && x.role.split(/\s*[,/]\s*(?!Electric|Colorist)/).some((r) => rolesOf(j.id).includes(r.trim()) || sameName(r, j.name))); if (at) used.add(`${at.id}|${j.id.replace(/\d$/, '')}`);
    const here = at && now.people.find((p) => sameName(p.name, at.name) && (!p.email || !at.email || p.email.toLowerCase() === at.email.toLowerCase())); if (here) return { ...j, skip: false, auto: true, person: personOf(here, all), listed: at };
    return { ...j, skip: false, auto: Boolean(at), person: at ? personOf({ id: '', card: (all.list ?? []).find((x) => x.kind === 'person' && x.email && x.email.toLowerCase() === (at.email ?? '').toLowerCase())?.id ?? '', name: at.name, email: at.email, phone: '', said: 'yes', note: '' }, all) : null, listed: at ?? null };
  });
}
export const jobsFor = (jobs, p) => jobs.filter((j) => j.person && (p.id ? j.person.id === p.id : sameName(j.person.name, p.name)));
/** Who on the studio's list does this job, the ones who say they do it first, then everyone else but the actors. */
export function couldDo(id, all) { const want = rolesOf(id); const people = (all.list ?? []).filter((x) => x.kind === 'person'); const does = (p) => p.roles.some((r) => want.includes(r)); return [...people.filter(does).map((p) => ({ ...p, does: true })), ...people.filter((p) => !does(p) && p.roles.some((r) => r !== 'Actor')).map((p) => ({ ...p, does: false }))]; }
/** Gives a job to someone, using the one card they have here if they do another job already. */
export function giveJob(now, id, who) { const had = now.people.find((p) => (who.card ? p.card === who.card : sameName(p.name, who.name) && (!who.email || !p.email || p.email.toLowerCase() === who.email.toLowerCase()))); const p = had ?? blank('people', who); return { ...(had ? {} : { people: [...now.people, p] }), ...setIn(now, 'crew', id, { who: p.id, skip: false }) }; }
/** Takes someone off a job. With no job left, their card here goes too. Their card in What You Got stays. */
export function freeJob(now, id) { const who = now.crew.find((j) => j.id === id)?.who; const crew = now.crew.map((j) => (j.id === id ? { ...j, who: '' } : j)).filter((j) => j.job || j.who || j.skip); return { crew, ...(who && !crew.some((j) => j.who === who) ? { people: now.people.filter((p) => p.id !== who) } : {}) }; }
export const missingFor = (p) => (!p.name ? 'their name' : !/^\S+@\S+\.\S+$/.test(p.email) ? 'their email' : '');
export const inviteFor = (p, jobs) => ({ kind: 'crew', name: p.name, email: p.email, role: jobs.map((j) => (rolesOf(j.id)[0] ?? j.name)).filter((r, i, l) => l.indexOf(r) === i).join(', ').slice(0, 80), department: DEPT[jobs[0]?.id] ?? '' });
/** What they bring: the gear on their own card, read where it is. */
export const kitOf = (p, all) => (p.card ? (all.list ?? []).filter((x) => x.kind === 'gear' && x.owner === p.card) : []);
const AS = { pa1: 'a production assistant', pa2: 'a production assistant', art: 'the head of the art department', wardrobe: 'the head of wardrobe', hmu: 'the hair and makeup artist', effects: 'the special effects person', guardian: 'the person looking after our actors under 18' };
/** A message offering the job, to send yourself. It says the dates, because that's what they check first. */
export function offerText(p, { jobs, film, dates }) {
  const w = whenLine(dates); const kind = { Short: 'a short film', Feature: 'a feature film', Series: 'a series', 'Web series': 'a web series', Documentary: 'a documentary', 'Music video': 'a music video' }[film.type] ?? 'a film'; const as = [...new Set(jobs.map((j) => AS[j.id] ?? `the ${j.name.toLowerCase()}`))];
  return [`Hi ${p.name.split(' ')[0] || 'there'},`, `I'm making ${kind} called ${film.title}, and I'd love you to be ${and(as) || 'part of the crew'}.`, w ? `We shoot ${w}. Are you free?` : 'We shoot [shoot dates]. Are you free?', ...(film.logline ? [film.logline] : []), 'If you say yes, I\'ll send you an invite to fill in your details, with the indie film collective\'s crew agreement to read and sign.', 'Thank you!'].join('\n\n');
}

// --- rehearsals --------------------------------------------------------------------------------------------------------------------
/** Everyone who could be asked to one: the cast by the part they play, then who's been given a part in casting. */
export function actorsOf(all) { const out = []; for (const p of [...(all.cast ?? []), ...(all.chosen ?? [])]) if (!out.some((x) => sameName(x.name, p.name))) out.push(p); return out; }
export const inOrder = (list) => [...list].sort((a, b) => (a.done - b.done) || (a.on || '9').localeCompare(b.on || '9') || (a.at ?? 1440) - (b.at ?? 1440));
/** What's worth a second look before it goes out, in plain words. */
export function watchRehearsal(r, all) {
  const { start, end } = datesOf(all); const kids = r.who.filter((n) => actorsOf(all).some((p) => p.minor && sameName(p.name, n)));
  return [r.on && start && r.on > end && 'This is after the shoot.', r.on && start && r.on >= start && r.on <= end && 'This is during the shoot.', kids.length && `${and(kids)} ${kids.length > 1 ? 'are' : 'is'} under 18, so write to their parent or guardian, who comes along or joins the call.`].filter(Boolean);
}
export function rehearsalText(r, { film, when, minors = false }) { const link = linkOf(r.where); return [minors ? 'Hi,' : `Hi ${r.who.length === 1 ? r.who[0].split(' ')[0] : 'everyone'},`, `We're rehearsing ${film.title}${when ? ` on ${when}` : ''}${r.online ? ', by video call' : r.where ? `, at ${r.where}` : ''}.${r.online && link ? ` Join here: ${link}` : ''}`, ...(r.scenes.length ? [`We'll work on ${inScenes(r.scenes)}.`] : []), ...(minors ? ['A parent or guardian is welcome the whole time.'] : []), 'Please tell me if you can make it. Thank you!'].join('\n\n'); }

// --- places ------------------------------------------------------------------------------------------------------------------------
export const spotOf = (s, all) => { const c = s.card && (all.list ?? []).find((x) => x.kind === 'place' && x.id === s.card); return c ? { ...s, name: c.name, address: c.address || s.address, contact: c.contact || s.contact, phone: c.phone || s.phone } : s; };
/** Every place in the script, with what's been found for it, and the shoot days it's needed. A place that left the script keeps what was found. */
export function placesOf(now, all) {
  const by = new Map(); for (const s of real(all)) { const k = keyOf('place', placeOf(s)); if (!by.has(k)) by.set(k, { id: k, name: titled(placeOf(s)), scenes: [], outside: false }); const p = by.get(k); p.scenes.push(s.number); p.outside ||= isOutside(s); }
  const days = shootDays(all); for (const p of by.values()) p.days = days.filter((d) => d.list.some((s) => p.scenes.includes(s.number)));
  const rows = [...by.values()]; const left = now.spots.filter((s) => !by.has(s.place)); if (left.length) rows.push({ id: '', name: rows.length ? 'Other places' : 'Places', scenes: [], days: [], outside: false });
  return rows.map((p) => { const spots = (p.id ? now.spots.filter((s) => s.place === p.id) : left).map((s) => spotOf(s, all)); return { ...p, spots, locked: spots.find((s) => s.state === 'locked') ?? null }; }).sort((a, b) => Boolean(b.id) - Boolean(a.id) || (a.days[0]?.n ?? 999) - (b.days[0]?.n ?? 999));
}
/** Locks one, and the others found for the same place go back to being ideas. */
export const lockSpot = (now, id) => { const at = now.spots.find((s) => s.id === id); return { spots: now.spots.map((s) => (s.id === id ? { ...s, state: 'locked' } : s.place && s.place === at?.place && s.state === 'locked' ? { ...s, state: 'idea' } : s)) }; };
/** Places on the studio's list nobody has put forward for this one yet. */
export const listPlaces = (now, all, place) => (all.list ?? []).filter((x) => x.kind === 'place' && !now.spots.some((s) => s.card === x.id && s.place === place));

// --- things ------------------------------------------------------------------------------------------------------------------------
export const KINDS = [['props', 'Props'], ['wardrobe', 'Wardrobe'], ['makeup', 'Hair and makeup'], ['set', 'Set dressing'], ['vehicle', 'Vehicles'], ['sfx', 'Special effects'], ['gear', 'Equipment']];
const GEAR = [['camera', 'Camera package'], ['lenses', 'Lenses'], ['lights', 'Lighting and grip package'], ['mics', 'Sound package']]; const SET = { own: 'own', borrow: 'borrow', rent: 'rent' };
const wordsOf = (v) => v.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? [];
/**
 * Everything the film needs, from the breakdown, plus a basic set of equipment and whatever was added. `have` is what the crew or the
 * studio already has that would do: someone on the crew first, because they're coming anyway.
 */
export function thingsOf(now, all, jobs = jobsOf(now, all)) {
  const by = new Map(); for (const [k] of KINDS) for (const i of tagged(all, k)) { const id = keyOf(k, i.label); if (!by.has(id)) by.set(id, { id, kind: k, name: titled(i.label), scenes: [] }); const t = by.get(id); if (!t.scenes.includes(i.scene)) t.scenes.push(i.scene); }
  for (const [id, name] of GEAR) by.set(`gear|${id}`, { id: `gear|${id}`, kind: 'gear', name, scenes: [] });
  for (const t of now.things) if (!by.has(t.id)) by.set(t.id, { id: t.id, kind: KINDS.some(([k]) => k === t.kind) ? t.kind : 'props', name: t.name, scenes: [], own: true });
  const crew = new Set(jobs.map((j) => j.person?.card).filter(Boolean)); const days = shootDays(all); const list = (all.list ?? []).filter((x) => x.kind === 'gear' && (!x.owner || crew.has(x.owner) || x.source !== 'own'));
  return [...by.values()].map((t) => {
    const a = now.things.find((x) => x.id === t.id) ?? { id: t.id, ...CLEAN.things({}) }; const first = days.find((d) => d.list.some((s) => t.scenes.includes(s.number)));
    const have = t.name ? couldCover({ from: t.id, name: t.name, cat: '' }, (all.list ?? []).filter((x) => x.kind === 'gear' && (!x.owner || crew.has(x.owner)))).slice(0, 4) : [];
    const rents = t.name ? list.filter((x) => x.source === 'rent' && wordsOf(x.name).some((w) => wordsOf(t.name).includes(w))).slice(0, 2) : [];
    return { ...t, a, have: [...have, ...rents], first: first ?? null, settled: Boolean(a.source), open: !a.got && a.source !== 'without' };
  });
}
/** Uses something from the studio's list. A thing somebody on the crew owns comes with them. */
export const takeFrom = (x) => ({ source: x.owner ? 'own' : SET[x.source] ?? 'own', from: [x.name, x.ownerName || x.from].filter(Boolean).join(', ').slice(0, LIMITS.line) });

// --- papers ------------------------------------------------------------------------------------------------------------------------
const DONE = ['received', 'signed']; const about = (item, name) => { const a = name.toLowerCase().trim(); return a.length > 2 && `${item.title} ${item.party}`.toLowerCase().includes(a); };
/**
 * The papers a film needs before it shoots. Releases and music live in Chain of Title when that's on, so their state is read from there.
 * The app says what's needed. It never writes a release, and never says a paper is good: that's for whoever checks it.
 */
export function papersOf(now, all) {
  const cot = all.cot ?? []; const places = placesOf(now, all); const locked = places.flatMap((p) => p.spots.filter((s) => s.state === 'locked')); const uniq = [...new Map(locked.map((s) => [(s.card || s.name.toLowerCase()), s])).values()]; const out = [];
  const paper = (id, name, why, { cat, find, later = false, own = false } = {}) => { const a = now.papers.find((x) => x.id === id) ?? { id, ...CLEAN.papers({}) }; const stand = (i) => (DONE.includes(i.status) ? 'done' : i.status === 'not_needed' ? 'none' : i.status === 'requested' ? 'asked' : ''); const its = cat && all.cotOn ? cot.filter((i) => i.category === cat && (!find || about(i, find))) : []; const it = its.sort((x, y) => ['', 'asked', 'done', 'none'].indexOf(stand(x)) - ['', 'asked', 'done', 'none'].indexOf(stand(y)))[0] ?? null; const state = it ? stand(it) : a.state; out.push({ id, name, why, cat: cat ?? 'other', a, cot: it, state, later, own, open: !later && !['done', 'none'].includes(state) }); };
  for (const s of uniq) paper(`rel|${s.id}`, `Location release for ${s.name || 'a place'}`, 'The owner says yes, in writing, before you shoot there.', { cat: 'location', find: s.name });
  const out2 = places.filter((p) => p.outside).map((p) => p.locked?.name || p.name);
  paper('permit', 'Film permit', out2.length ? `Ask the city or town about ${and(out2)}. Streets, parks and other public places often need one.` : 'Ask the city or town. Streets, parks and other public places often need one.');
  paper('insurance', 'Production insurance', 'Owners, rental houses and permit offices often ask to see it.');
  const rented = now.things.filter((t) => t.source === 'rent'); if (rented.length) paper('cert', 'Insurance papers for the rental house', 'You\'re renting equipment. Ask what they need to see before pickup.');
  if (tagged(all, 'extras').length) paper('extras', 'Appearance releases for the extras', `There are extras in ${inScenes(tagged(all, 'extras').map((i) => i.scene))}. Each one signs.`, { cat: 'appearance' });
  if ((all.cast ?? []).some((p) => p.minor)) paper('minors', 'Work papers for actors under 18', 'Many places ask for a permit and limit their hours. Check the rules where you shoot.');
  paper('music', 'Music', 'Written permission for each song, or music that\'s royalty-free. It can wait for the edit unless it plays on set.', { cat: 'music', later: true });
  for (const p of now.papers.filter((x) => x.name)) paper(p.id, p.name, '', { own: true });
  return out;
}

// --- food --------------------------------------------------------------------------------------------------------------------------
/** Who eats on each shoot day: the cast in that day's scenes, the extras, and everyone on the crew who works by the day. */
export function mealsOf(now, all, jobs = jobsOf(now, all)) {
  const crew = new Set(jobs.filter((j) => j.person && j.id !== 'editor').map((j) => j.person.name.toLowerCase())).size;
  return shootDays(all).map((d) => {
    const extras = d.list.reduce((n, s) => Math.max(n, (s.items ?? []).filter((i) => i.category === 'extras').reduce((a, i) => a + (Number(/\d{1,3}/.exec(i.label)?.[0]) || 1), 0)), 0); const cast = namesIn(d.list.map((s) => ({ cast: (s.items ?? []).filter((i) => i.category === 'cast').map((i) => i.label) }))).length;
    const a = now.food.find((x) => x.id === d.id) ?? { id: d.id, plan: '', ok: false }; return { id: d.id, n: d.n, date: d.date, cast, extras, crew, heads: cast + extras + crew, a, open: !a.ok };
  });
}

// --- what's left ---------------------------------------------------------------------------------------------------------------------
const SIGNED = ['Signed', 'Wrapped'];
/** What's still open before the first day, a part at a time, soonest useful first. */
export function leftOf(now, all) {
  const jobs = jobsOf(now, all); const places = placesOf(now, all).filter((p) => p.id); const things = thingsOf(now, all, jobs); const papers = papersOf(now, all); const meals = mealsOf(now, all, jobs); const want = jobs.filter((j) => !j.skip && j.group !== 'later'); const filled = want.filter((j) => j.person); const dates = datesOf(all);
  const cast = all.cast ?? []; const crew = [...new Map(filled.map((j) => [j.person.name.toLowerCase(), j])).values()]; const unsigned = [...cast.filter((p) => !SIGNED.includes(p.status)).map((p) => p.name), ...crew.filter((j) => !SIGNED.includes(j.listed?.status)).map((j) => j.person.name)];
  const row = (id, tab, name, n, of, say) => ({ id, tab, name, n, of, say, done: of > 0 && n === of });
  return { dates, rows: [
    row('crew', 'crew', 'Crew', filled.length, want.length, filled.length < want.length ? `Still to find: ${some(want.filter((j) => !j.person).map((j) => (j.group === 'own' ? j.name : lower(j.name))), 3)}.` : 'Everyone you need is found.'),
    ...(all.castOn && cast.length + crew.length ? [row('signed', 'cast', 'Agreements', cast.length + crew.length - unsigned.length, cast.length + crew.length, unsigned.length ? `Not signed yet: ${some(unsigned, 3)}.` : 'The cast and crew have signed.')] : []),
    row('rehearsals', 'rehearsals', 'Rehearsals', now.rehearsals.filter((r) => r.done).length, now.rehearsals.length, now.rehearsals.length ? (now.rehearsals.every((r) => r.done) ? 'All held.' : `${many(now.rehearsals.filter((r) => !r.done).length, 'rehearsal')} to go.`) : 'None planned yet.'),
    row('places', 'places', 'Places', places.filter((p) => p.locked).length, places.length, places.length ? (places.every((p) => p.locked) ? 'Every place is locked.' : `Not locked: ${some(places.filter((p) => !p.locked).map((p) => p.name), 3)}.`) : 'They come from the script.'),
    row('things', 'things', 'Props, wardrobe and equipment', things.filter((t) => !t.open).length, things.length, things.every((t) => !t.open) ? 'Everything is in hand.' : things.some((t) => !t.settled) ? `${many(things.filter((t) => !t.settled).length, 'thing')} with nowhere to come from yet.` : `${many(things.filter((t) => t.open).length, 'thing')} still to pick up.`),
    row('papers', 'papers', 'Paperwork', papers.filter((p) => !p.open && !p.later).length, papers.filter((p) => !p.later).length, papers.some((p) => p.open) ? `Open: ${some(papers.filter((p) => p.open).map((p) => (p.own ? p.name : lower(p.name))), 2)}.` : 'All in.'),
    row('food', 'food', 'Food', meals.filter((m) => !m.open).length, meals.length, meals.length ? (meals.every((m) => !m.open) ? 'Every shoot day is covered.' : `${many(meals.filter((m) => m.open).length, 'day')} with nothing set. It can be the last thing you do.`) : 'It needs a schedule first.')] };
}
