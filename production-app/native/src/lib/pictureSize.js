// How big a reference picture is kept: the longest side, in pixels.
export const SIZES = { large: 1440, small: 520, dot: 72 };
export function fit(w, h, side) { const by = Math.min(1, side / Math.max(w, h, 1)); return { w: Math.max(1, Math.round(w * by)), h: Math.max(1, Math.round(h * by)) }; }
