// The story board and its timeline (module 'story_board'), worked out from the plan: what order the beats run in, where each one
// sits in time, how much is still to find, and what doesn't add up yet. Nothing here is stored; it's all read from the plan.
import { same } from './storyPlan.js';

/** The screen order is the order of the list. The order things happened is kept apart, and only when it's different. */
export const inPlay = (plan, ep = null) => plan.beats.filter((b) => !b.parked && (b.ep ?? null) === ep);
export function orderOf(plan, order = 'seen', ep = null) {
  const seen = inPlay(plan, ep); if (order === 'seen' || !plan.happens.length) return seen;
  const at = new Map(plan.happens.map((id, i) => [id, i])); const out = seen.filter((b) => at.has(b.id)).sort((a, b) => at.get(a.id) - at.get(b.id));
  // A beat that's new since the order was set goes in after the beat it follows on screen.
  seen.forEach((b, i) => { if (at.has(b.id)) return; const before = seen.slice(0, i).reverse().find((x) => out.includes(x)); out.splice(before ? out.indexOf(before) + 1 : 0, 0, b); });
  return out;
}

const SPAN = { Short: 10, 'Music video': 4, Feature: 100, Documentary: 90, Series: 30 };
/** How long it runs. `sure` is false when they haven't said, and the usual length for its type stands in. */
export function lengthOf(plan, ep = null) {
  const one = plan.minutes ?? SPAN[plan.type] ?? null; const many = plan.type === 'Series' && ep === null ? plan.episodes ?? 1 : 1;
  return { minutes: one && one * many, sure: Boolean(plan.minutes) && (plan.type !== 'Series' || ep !== null || Boolean(plan.episodes)), each: one, episodes: plan.type === 'Series' ? plan.episodes ?? null : null };
}
/** About how long one beat runs, for a story of this length. A working number: it only decides how many more beats there's room for. */
export const paceOf = (minutes) => (minutes <= 5 ? 0.5 : minutes <= 20 ? 1.5 : minutes <= 60 ? 2.5 : minutes <= 200 ? 3 : minutes / 60);

const tidy = (n) => Math.round(n * 100) / 100;
/**
 * Where every beat sits. A beat with a length keeps it. The others get a usual one, and what's left over is shared out after each
 * beat as open time, so the middle of the story stays in the middle while there are only a few beats. When the lengths come to more
 * than the story's own, nothing is squeezed: it runs over and says so.
 */
export function layOut(plan, { order = 'seen', ep = null } = {}) {
  const beats = orderOf(plan, order, ep); const length = lengthOf(plan, ep); const said = beats.reduce((n, b) => n + (b.mins ?? 0), 0); const loose = beats.filter((b) => !b.mins).length;
  const whole = length.minutes ?? Math.max(said + loose * 2, 2); const pace = length.minutes ? paceOf(whole) : 2;
  const room = whole - said; const usual = loose ? Math.max(Math.min(pace, room / loose), Math.min(pace, 0.5)) : pace;
  const used = said + loose * usual; const total = Math.max(whole, used); const open = beats.length ? Math.max(0, whole - used) / beats.length : 0;
  let t = 0; const at = beats.map((beat, i) => { const start = t; const end = start + (beat.mins ?? usual); t = end + open; return { beat, n: i + 1, start: tidy(start), end: tidy(end), until: tidy(i === beats.length - 1 ? total : t) }; });
  const more = length.minutes ? Math.round((whole - used) / pace) : 0; const gaps = at.filter((x) => x.until - x.end > 0.01).map((x) => ({ after: x.beat.id, n: x.n, start: x.end, end: x.until }));
  return { at, total: tidy(total), said: length.minutes ? whole : null, sure: length.sure, over: length.minutes ? Math.max(0, Math.round((used - whole) * 2) / 2) : 0, more: Math.max(0, more), gaps, pace };
}
/** The three acts, a quarter, a half and a quarter of it, with about how many beats each still has room for. */
export function actsOf(lay) {
  if (!lay.said) return [];
  return [['Act one', 0, 0.25], ['Act two', 0.25, 0.75], ['Act three', 0.75, 1]].map(([name, a, b]) => {
    const start = tidy(a * lay.total); const end = tidy(b * lay.total); const open = lay.at.length ? lay.gaps.reduce((n, g) => n + Math.max(0, Math.min(end, g.end) - Math.max(start, g.start)), 0) : end - start;
    return { name, start, end, beats: lay.at.filter((x) => x.start >= start && x.start < end).length, more: Math.round(open / lay.pace) };
  });
}
export function episodesOf(plan, lay) {
  const n = plan.type === 'Series' ? plan.episodes ?? 0 : 0; if (n < 1) return [];
  return Array.from({ length: n }, (_, i) => ({ n: i + 1, start: tidy((i * lay.total) / n), end: tidy(((i + 1) * lay.total) / n), beats: inPlay(plan, i + 1).length }));
}
/** "1:30", "12 min", "1 h 50" */
export const clock = (m) => { const s = Math.round(m * 60); const h = Math.floor(s / 3600); const mm = Math.floor((s % 3600) / 60); const ss = s % 60; return `${h ? `${h}:${String(mm).padStart(2, '0')}` : mm}:${String(ss).padStart(2, '0')}`; };
/** Marks along the top of the timeline, never closer together than there's room for. */
export function ticksOf(total, width, apart = 64) { const step = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((x) => (x / total) * width >= apart) ?? 1200; const out = []; for (let t = 0; t < total - step * 0.3; t += step) out.push(t); return out; }

