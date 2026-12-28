// The edit after the footage is in (modules 'cuts', 'effects', 'color' and 'sound'), shared by the server, the app and the preview. The work
// itself happens in DaVinci Resolve. What's kept here is where it stands: which cut is the current one, what people said about it, what's
// left in effects, color and sound, and the two locks. One sheet for a film, and two people can work on it at once.
import { linkOf } from './casting.js';
import { cleanLook } from './lut.js';
import { mergeFields, same } from './storyPlan.js';

export const LIMITS = { cuts: 60, notes: 1500, marks: 2, shots: 400, titles: 60, jobs: 40, lines: 400, music: 200, looks: 60, name: 120, line: 200, note: 1000, link: 500 };
export const EMPTY = { latest: '', cuts: [], notes: [], marks: [], shots: [], titles: [], jobs: [], lines: [], music: [], looks: [] };
export const FIELDS = Object.keys(EMPTY); const LISTS = FIELDS.filter((k) => Array.isArray(EMPTY[k]));
export const NAMES = { latest: 'which cut is the current one', cuts: 'the cuts', notes: 'notes on a cut', marks: 'the locks', shots: 'effects shots', titles: 'titles', jobs: 'what\'s left to do', lines: 'lines to record again', music: 'music', looks: 'color' };
/** The order Joey gave: the first cut, one or two rough cuts, the fine cut, picture lock, effects and titles, color, sound, the final lock. */
export const KINDS = [['assembly', 'Assembly cut'], ['rough', 'Rough cut'], ['fine', 'Fine cut'], ['other', 'Another cut']];
export const DOING = [['', 'Not started'], ['going', 'Working on it'], ['done', 'Done']];
export const SHOT = [['', 'To do'], ['going', 'Working on it'], ['done', 'Done'], ['out', 'Not needed']];
/** Which part of the film's paperwork a piece of music has. Chain of Title's own word wins when the song is on it. */
export const RIGHTS = [['', 'Not asked'], ['asked', 'Asked for'], ['yes', 'We have it']];

let made = 0; export const newId = (k = 'x') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const line = (v, max = LIMITS.line) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max); const words = (v, max = LIMITS.note) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : ''); const one = (v, list, or = '') => (list.some(([k]) => k === v) ? v : or); const secs = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Math.min(86400, Math.round(Number(v))));
const CLEAN = {
  cuts: (c) => ({ kind: one(c.kind, KINDS, 'other'), name: line(c.name, LIMITS.name), on: day(c.on), secs: secs(c.secs), link: line(c.link, LIMITS.link), note: words(c.note) }),
  notes: (n) => ({ cut: line(n.cut, 80), at: secs(n.at), text: words(n.text), by: line(n.by, LIMITS.name), done: Boolean(n.done) }),
  marks: (m) => ({ on: day(m.on), by: line(m.by, LIMITS.name), cut: line(m.cut, 80) }),
  shots: (s) => ({ scene: line(s.scene, 20), what: line(s.what), who: line(s.who, LIMITS.name), state: one(s.state, SHOT), note: words(s.note) }),
  titles: (t) => ({ what: line(t.what, LIMITS.name), words: words(t.words), state: one(t.state, SHOT) }),
  jobs: (j) => ({ name: line(j.name, LIMITS.name), who: line(j.who, LIMITS.name), state: one(j.state, SHOT), note: words(j.note) }),
  lines: (l) => ({ scene: line(l.scene, 20), who: line(l.who, LIMITS.name), words: words(l.words, 500), why: line(l.why), done: Boolean(l.done) }),
  music: (m) => ({ title: line(m.title, LIMITS.name), from: line(m.from, LIMITS.name), scene: line(m.scene, 60), rights: one(m.rights, RIGHTS), cot: line(m.cot, 80), note: words(m.note) }),
  looks: (l) => ({ way: line(l.way, 20), name: line(l.name, LIMITS.name), amount: Math.min(1, Math.max(0.1, Math.round((Number(l.amount) || 0.75) * 100) / 100)), look: cleanLook(l.look) }),
};
/** The parts that were sent, as they're saved. Throws the sentence to show when something can't be. */
export function cleanPost(b) {
  const out = {}; if ('latest' in b) out.latest = line(b.latest, 80);
  for (const k of LISTS) {
    if (!(k in b)) continue; if (!Array.isArray(b[k])) throw new Error('That isn\'t a list this can keep.'); if (b[k].length > LIMITS[k]) throw new Error(`There's room for ${LIMITS[k]} here.`);
    const ids = new Set(); out[k] = b[k].filter((x) => x && typeof x === 'object').map((x) => { let id = String(x.id ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, 80) || newId(k[0]); while (ids.has(id)) id = `${id}x`; ids.add(id); return { id, ...CLEAN[k](x) }; });
  }
  if (out.marks) out.marks = out.marks.filter((m) => ['picture', 'final'].includes(m.id) && m.on); return out;
}
export const changesIn = (from, to) => Object.fromEntries(FIELDS.filter((k) => !same(from[k], to[k])).map((k) => [k, to[k]]));
export const mergePost = (from, mine, theirs) => mergeFields({ fields: FIELDS, byId: LISTS }, from, mine, theirs);
export const blank = (list, more = {}) => ({ id: newId(list[0]), ...CLEAN[list]({}), ...more });
export const setIn = (now, list, id, more) => { const had = now[list].some((x) => x.id === id); return { [list]: had ? now[list].map((x) => (x.id === id ? { ...x, ...more } : x)) : [...now[list], { id, ...CLEAN[list]({}), ...more }] }; };
export const dropIn = (now, list, id) => ({ [list]: now[list].filter((x) => x.id !== id) });

