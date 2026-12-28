import { LIMITS } from '../../../web/src/lib/visionBook.js';
// How big a reference picture is kept: the longest side, in pixels.
export const SIZES = { large: 1440, small: 520, dot: 72 };
export function fit(w, h, side) { const by = Math.min(1, side / Math.max(w, h, 1)); return { w: Math.max(1, Math.round(w * by)), h: Math.max(1, Math.round(h * by)) }; }
/** A very busy picture can still be too heavy at the usual quality, so it's saved again, a little softer, until it fits. */
export async function within(most, save) { let out = ''; for (const q of [0.78, 0.62, 0.46, 0.3]) { out = await save(q); if (out.length <= most) break; } return out; }
export const MOST = { large: LIMITS.large, small: LIMITS.small };