export const LETTERS = 'ABCDEFGH';
/** The row a beat lives in: its first story that still exists, or none yet. The rest are stories it also serves. */
export const rowsOf = (plan, beat) => (beat.in ?? []).filter((id) => plan.stories.some((s) => s.id === id));
export const homeOf = (plan, beat) => rowsOf(plan, beat)[0] ?? '';
/** How many storylines a length has time for, in his words: a short only the A story, a feature A, B, C and possibly D. */
export function storiesFit(plan) {
  const { minutes, each } = lengthOf(plan, plan.type === 'Series' ? 1 : null); const m = each ?? minutes; if (!m) return null;
  return m <= 20 ? 1 : m <= 45 ? 2 : 4;
}

/** Beats in the order they run, with neighbours of one sequence stacked together. */
export function stacksOf(beats, groups) {
  const out = [];
  for (const b of beats) { const seq = groups.some((g) => g.id === b.seq) ? b.seq : ''; const last = out.at(-1); if (seq && last?.seq === seq) last.beats.push(b); else out.push({ id: seq ? `${seq}:${b.id}` : b.id, seq, beats: [b] }); }
  return out;
}

/** What doesn't add up yet, each in one plain line. A payoff can't come before its setup on screen; an effect can't happen before its cause. */
export function troubles(plan) {
  const out = []; const byId = new Map(plan.beats.map((b) => [b.id, b]));
  for (const l of plan.links) {
    const from = byId.get(l.from); const to = byId.get(l.to); if (!from || !to || (from.ep ?? null) !== (to.ep ?? null)) continue; const cause = l.kind === 'cause';
    if (from.parked && to.parked) continue;
    const list = orderOf(plan, 'seen', from.ep ?? null); const num = (b) => list.indexOf(b) + 1;
    if (from.parked || to.parked) { const [out1, left] = from.parked ? [cause ? 'cause' : 'setup', to] : [cause ? 'effect' : 'payoff', from]; out.push({ link: l.id, beats: [left.id], say: `Beat ${num(left)}'s ${out1} is parked, so it's out of the story.` }); continue; }
    const order = cause ? orderOf(plan, 'happened', from.ep ?? null) : list;
    if (order.indexOf(from) > order.indexOf(to)) out.push({ link: l.id, beats: [from.id, to.id], say: cause ? `Beat ${num(to)} happens before beat ${num(from)}, which causes it.` : `Beat ${num(to)} pays off something beat ${num(from)} hasn't set up yet.` });
  }
  return out;
}
/** Stretches where a story, or a character, goes missing for a third of the story or more. */
export function missing(lay, has) {
  const on = lay.at.filter((x) => has(x.beat)); if (on.length < 2) return [];
  return on.slice(1).map((x, i) => ({ start: on[i].end, end: x.start, from: on[i].n, to: x.n })).filter((g) => g.end - g.start >= lay.total / 3);
}

/** Several changes made as one. */
export const both = (plan, ...steps) => { let now = plan; let out = {}; for (const f of steps) { const c = f(now); now = { ...now, ...c }; out = { ...out, ...c }; } return out; };

