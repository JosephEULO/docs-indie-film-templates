// Small rules for the review panel (module 'review_lock'). What a review holds is in web/src/lib/review.js, shared with the server.
/** How a score moved since the one before it, in words, or null when there was none before. */
export function howFar(score, was) {
  if (was === undefined || was === null) return null; const d = score - was;
  return { up: d > 0, same: d === 0, words: d === 0 ? `The same as last time, ${was}` : `${Math.abs(d)} ${d > 0 ? 'up' : 'down'} from ${was} last time` };
}
/** A scene a note was about that isn't in the script now. */
export const gone = (number) => `Scene ${number}, no longer in the script`;
