// Where a suggestion goes when someone keeps it. Kept words are added beside what's there and never written over it.
import { LIMITS } from '../../../web/src/lib/storyPlan.js';
import { newBeat } from './plan.js';

const under = (was, t, max) => { const all = was?.trim() ? `${was.trimEnd()}\n\n${t}` : t; return all.length > max ? null : all; };
const HEAD = { genre: 'Genre', angle: 'The version I\'m telling', logline: 'Logline', premise: 'Premise', beat: 'Beat' };
/** On an idea there's one page, so what was kept says what it is. */
export const onNapkin = ({ goes, text }) => (HEAD[goes] ? `${HEAD[goes]}: ${text}` : text);
/** On the plan it goes to its own part. Answers with what changes, or null when that part is full. */
export function onPlan(plan, { goes, text }) {
  if (goes === 'genre') { const has = plan.genres.some((g) => g.toLowerCase() === text.toLowerCase()); return has ? {} : plan.genres.length >= LIMITS.genres ? null : { genres: [...plan.genres, text] }; }
  // A logline they already have moves in with the other ones they've tried.
  if (goes === 'logline') { const had = plan.logline.trim(); if (!had || had === text) return { logline: text }; return plan.tries.length >= LIMITS.tries ? null : { logline: text, tries: plan.tries.includes(had) ? plan.tries : [...plan.tries, had] }; }
  if (goes === 'beat') return plan.beats.length >= LIMITS.beats ? null : { beats: [...plan.beats, newBeat('', text)] };
  const part = goes === 'premise' ? 'premise' : 'angle'; const all = under(plan[part], text, LIMITS[part]); return all === null ? null : { [part]: all };
}
export const wentTo = (goes, place) => (place === 'plan' ? { genre: 'Added to your genre', logline: 'It\'s your logline now', premise: 'Added to your premise', beat: 'Added to your beats' }[goes] ?? 'Added to the version you\'re telling' : 'On your page');