/* Changes. Each takes the plan and gives back only the parts that are different, so a move is one step to undo. */
let made = 0;
export const newId = (k = 'x') => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
export const freshBeat = (more = {}) => ({ id: newId('b'), text: '', hint: '', moves: false, reveals: false, ...more });
const setBeat = (beats, id, more) => beats.map((b) => { if (b.id !== id) return b; const o = { ...b, ...more }; for (const k of Object.keys(more)) if (more[k] === undefined || more[k] === null || (Array.isArray(more[k]) && !more[k].length)) delete o[k]; return o; });
export const editBeat = (plan, id, more) => ({ beats: setBeat(plan.beats, id, more) });

/**
 * Moves beats (one, or a whole sequence) to just before `before`, or to the end when it's empty, and into the row `row` when one is
 * given. In the order things happened, only that order changes: the screen order, and so the script, stays as it is.
 */
export function moveBeats(plan, moving, { before = '', row, order = 'seen', ep = null } = {}) {
  const set = new Set(moving); let target = before; const list = orderOf(plan, order, ep); while (target && set.has(target)) target = list[list.findIndex((b) => b.id === target) + 1]?.id ?? '';
  const slot = (all) => { const rest = all.filter((id) => !set.has(id)); const mine = all.filter((id) => set.has(id)); if (target) { rest.splice(rest.indexOf(target), 0, ...mine); return rest; } const lastIn = rest.lastIndexOf([...rest].reverse().find((id) => list.some((b) => b.id === id))); rest.splice(lastIn + 1, 0, ...mine); return rest; };
  const out = {}; let beats = plan.beats;
  if (row !== undefined) for (const id of moving) { const b = beats.find((x) => x.id === id); const now = rowsOf(plan, b); if ((now[0] ?? '') === row) continue; beats = setBeat(beats, id, { in: row ? [row, ...now.slice(1).filter((x) => x !== row)] : [] }); }
  if (order === 'happened') { const was = list.map((b) => b.id); const next = slot(was); if (!same(was, next)) out.happens = same(next, orderOf(plan, 'seen', ep).map((b) => b.id)) && ep === null ? [] : [...plan.happens.filter((id) => !was.includes(id)), ...next]; }
  else {
    const by = new Map(beats.map((b) => [b.id, b])); beats = slot(beats.map((b) => b.id)).map((id) => by.get(id));
    // A beat pulled out of its sequence leaves it; dropped inside one, it joins it.
    if (moving.length === 1 && list.length > 1) {
      const now = beats.filter((b) => list.some((x) => x.id === b.id)); const i = now.findIndex((b) => b.id === moving[0]); const me = now[i]; const [a, z] = [now[i - 1]?.seq, now[i + 1]?.seq];
      if (a && a === z) { if (me.seq !== a) beats = setBeat(beats, me.id, { seq: a }); } else if (me.seq && me.seq !== a && me.seq !== z && now.some((b) => b.seq === me.seq && b !== me)) beats = setBeat(beats, me.id, { seq: null });
    }
  }
  if (!same(beats, plan.beats)) out.beats = beats; return out;
}
/** Puts a new beat after another one, in the same row, or at the end of a row. */
export function addBeat(plan, { after = '', row, ep = null, text = '' } = {}) {
  const near = plan.beats.find((b) => b.id === after); const home = row ?? (near ? homeOf(plan, near) : ''); const b = freshBeat({ text, ...(home ? { in: [home] } : {}), ...(ep ? { ep } : {}) }); const i = plan.beats.findIndex((x) => x.id === after);
  const next = orderOf(plan, 'seen', ep); const follow = next[next.indexOf(near) + 1]; if (near?.seq && follow?.seq === near.seq) b.seq = near.seq;
  return { id: b.id, change: { beats: i < 0 ? [...plan.beats, b] : [...plan.beats.slice(0, i + 1), b, ...plan.beats.slice(i + 1)] } };
}
/** Taken out of the story but not deleted. It comes back where it was. */
export const park = (plan, id, parked = true) => editBeat(plan, id, { parked: parked || null });
export const dropBeat = (plan, id) => ({ beats: plan.beats.filter((b) => b.id !== id), links: plan.links.filter((l) => l.from !== id && l.to !== id), happens: plan.happens.filter((x) => x !== id) });