// --- cuts and locks ---------------------------------------------------------------------------------------------------------------------
const label = (k) => KINDS.find(([id]) => id === k)?.[1] ?? 'Cut';
/** "Rough cut 2". A cut somebody named keeps that name. */
export const cutName = (now, c) => { if (c.name) return c.name; const same = now.cuts.filter((x) => x.kind === c.kind && !x.name); return same.length > 1 ? `${label(c.kind)} ${same.findIndex((x) => x.id === c.id) + 1}` : label(c.kind); };
export const currentCut = (now) => now.cuts.find((c) => c.id === now.latest) ?? now.cuts.at(-1) ?? null;
export const notesOn = (now, id) => now.notes.filter((n) => n.cut === id).sort((a, b) => (a.at ?? -1) - (b.at ?? -1)); export const openNotes = (now) => { const c = currentCut(now); return c ? notesOn(now, c.id).filter((n) => !n.done) : []; };
/** What usually comes after the newest cut. */
export function nextKind(now) { const k = now.cuts.map((c) => c.kind); return k.includes('fine') ? 'fine' : k.includes('rough') ? 'fine' : k.includes('assembly') ? 'rough' : 'assembly'; }
export const lockOf = (now, id) => now.marks.find((m) => m.id === id) ?? null;
/** "1:04:09" or "4:09". And back, from what somebody types: "4:09", "64:09" or "249". */
export const clockOf = (s) => { if (s === null || s === undefined) return ''; const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const t = String(Math.floor(s % 60)).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${t}` : `${m}:${t}`; };
export function secsFrom(v) { const p = String(v ?? '').trim().split(':'); if (!p[0] || p.length > 3 || p.some((x) => !/^\d{1,5}$/.test(x)) || p.slice(1).some((x) => Number(x) > 59)) return null; return p.reduce((n, x) => n * 60 + Number(x), 0); }

// --- effects, titles, color, sound --------------------------------------------------------------------------------------------------------
export const TITLES = [['opening', 'Opening title'], ['cards', 'Words on screen'], ['credits', 'End credits']];
export const SOUND_JOBS = [['dialogue', 'Clean up the dialogue', 'Noise, hum, clicks, and every voice at one level.'], ['adr', 'Record lines again', 'For the ones that can\'t be saved.'], ['effects', 'Sound effects', 'Doors, cars, phones, and the sound of each place.'], ['foley', 'Foley', 'Footsteps, cloth and hands, performed to the picture.'], ['music', 'Music', 'The score and the songs, placed and faded.'], ['mix', 'Final mix', 'Everything together, and a second one without the voices.']];
export const COLOR_JOBS = [['match', 'Match the shots', 'Every shot in a scene looks like the same moment.'], ['looks', 'Put the looks on', 'The looks you picked, scene by scene.'], ['last', 'Watch it through', 'On a good screen, in a dark room, from start to end.']];
const askFor = (now, prefix, list) => list.map(([id, name, say]) => { const j = now.jobs.find((x) => x.id === `${prefix}-${id}`); return { id: `${prefix}-${id}`, name, say, who: '', state: '', note: '', ...(j && { who: j.who, state: j.state, note: j.note }) }; });
export const jobsIn = (now, prefix) => [...askFor(now, prefix, prefix === 'sound' ? SOUND_JOBS : COLOR_JOBS), ...now.jobs.filter((j) => j.id.startsWith(`${prefix}+`)).map((j) => ({ ...j, own: true, say: '' }))];
export const titlesOf = (now) => [...TITLES.map(([id, name]) => ({ id, name, what: name, words: '', state: '', ...now.titles.find((t) => t.id === id) })), ...now.titles.filter((t) => !TITLES.some(([id]) => id === t.id)).map((t) => ({ ...t, own: true }))];
/** Effects the script breakdown already says a scene needs, that nobody has put on the list. */
export const effectsWaiting = (now, all) => (all.effects ?? []).filter((e) => !now.shots.some((s) => s.scene === e.scene && s.what.toLowerCase() === e.what.toLowerCase()));
/** A song with where its rights stand: from Chain of Title when it's there, and from the sheet when it isn't. */
export const songsOf = (now, all) => now.music.map((m) => { const i = (all.songs ?? []).find((s) => s.id === m.cot) ?? (m.title ? (all.songs ?? []).find((s) => s.title.toLowerCase().includes(m.title.toLowerCase())) : null); return { ...m, item: i ?? null, clear: i ? ['signed', 'not_needed'].includes(i.status) : m.rights === 'yes' }; });
const share = (list) => { const l = list.filter((x) => x.state !== 'out'); return { n: l.filter((x) => x.state === 'done').length, of: l.length, going: l.some((x) => x.state) }; };

/** The film's way through post, a step at a time, with where each one stands. `all.first` is the footage's count when that part is on. */
export function stepsOf(now, all) {
  const cut = (k) => now.cuts.filter((c) => c.kind === k); const picture = lockOf(now, 'picture'); const final = lockOf(now, 'final'); const done = (x) => (x.of > 0 && x.n === x.of ? 'done' : x.going ? 'going' : ''); const made = (k, later) => (cut(k).length ? (cut(later).length || picture ? 'done' : 'going') : picture ? 'skip' : '');
  const fx = share([...now.shots, ...titlesOf(now)]); const color = share(jobsIn(now, 'color')); const sound = share(jobsIn(now, 'sound')); const says = (x, none) => (x.of ? `${x.n} of ${x.of} done` : none);
  const on = all.on ?? {}; const rows = [
    ['assembly', 'Assembly cut', cut('assembly').length ? (cut('rough').length || cut('fine').length || picture ? 'done' : 'going') : picture || cut('rough').length ? 'skip' : '', cut('assembly').length ? '' : 'Every solid take, in the order of the script'], ['rough', 'Rough cut', made('rough', 'fine'), cut('rough').length > 1 ? `${cut('rough').length} so far` : ''], ['fine', 'Fine cut', cut('fine').length ? (picture ? 'done' : 'going') : picture ? 'skip' : '', ''], ['picture', 'Picture lock', picture ? 'done' : '', picture ? '' : 'Nothing moves after this'],
    on.effects && ['effects', 'Effects and titles', done(fx), says(fx, '')], on.color && ['color', 'Color', done(color), says(color, '')], on.sound && ['sound', 'Sound', done(sound), says(sound, '')], ['final', 'Final lock', final ? 'done' : '', final ? '' : 'Then the film is ready to deliver']].filter(Boolean);
  return rows.map(([id, name, state, say]) => ({ id, name, state, say, on: id === 'picture' ? picture?.on ?? '' : id === 'final' ? final?.on ?? '' : now.cuts.filter((c) => c.kind === id).at(-1)?.on ?? '', due: all.dates?.[{ picture: 'lock', fine: 'edit' }[id] ?? id] ?? '' }));
}
/** What's still open before a lock. Said plainly, and it never stops anyone. */
export function openBefore(now, all, id) {
  const out = []; const c = currentCut(now); const notes = openNotes(now).length; const many = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`; if (!c) out.push('There\'s no cut on the list yet.'); if (notes) out.push(`${many(notes, 'note')} on ${cutName(now, c)} ${notes === 1 ? 'is' : 'are'} still open.`);
  if (id === 'final') { const on = all.on ?? {}; if (!lockOf(now, 'picture')) out.push('The picture isn\'t locked yet.'); const left = (list) => list.filter((x) => x.state !== 'done' && x.state !== 'out').map((x) => (x.name ?? x.what).toLowerCase()); const fx = on.effects ? now.shots.filter((s) => s.state !== 'done' && s.state !== 'out').length : 0; if (fx) out.push(`${many(fx, 'effects shot')} ${fx === 1 ? 'isn\'t' : 'aren\'t'} done.`); const t = on.effects ? left(titlesOf(now)) : []; const k = on.color ? left(jobsIn(now, 'color')) : []; const s = on.sound ? left(jobsIn(now, 'sound')) : []; const say = (what, l) => { if (l.length) out.push(`${what}: ${l.join(', ')}.`); }; say('Titles', t); say('Color', k); say('Sound', s); const bad = on.sound ? songsOf(now, all).filter((m) => !m.clear) : []; if (bad.length) out.push(`No permission yet for ${bad.map((m) => m.title || 'a song with no name').join(', ')}.`); }
  return out;
}
/** Which look each scene has, from the vision book, with the way it's taken into color. */
export function looksFor(now, all) { return (all.looks ?? []).map((l) => ({ ...l, pick: now.looks.find((p) => p.id === l.id) ?? null })); }
