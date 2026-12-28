// The script tied to its beats (module 'beat_script'). A line can say "this beat starts here" (`beat`), and everything after it belongs
// to that beat until the next one starts. So a line written in the middle of a beat is already in it, and moving a beat moves its
// lines. After a move, the first line on each side of a new join remembers the line it used to follow (`join`) until the writer has
// read it. A scene heading put in so a moved piece still says where it is, is marked `added`, and comes out again if the piece goes back.
import { displayText, LINES_PER_PAGE, makeElement, paginate } from './screenplay.js';
import { inPlay } from './storyBoard.js';

const bare = (e, ...keys) => { if (!keys.some((k) => k in e)) return e; const c = { ...e }; keys.forEach((k) => delete c[k]); return c; };
const starts = (e, known) => Boolean(e.beat) && (!known || known.has(e.beat));

/** The script in pieces, one for each beat that has lines, in script order. What comes before the first beat is a piece with no beat. */
export function runsOf(els, known) {
  const out = []; els.forEach((e, i) => { if (starts(e, known) || !out.length) out.push({ beat: starts(e, known) ? e.beat : '', from: i, to: i + 1 }); else out.at(-1).to = i + 1; });
  return out;
}
export function beatAt(els, id, known) { for (let i = els.findIndex((e) => e.id === id); i >= 0; i -= 1) if (starts(els[i], known)) return els[i].beat; return ''; }
/** About how long each beat runs on the page, in eighths. */
export function lengthsOf(els, known) {
  const rows = new Map(); for (const p of paginate(els)) for (const b of p) rows.set(b.el.id, (rows.get(b.el.id) ?? 0) + b.before + b.rows.length);
  return new Map(runsOf(els, known).filter((r) => r.beat).map((r) => { let n = 0; for (let i = r.from; i < r.to; i += 1) n += rows.get(els[i].id) ?? 0; return [r.beat, n ? Math.max(1, Math.round((n / LINES_PER_PAGE) * 8)) : 0]; }));
}
/** Are the beats that have pages in the order the board has them? */
export function inOrder(runs, order) { const at = runs.map((r) => order.indexOf(r.beat)).filter((i) => i >= 0); return at.every((n, i) => !i || n > at[i - 1]); }

/** The pieces named in `order` take each other's places. Anything else, like what comes before the first beat, stays where it is. */
const swapInto = (list, idOf, order) => { const mine = list.filter((x) => order.includes(idOf(x))).sort((a, b) => order.indexOf(idOf(a)) - order.indexOf(idOf(b))); let n = 0; return list.map((x) => (order.includes(idOf(x)) ? mine[n++] : x)); };

/** The heading each line sits under. */
const scenes = (els) => { const m = new Map(); let now = ''; for (const e of els) { if (e.type === 'scene') now = displayText(e); m.set(e.id, now); } return m; };
/** Takes out headings that were put in for a move. What they said about their piece goes to the line under them. */
function unadd(els) {
  if (!els.some((e) => e.added)) return els; const out = []; let hold = null;
  els.forEach((e, i) => {
    const next = els[i + 1]; if (e.added && next && !next.added && !(e.beat && next.beat)) { hold = { ...(e.beat ? { beat: e.beat } : {}), ...(e.join ? { join: e.join } : {}) }; return; }
    out.push(hold ? { ...e, ...hold } : e); hold = null;
  });
  return out;
}
/** Marks the joins a move made, clears the ones it put back, and gives a piece cut from the middle of a scene its heading again. */
function seams(was, plain, list) {
  const under = scenes(was); const before = new Map(plain.map((e, i) => [e.id, plain[i - 1]?.id ?? '^'])); const out = []; let scene = '';
  list.forEach((e, i) => {
    const prev = list[i - 1]?.id ?? '^'; const used = e.join || before.get(e.id) || prev; let x = e;
    if (prev === used) x = bare(e, 'join'); else if (e.join !== used) x = { ...e, join: used };
    const where = under.get(e.id) ?? '';
    if (x.join && x.type !== 'scene' && where && where !== scene) { out.push({ ...makeElement('scene', where), added: true, join: x.join, ...(x.beat ? { beat: x.beat } : {}) }); x = bare(x, 'join', 'beat'); scene = where; }
    if (x.type === 'scene') scene = displayText(x); out.push(x);
  });
  return out;
}
/** Moves the pages into the board's order. */
export function arrange(els, order, known) {
  const runs = runsOf(els, known); if (inOrder(runs, order)) return els;
  const plain = unadd(els); const pieces = runsOf(plain, known); return seams(els, plain, swapInto(pieces, (r) => r.beat, order).flatMap((r) => plain.slice(r.from, r.to)));
}
/** The board's beats in the script's order. Beats with no pages keep their places. */
export function fromScript(plan, runs, ep = null) {
  const here = inPlay(plan, ep).map((b) => b.id); const order = runs.map((r) => r.beat).filter((id) => here.includes(id)); return { beats: swapInto(plan.beats, (b) => b.id, order) };
}