/** Stacks a beat with the one before it, starting a sequence if there isn't one. */
export function stack(plan, id, ep = null) {
  const list = orderOf(plan, 'seen', ep); const i = list.findIndex((b) => b.id === id); const before = list[i - 1]; if (!before) return {};
  const known = plan.groups.some((g) => g.id === before.seq); const g = known ? before.seq : newId('g');
  return { ...(known ? {} : { groups: [...plan.groups, { id: g, name: '' }] }), beats: setBeat(known ? plan.beats : setBeat(plan.beats, before.id, { seq: g }), id, { seq: g }) };
}
/** Takes one beat out of its sequence. One in the middle goes just after it, so the rest stay together. */
export function unstack(plan, id, ep = null) {
  const b = plan.beats.find((x) => x.id === id); const run = orderOf(plan, 'seen', ep).filter((x) => x.seq === b.seq); const last = run.at(-1); let beats = setBeat(plan.beats, id, { seq: null });
  if (last.id !== id && run[0].id !== id) { const me = beats.find((x) => x.id === id); beats = beats.filter((x) => x.id !== id); beats.splice(beats.findIndex((x) => x.id === last.id) + 1, 0, me); }
  if (run.length <= 2) beats = beats.map((x) => { if (x.seq !== b.seq) return x; const { seq, ...o } = x; return o; });
  return { beats, ...(run.length <= 2 ? { groups: plan.groups.filter((g) => g.id !== b.seq) } : {}) };
}
export const unstackAll = (plan, seq) => ({ groups: plan.groups.filter((g) => g.id !== seq), beats: plan.beats.map((x) => { if (x.seq !== seq) return x; const { seq: _, ...o } = x; return o; }) });

const nextTint = (list) => Array.from({ length: 12 }, (_, i) => i).find((i) => !list.some((x) => x.tint === i)) ?? list.length % 12;
export function addStory(plan, name = '') {
  const s = { id: newId('s'), name, tint: nextTint(plan.stories) }; const first = !plan.stories.length;   // the first story takes the beats that are already there
  return { id: s.id, change: { stories: [...plan.stories, s], ...(first && plan.beats.length ? { beats: plan.beats.map((b) => (b.in?.length ? b : { ...b, in: [s.id] })) } : {}) } };
}
export const dropStory = (plan, id) => ({ stories: plan.stories.filter((s) => s.id !== id), beats: plan.beats.map((b) => { if (!b.in?.includes(id)) return b; const { in: was, ...o } = b; const left = was.filter((x) => x !== id); return left.length ? { ...o, in: left } : o; }) });
export function addPerson(plan, name = '') { const p = { id: newId('p'), name, tint: nextTint(plan.people), traits: [], about: '', flaw: '', strength: '', want: '', catch: '', start: '', turns: '', end: '' }; return { id: p.id, change: { people: [...plan.people, p] } }; }
export function dropPerson(plan, id) {
  const p = plan.people.find((x) => x.id === id); const gone = new Set(p.traits.map((t) => t.id)); const less = (o, k, f) => { if (!o[k]) return o; const { [k]: v, ...r } = o; const left = v.filter(f); return left.length ? { ...r, [k]: left } : r; };
  return { people: plan.people.filter((x) => x.id !== id), beats: plan.beats.map((b) => less(less(b, 'who', (x) => x !== id), 'shows', (x) => !gone.has(x))) };
}
/** Marks a trait as shown in a beat. That puts the character in the beat too. */
export function showTrait(plan, beat, person, trait, on) {
  const b = plan.beats.find((x) => x.id === beat); const flip = (l = [], x, yes) => (yes ? [...new Set([...l, x])] : l.filter((y) => y !== x));
  return editBeat(plan, beat, { shows: flip(b.shows, trait, on), ...(on ? { who: flip(b.who, person, true) } : {}) });
}
/** Links two beats, once. Linking them the other way round replaces it. */
export const link = (plan, from, to, kind) => (from === to ? {} : { links: [...plan.links.filter((l) => !(l.kind === kind && ((l.from === from && l.to === to) || (l.from === to && l.to === from)))), { id: newId('l'), from, to, kind }] });
/** How much of a character's page is written. */
export const pageDone = (p) => { const parts = ['about', 'flaw', 'strength', 'want', 'catch', 'start', 'turns', 'end']; return { done: parts.filter((k) => p[k].trim()).length + (p.traits.some((t) => t.text) ? 1 : 0), of: parts.length + 1 }; };
