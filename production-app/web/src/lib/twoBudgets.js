// The two budgets (module 'two_budgets'), shared by the server, the app and the preview. It's one list of lines, priced twice. The A budget
// is every line at its full price, the one investors see. The B budget is the same line answered for real: you have it, you got a better
// price, or you're doing without. What's between the two is what the filmmaker brings. Lines are offered from the breakdown, the schedule
// and a small crew, and nothing here ever makes up a price.
import { BUDGET_CATEGORIES } from '../../../worker/src/pay.js';
import { DEFAULTS as SHOOT, isOmitted, laidOut, placeOf } from './shootPlan.js';
import { mergeFields, same } from './storyPlan.js';

export const CATEGORIES = BUDGET_CATEGORIES;
export const UNITS = { flat: 'once', day: 'a day', week: 'a week' };
/** How a line is answered for the B budget. '' is not answered yet, and counts at full price until it is. */
export const ANSWERS = ['', 'full', 'have', 'price', 'without'];
export const LIMITS = { lines: 500, name: 120, note: 300, count: 999, times: 999, cents: 1e10, skipped: 800 };
export const EMPTY = { lines: [], cushion: 10, skipped: [] };
export const FIELDS = ['lines', 'cushion', 'skipped'];
export const NAMES = { lines: 'budget lines', cushion: 'cushion', skipped: 'things left out' };

