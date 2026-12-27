// The script and its beats side by side (module 'beat_script'): which lines belong to which beat, which beat the cursor is in, and
// keeping the two in one order. The beats are the same draft the board and the list read, so a beat moved anywhere has moved here.
import { useEffect, useMemo } from 'react';
import { homeOf, layOut, moveBeats, orderOf } from '../../../web/src/lib/storyBoard.js';
import { beatAt, fromScript, inOrder, lengthsOf, runsOf } from '../../../web/src/lib/storyScript.js';
import { HIDDEN, tintOf, wordsOf } from './board';

const NONE = new Set();
/** Everything the page, the strip above it and the panel beside it need to know, worked out once from the two drafts. */
export function useTie(p, w) {
  const { now, all, ui } = p; const known = useMemo(() => new Set(now?.beats.map((b) => b.id)), [now?.beats]);
  const runs = useMemo(() => (now ? runsOf(w.els, known) : []), [w.els, known, Boolean(now)]);   // eslint-disable-line react-hooks/exhaustive-deps
  // A script of one episode shows that episode's beats. Before it has any, it's whichever part of the series they were looking at.
  const first = now?.beats.find((b) => !b.parked && runs.some((r) => r.beat === b.id)); const ep = now?.type !== 'Series' ? null : first ? first.ep ?? null : ui.ep ?? null;
  const story = useMemo(() => { if (!now) return null; const beats = orderOf(now, 'seen', ep); return { beats, order: beats.map((b) => b.id), lay: layOut(now, { ep }), num: new Map(beats.map((b, i) => [b.id, i + 1])) }; }, [now, ep]);
  const lens = useMemo(() => lengthsOf(w.els, known), [w.info, known]);   // eslint-disable-line react-hooks/exhaustive-deps
  // What each line shows: its beat's colour down the side, and on a beat's first line, which beat it is.
  const lines = useMemo(() => {
    const m = new Map(); if (!story) return m;
    for (const r of runs) { const b = now.beats.find((x) => x.id === r.beat); if (!b) continue; const home = homeOf(now, b); const rail = b.parked || !home ? '#6d6552' : tintOf(now.stories.find((s) => s.id === home)); const n = story.num.get(b.id);
      for (let i = r.from; i < r.to; i += 1) m.set(w.els[i].id, i === r.from ? { rail, beat: b.id, name: b.parked ? `Parked: ${wordsOf(b)}` : `${n ? `${n}  ` : ''}${wordsOf(b)}` } : { rail }); }
    return m;
  }, [runs, story]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!now) return null; const here = beatAt(w.els, w.focusId, known);
  return {
    ...story, now, ep, runs, known, lens, lines, here, canEdit: all.canEdit, act: p.act, change: p.d.change, look: p.d.look, moved: Boolean(ui.moved), agree: inOrder(runs, story.order), hide: HIDDEN, bad: [], badIds: NONE,
    run: (id) => runs.find((r) => r.beat === id), joins: w.els.filter((e) => e.join), sel: w.picked || here, parked: runs.map((r) => now.beats.find((b) => b.id === r.beat)).filter((b) => b?.parked),
  };
}
/** The board and the pages stay in one order, whichever of them moved. */
export function useOneOrder(tie, ed, w) {
  const ready = Boolean(tie) && ed.canEdit && tie.canEdit && !w.conflict && !w.looking;
  useEffect(() => { if (!ready || !tie.moved) return; if (!tie.agree && ed.tie.arrange(tie.order, tie.known)) ed.say('The pages moved with the beat.'); tie.look({ moved: false }); }, [ready, tie?.moved, tie?.agree]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && w.turned && !tie.agree) toPages(tie); }, [w.turned]);   // eslint-disable-line react-hooks/exhaustive-deps
}
export const toPages = (tie) => { tie.act(fromScript(tie.now, tie.runs, tie.ep), 'matching the script'); tie.look({ moved: false }); };
export const stepBeat = (tie, id, by) => { const { beats, now, ep } = tie; const i = beats.findIndex((b) => b.id === id); tie.act(moveBeats(now, [id], { before: by < 0 ? beats[i - 1]?.id : beats[i + 2]?.id ?? '', ep }), 'moving the beat'); };