/** Words belong to whoever is speaking, so a beat that starts on a line of dialogue starts at the name above it. */
export function topOf(els, id) { let i = els.findIndex((e) => e.id === id); while (i > 0 && ['dialogue', 'parenthetical'].includes(els[i].type) && ['character', 'dialogue', 'parenthetical'].includes(els[i - 1].type)) i -= 1; return els[i]?.id ?? ''; }
/** This beat starts at this line. Null when another beat already starts there. */
export function startAt(els, id, beat, known) {
  const at = topOf(els, id); const i = els.findIndex((e) => e.id === at); if (i < 0 || (starts(els[i], known) && els[i].beat !== beat)) return null;
  return els.map((e, k) => (k === i ? { ...e, beat } : e.beat === beat ? bare(e, 'beat') : e));
}
/** The words stay; they go back to the beat before. */
export const letGo = (els, beat) => els.map((e) => (e.beat === beat ? bare(e, 'beat') : e));
/** They've read it across the join. An added heading stays, as an ordinary one. */
export const smooth = (els, id) => els.map((e) => (e.join && (!id || e.id === id) ? bare(e, 'join', 'added') : e));
/** A place for a beat that has no pages yet: after the beat it follows on the board, or before the one that comes next. */
export function makeRoom(els, beat, order, known) {
  const fresh = { ...makeElement('scene'), beat };
  if (els.length === 1 && !els[0].text.trim()) return { els: [{ ...els[0], type: 'scene', beat }], id: els[0].id };
  const runs = runsOf(els, known); const at = order.indexOf(beat); const of = (id) => runs.find((r) => r.beat === id);
  const prev = order.slice(0, at).reverse().map(of).find(Boolean); const next = order.slice(at + 1).map(of).find(Boolean); const i = prev ? prev.to : next ? next.from : els.length;
  const list = [...els.slice(0, i), fresh, ...els.slice(i)]; const after = els[i];
  if (!after || after.type === 'scene') return { els: list, id: fresh.id };
  const where = scenes(els).get(after.id); if (!where) return { els: list, id: fresh.id };
  return { els: [...els.slice(0, i), fresh, { ...makeElement('scene', where), added: true, join: after.join ?? els[i - 1]?.id ?? '^', ...(after.beat ? { beat: after.beat } : {}) }, bare(after, 'beat', 'join'), ...els.slice(i + 1)], id: fresh.id };
}
/** When the line a beat started on is deleted or joined to another, the beat starts on the line that took its place. */
export function keepStarts(prev, next) {
  if (!prev.some((e) => e.beat || e.join)) return next; const had = new Set(next.map((e) => e.id)); const lost = prev.filter((e) => (e.beat || e.join) && !had.has(e.id)); if (!lost.length) return next;
  const out = next.slice();
  for (const e of lost) {
    let k = prev.indexOf(e) - 1; while (k >= 0 && !had.has(prev[k].id)) k -= 1; const i = k < 0 ? 0 : out.findIndex((x) => x.id === prev[k].id) + 1; const to = out[i];
    if (to && !to.beat && !(e.beat && out.some((x) => x.beat === e.beat))) out[i] = { ...to, ...(e.beat ? { beat: e.beat } : {}), ...(e.join && !to.join ? { join: e.join } : {}) };
  }
  return out;
}