let made = 0; export const newId = () => `b${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
export const newLine = (more = {}) => ({ id: newId(), cat: 'Other', name: '', count: 1, unit: 'flat', times: null, rate: null, b: '', ours: null, have: '', from: '', note: '', ...more });
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const cents = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Math.max(0, Math.min(LIMITS.cents, Math.round(Number(v)))) : null);
/** Halves are allowed: half a day of a studio is a real thing to pay for. */
const halves = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.max(0.5, Math.min(LIMITS.times, Math.round(Number(v) * 2) / 2)));

/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanBudget(b) {
  const out = {};
  if ('lines' in b) {
    if (!Array.isArray(b.lines)) throw new Error('That isn\'t a budget.'); if (b.lines.length > LIMITS.lines) throw new Error(`A budget can hold ${LIMITS.lines} lines.`); const ids = new Set();
    out.lines = b.lines.filter((l) => l && typeof l === 'object').map((l, i) => {
      let id = text(l.id, 40).replace(/[^\w-]/g, '') || `b${i + 1}`; while (ids.has(id)) id = `${id}x`; ids.add(id);
      return { id, cat: CATEGORIES.includes(l.cat) ? l.cat : 'Other', name: text(l.name, LIMITS.name), count: Math.max(1, Math.min(LIMITS.count, Math.round(Number(l.count)) || 1)), unit: Object.hasOwn(UNITS, l.unit) ? l.unit : 'flat', times: halves(l.times),
        rate: cents(l.rate), b: ANSWERS.includes(l.b) ? l.b : '', ours: cents(l.ours), have: text(l.have, 160), from: text(l.from, 160), note: text(l.note, LIMITS.note) };
    });
  }
  if ('cushion' in b) { const n = Math.round(Number(b.cushion)); if (!(n >= 0 && n <= 50)) throw new Error('The cushion can be from 0 to 50 percent.'); out.cushion = n; }
  if ('skipped' in b) { const seen = new Set(); out.skipped = (Array.isArray(b.skipped) ? b.skipped : []).map((x) => ({ id: text(x?.id, 160) })).filter((x) => x.id && !seen.has(x.id) && seen.add(x.id)).slice(-LIMITS.skipped); }
  return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergeBudgets = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: ['lines', 'skipped'] }, from, mine, theirs);

// --- the shoot it pays for ---------------------------------------------------------------------------------------------------------
/** "RHEA'S APARTMENT" reads better as "Rhea's Apartment" on a budget. Anything not all in capitals is left as it was written. */
export const titled = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s);
export const keyOf = (kind, name) => `${kind}|${String(name).trim().toLowerCase()}`.slice(0, 160);
const things = (s) => [...(s.items ?? []).map((i) => [i.category, i.label]), ['place', placeOf(s)]];
/**
 * How many days there are to pay for, and how many of them each person, place and thing is there. The schedule says so when there is
 * one, then the shoot dates, and before either it's a guess from the script's length. `from` says which, so nobody mistakes a guess.
 */
export function shootOf({ days = [], perDay = SHOOT.perDay, off = SHOOT.off, scenes = [], dates = {} }) {
  const real = scenes.filter((s) => !isOmitted(s)); const by = new Map(); const add = (k, d) => { if (!by.has(k)) by.set(k, new Set()); by.get(k).add(d); };
  const set = laidOut(days, scenes).days.filter((d) => d.list.length);
  if (set.length) { set.forEach((d, i) => d.list.forEach((s) => things(s).forEach(([k, n]) => add(keyOf(k, n), i)))); return { days: set.length, from: 'schedule', by: Object.fromEntries([...by].map(([k, v]) => [k, v.size])) }; }
  let n = 0; let from = 'guess';
  if (dates.shootStart) { const end = dates.shootEnd || dates.shootStart; for (let t = Date.parse(`${dates.shootStart}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`) && n < 400; t += 864e5) n += off.includes(new Date(t).getUTCDay()) && dates.shootEnd ? 0 : 1; from = 'dates'; }
  if (!n) { n = Math.max(1, Math.ceil(real.reduce((a, s) => a + (s.eighths || 0), 0) / perDay)); from = 'guess'; }
  real.forEach((s, i) => things(s).forEach(([k, x]) => add(keyOf(k, x), i)));   // without a schedule nobody can be there more days than there are scenes for them
  return { days: n, from, by: Object.fromEntries([...by].map(([k, v]) => [k, Math.min(n, v.size)])) };
}
/** How many days or weeks a line runs. Left alone, it follows the schedule, and moves when the schedule does. */
export const followed = (l, shoot) => (l.unit === 'day' ? shoot.by[l.from] ?? shoot.days : l.unit === 'week' ? Math.max(1, Math.ceil(shoot.days / 5)) : 1);
export const timesOf = (l, shoot) => (l.unit === 'flat' ? 1 : l.times ?? followed(l, shoot));

// --- adding it up ------------------------------------------------------------------------------------------------------------------
/** A line that needs an answer for the B budget. A better price isn't an answer until it has a figure, and something that costs nothing needs no answer. */
export const isOpen = (l) => (l.b === '' && l.rate !== 0) || (l.b === 'price' && l.ours === null);
export function amounts(l, shoot) {
  const n = l.count * timesOf(l, shoot); const a = Math.round((l.rate ?? 0) * n);
  return { a, b: l.b === 'have' || l.b === 'without' ? 0 : l.b === 'price' && l.ours !== null ? Math.round(l.ours * n) : a };
}
export function addUp({ lines, cushion }, shoot) {
  const cats = CATEGORIES.map((cat) => ({ cat, a: 0, b: 0, lines: [] })); const t = { a: 0, b: 0, have: 0, better: 0, without: 0, noPrice: 0, open: 0 };
  for (const l of lines) {
    const x = amounts(l, shoot); const k = cats.find((c) => c.cat === l.cat); k.lines.push({ l, ...x }); k.a += x.a; k.b += x.b; t.a += x.a; t.b += x.b;
    if (l.b === 'have') t.have += x.a; else if (l.b === 'without') t.without += x.a; else if (l.b === 'price' && l.ours !== null) t.better += x.a - x.b;
    if (l.rate === null) t.noPrice += 1; if (isOpen(l)) t.open += 1;
  }
  const extra = (n) => Math.round((n * cushion) / 1e4) * 100; const over = { a: extra(t.a), b: extra(t.b) }; const A = t.a + over.a; const B = t.b + over.b;
  // The cushion is in whole dollars and shrinks along with the lines. What rounding leaves over goes to the biggest part, so the three add up to the gap.
  const parts = { have: t.have + extra(t.have), better: t.better + extra(t.better), without: t.without + extra(t.without) }; const big = Object.keys(parts).reduce((x, k) => (parts[k] > parts[x] ? k : x)); parts[big] += A - B - parts.have - parts.better - parts.without;
  return { ...t, over, A, B, gap: A - B, parts, cats: cats.filter((c) => c.lines.length) };
}

// --- what to put on it -------------------------------------------------------------------------------------------------------------
// Joey's basic crew, with the writer and producer an investor expects to see, and an editor, who always comes later. Who does two jobs
// is an answer for the B budget, so each job is a line.
const CREW = [['writer', 'Above the line', 'Writer', 'flat'], ['producer', 'Above the line', 'Producer', 'flat'], ['director', 'Above the line', 'Director', 'day'], ['dp', 'Camera', 'Director of photography', 'day'], ['ad', 'Crew labor', 'First assistant director', 'day'],
  ['gaffer', 'Grip & Electric', 'Gaffer', 'day'], ['sound', 'Sound', 'Sound recordist and boom operator', 'day'], ['art', 'Art & Props', 'Art department', 'day'], ['wardrobe', 'Wardrobe', 'Wardrobe', 'day'], ['hmu', 'Hair & Makeup', 'Hair and makeup artist', 'day'],
  ['pa', 'Crew labor', 'Production assistants', 'day', 2], ['driver', 'Transportation', 'Driver', 'day'], ['editor', 'Post-production', 'Editor', 'flat']];
const GEAR = [['camera', 'Camera', 'Camera package'], ['lenses', 'Camera', 'Lenses'], ['lights', 'Grip & Electric', 'Lighting and grip package'], ['mics', 'Sound', 'Sound package']];
const MORE = [['permits', 'Locations', 'Film permits', 'flat'], ['insurance', 'Insurance', 'Production insurance', 'flat'], ['food', 'Catering & Craft', 'Meals and snacks, per person', 'day', 'people'], ['van', 'Transportation', 'Van and gas', 'day'], ['drives', 'Other', 'Hard drives', 'flat', 2],
  ['color', 'Post-production', 'Color', 'flat'], ['mix', 'Post-production', 'Sound edit and mix', 'flat'], ['titles', 'Post-production', 'Titles and effects', 'flat'], ['music', 'Music', 'Music', 'flat'], ['poster', 'Marketing & Festivals', 'Poster, stills and trailer', 'flat'], ['entries', 'Marketing & Festivals', 'Festival entry fees', 'flat']];
/** Where each kind of breakdown tag goes. Sounds are left out: what a scene should sound like isn't something to rent. */
const TAGS = { cast: ['Cast', 'day'], extras: ['Cast', 'day'], stunts: ['Other', 'day'], props: ['Art & Props', 'flat'], set: ['Art & Props', 'flat'], sfx: ['Art & Props', 'flat'], wardrobe: ['Wardrobe', 'flat'], makeup: ['Hair & Makeup', 'flat'], vehicle: ['Transportation', 'day'] };
const howMany = (label) => Math.max(1, Math.min(LIMITS.count, Number(/(?:^|[\s(x×])(\d{1,3})(?=[\s)]|$)/i.exec(label)?.[1]) || 1));

/** Lines the film asks for that aren't on the budget and weren't left out on purpose, in groups to say yes or no to. */
export function offersOf({ scenes = [], shoot, now }) {
  const had = new Set([...now.lines.map((l) => l.from).filter(Boolean), ...now.skipped.map((x) => x.id)]); const real = scenes.filter((s) => !isOmitted(s)); const seen = new Set();
  const add = (from, more) => { if (had.has(from) || seen.has(from)) return []; seen.add(from); return [newLine({ from, ...more })]; };
  const tags = (kinds) => real.flatMap((s) => (s.items ?? []).filter((i) => kinds.includes(i.category)).flatMap((i) => add(keyOf(i.category, i.label), { cat: TAGS[i.category][0], name: titled(i.label), unit: TAGS[i.category][1], count: i.category === 'extras' ? howMany(i.label) : 1 })));
  const cast = tags(['cast']); const extras = tags(['extras', 'stunts']); const places = real.flatMap((s) => { const p = placeOf(s); return add(keyOf('place', p), { cat: 'Locations', name: titled(p), unit: 'day' }); });
  const stuff = tags(['props', 'set', 'wardrobe', 'makeup', 'vehicle', 'sfx']); const crew = CREW.flatMap(([id, cat, name, unit, count = 1]) => add(`crew|${id}`, { cat, name, unit, count })); const gear = GEAR.flatMap(([id, cat, name]) => add(`gear|${id}`, { cat, name, unit: 'day' }));
  // Everyone on set eats: the crew who work by the day, and as many of the cast as are there on an average day.
  const all = [...now.lines, ...cast, ...extras, ...crew]; const fed = Math.max(1, Math.round(all.filter((l) => l.unit === 'day' && /^(crew|cast|extras)\|/.test(l.from)).reduce((n, l) => n + (l.count * followed(l, shoot)) / shoot.days, 0)));
  const more = MORE.flatMap(([id, cat, name, unit, count = 1]) => add(`more|${id}`, { cat, name, unit, count: count === 'people' ? fed : count }));
  return [['cast', 'Cast', [...cast, ...extras]], ['places', 'Places', places], ['things', 'Props, wardrobe and other things', stuff], ['crew', 'A small crew', crew], ['gear', 'Equipment', gear], ['more', 'Permits, insurance, food and finishing', more]].filter(([, , l]) => l.length).map(([id, label, lines]) => ({ id, label, lines }));
}
/** What's new in the script since the budget was filled in. The crew and the rest are only offered at the start. */
export const FROM_SCRIPT = ['cast', 'places', 'things'];

// --- what you've got ---------------------------------------------------------------------------------------------------------------
const TYPES = { 'gear|camera': ['Camera'], 'gear|lenses': ['Lenses'], 'gear|lights': ['Lighting', 'Grip'], 'gear|mics': ['Sound'], 'more|van': ['Vehicle'] };
/** The roles on the studio's list that can do each job. */
export const JOBS = { writer: ['Writer'], producer: ['Producer'], director: ['Director'], dp: ['Cinematographer'], ad: ['1st AD'], gaffer: ['Gaffer', 'Grip/Electric'], sound: ['Sound Mixer', 'Boom Op'], art: ['Art Department'], wardrobe: ['Wardrobe'], hmu: ['HMU'], pa: ['PA'], driver: ['Driver'], editor: ['Editor/Colorist'] };
const KIND = { place: 'place', props: 'gear', set: 'gear', wardrobe: 'gear', makeup: 'gear', vehicle: 'gear', gear: 'gear', more: 'gear', crew: 'person' }; const words = (s) => (s.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []);
/** People are paid or not paid. It isn't said the same way as having a lamp. */
export const isWork = (l) => /^(crew|cast|extras|stunts)\||^more\|(color|mix|titles)$/.test(l.from) || (!l.from && ['Above the line', 'Cast', 'Crew labor', 'Post-production'].includes(l.cat));
/** What's on the studio's list that could cover a line: the same name, the same type of gear, or a word in common. Rented things cost money, so they never do. */
export function couldCover(l, list) {
  const [kind, id = ''] = l.from.split('|'); const of = KIND[kind]; const mine = words(l.name);
  return list.filter((x) => x.source !== 'rent' && (of ? x.kind === of : x.kind !== 'person')).filter((x) => (of === 'person' ? (JOBS[id] ?? []).some((r) => x.roles?.includes(r)) : TYPES[l.from] ? TYPES[l.from].includes(x.type) : x.name.toLowerCase() === l.name.toLowerCase() || words(x.name).some((w) => mine.includes(w))))
    .sort((x, y) => (TYPES[l.from] ? TYPES[l.from].indexOf(x.type) - TYPES[l.from].indexOf(y.type) : 0)).slice(0, 8);
}
/** The very same name on the studio's list is an answer already, and still easy to change. */
export const answered = (lines, list) => lines.map((l) => { const x = !isWork(l) && couldCover(l, list).find((y) => y.name.toLowerCase() === l.name.toLowerCase()); return x ? { ...l, b: 'have', have: x.name } : l; });

// --- changing it -------------------------------------------------------------------------------------------------------------------
export const setLine = (now, id, more) => ({ lines: now.lines.map((l) => (l.id === id ? { ...l, ...more } : l)) });
/** Taken off, and not offered again. */
export const dropLine = (now, id) => { const l = now.lines.find((x) => x.id === id); return { lines: now.lines.filter((x) => x.id !== id), ...(l?.from && !now.skipped.some((x) => x.id === l.from) ? { skipped: [...now.skipped, { id: l.from }] } : {}) }; };

// --- going out ---------------------------------------------------------------------------------------------------------------------
const money = (n) => (Math.round(n) / 100).toFixed(2); const SAYS = { '': 'Not answered, full price', full: 'Full price', have: 'Have it', price: 'Our price', without: 'Doing without' };
export const answerOf = (l) => (l.b === '' && l.rate === 0 ? 'No charge' : l.b === 'have' && isWork(l) ? 'No cash' : isOpen(l) ? SAYS[''] : SAYS[l.b]);
export const SHEET = ['Category', 'Line', 'How many', 'Unit', 'Days or weeks', 'Full price', 'A budget', 'For the B budget', 'Our price', 'B budget', 'Covered by', 'Note'];
export function sheetOf(now, shoot) {
  const t = addUp(now, shoot); const blank = (label, a, b) => [label, '', '', '', '', '', money(a), '', '', money(b), '', ''];
  return [SHEET, ...t.cats.flatMap((k) => k.lines.map(({ l, a, b }) => [k.cat, l.name, l.count, l.unit, l.unit === 'flat' ? '' : timesOf(l, shoot), l.rate === null ? '' : money(l.rate), l.rate === null ? '' : money(a), answerOf(l), l.b === 'price' && l.ours !== null ? money(l.ours) : '', l.rate === null && !['have', 'without'].includes(l.b) && !(l.b === 'price' && l.ours !== null) ? '' : money(b), l.b === 'have' ? l.have : '', l.note])),
    blank('Subtotal', t.a, t.b), blank(`Cushion, ${now.cushion}%`, t.over.a, t.over.b), blank('Total', t.A, t.B)];
}
/** The B budget as the plan spending is measured against. What costs nothing has nothing to measure. */
export function planOf(now, shoot) { const t = addUp(now, shoot); return [...t.cats.flatMap((k) => k.lines.filter((x) => x.b > 0).map(({ l, b }) => ({ id: l.id, category: k.cat, name: l.name || k.cat, cents: b }))), ...(t.over.b ? [{ id: 'cushion', category: 'Other', name: 'Cushion for surprises', cents: t.over.b }] : [])]; }
