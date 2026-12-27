// What the story board's screens share: what's being looked at, the colours of the stories, and where a dragged card would land.
import { useMemo } from 'react';
import { homeOf, layOut, LETTERS, orderOf, stacksOf, troubles } from '../../../web/src/lib/storyBoard.js';

// Dull enough to sit behind words, like the schedule's clips, and far enough apart to tell one story from the next.
export const TINTS = ['#4d7480', '#a8622f', '#6b6197', '#4c7a58', '#8a5563', '#7d6a33', '#3f6f8f', '#94503f', '#5b7f7a', '#7a5a8c', '#6f7a3c', '#8c6b4a'];
export const tintOf = (x) => TINTS[(x?.tint ?? 0) % TINTS.length];
export const letterOf = (stories, id) => { const i = stories.findIndex((s) => s.id === id); return i < 0 ? '' : LETTERS[i]; };
export const storyName = (stories, id) => { const s = stories.find((x) => x.id === id); return s ? s.name || `${letterOf(stories, id)} story` : 'No story yet'; };
export const personName = (p) => p.name || 'No name yet';
export const wordsOf = (b) => b.text.trim().replace(/\s+/g, ' ') || b.hint || 'Not written yet';
export const TURNS = 'turns'; export const HIDDEN = [TURNS];   // rows that start out of the way

/** Everything the board, the timeline and the side panel read, worked out once from the plan and from how the person is looking at it. */
export function useBoard(p) {
  const { now, all, ui } = p; const { order = 'seen', ep = null, shut = [], hide = HIDDEN, view = 'board', kept = false } = ui;
  const made = useMemo(() => {
    if (!now) return null; const beats = orderOf(now, order, ep); const bad = troubles(now);
    return { beats, stacks: stacksOf(beats, order === 'seen' ? now.groups : []), lay: layOut(now, { order, ep }), bad, badIds: new Set(bad.flatMap((x) => x.beats)), parked: now.beats.filter((b) => b.parked) };
  }, [now, order, ep]);
  return made && { ...made, now, canEdit: all.canEdit, order, ep, shut, hide, view, kept, look: p.d.look, act: p.act, change: p.d.change, undo: p.undo, undoSay: ui.undo };
}

/** The board's columns, a stacked sequence taking one, and its rows: a story each, then beats with no story, then what's parked. */
export function gridOf(b) {
  const cols = []; const bands = []; const at = new Map();
  for (const s of b.stacks) {
    const closed = s.seq && b.shut.includes(s.seq); const from = cols.length;
    if (closed) { s.beats.forEach((x) => at.set(x.id, from)); cols.push({ id: s.id, beats: s.beats, seq: s.seq }); } else s.beats.forEach((x) => { at.set(x.id, cols.length); cols.push({ id: x.id, beats: [x] }); });
    if (s.seq) bands.push({ id: s.id, seq: s.seq, from, n: cols.length - from, beats: s.beats, closed });
  }
  const { stories } = b.now; const loose = !stories.length || b.beats.some((x) => !homeOf(b.now, x));
  return { cols, bands, at, rows: [...stories.map((s) => s.id), ...(loose ? [''] : [])] };
}
/** The columns are evenly spaced, so a card lands in the gap its middle is nearest to. */
export const slotAt = (x, step, n) => Math.max(0, Math.min(n, Math.round(x / step)));
/** In a list, cards sit at `tops`; the card lands before the first one whose middle is below its own. */
export const lineAt = (y, tops, high) => { const i = tops.findIndex((t) => y < t + high / 2); return i < 0 ? tops.length : i; };
