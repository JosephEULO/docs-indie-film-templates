// A look as a LUT (module 'color'): the vision book's colors turned into a .cube file that DaVinci Resolve opens. The numbers a look is made
// of are worked out from its own palette and words, or suggested by the guide, and the file is made from them every time.
import { hexOf } from './visionBook.js';

export const GRID = 33;
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n)); const mix = (a, b, t) => a + (b - a) * t; const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const rgb = (hex) => { const h = hexOf(hex) || '#808080'; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
export const hex = (c) => `#${c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('')}`;
const satOf = (c) => { const m = Math.max(...c); return m ? (m - Math.min(...c)) / m : 0; };
/** A look's numbers, each kept where a picture still holds together: contrast, color, warmth, lifted blacks, and the tint of the dark and light parts. */
export const LEVELS = { contrast: [0.6, 1.6], color: [0, 1.6], warmth: [-1, 1], lift: [0, 0.12] };
const fix = (n) => Math.round(n * 1000) / 1000; const inside = (v, [a, b], or) => { const n = Number(v); return Number.isFinite(n) ? fix(clamp(n, a, b)) : or; };
export const cleanLook = (l) => ({ contrast: inside(l?.contrast, LEVELS.contrast, 1), color: inside(l?.color, LEVELS.color, 1), warmth: inside(l?.warmth, LEVELS.warmth, 0), lift: inside(l?.lift, LEVELS.lift, 0), dark: hexOf(l?.dark), light: hexOf(l?.light) });
export const PLAIN = cleanLook({});

/** What the look's own words ask for. "Soft, faded" and "hard, high contrast" pull in opposite directions. */
function heard(words) {
  const t = String(words ?? '').toLowerCase(); const has = (re) => (re.test(t) ? 1 : 0);
  return { contrast: 0.18 * has(/high contrast|\bhard\b|harsh|noir|\bdark\b|low.?key|shadow/) - 0.18 * has(/\bsoft\b|gentle|faded|haz[ey]|fog|flat|low contrast|high.?key|dream/), color: 0.2 * has(/vivid|vibrant|bright color|saturated|neon|candy/) - 0.3 * has(/desaturat|muted|washed|drained|bleak|\bgr[ae]y\b|pale/), warmth: 0.25 * has(/\bwarm|golden|candle|sunset|amber|firelight/) - 0.25 * has(/\bcold|\bcool\b|\bblue\b|icy|moonlight|clinical|fluorescent/), lift: 0.04 * has(/faded|milky|vintage|\bold\b|memory|dream|film grain|haz[ey]/), gray: has(/black.and.white|monochrome/) };
}
/** Three ways to take a look into color, from close to what was shot to all the way. The palette sets the tints and the words set the rest. */
export function waysFor(look) {
  const cs = (look.colors ?? []).map(rgb).sort((a, b) => luma(a) - luma(b)); const h = heard([look.name, look.feel, look.light].join(' ')); const avg = cs.length ? cs.reduce((n, c) => n + satOf(c), 0) / cs.length : 0.45; const warm = cs.length ? cs.reduce((n, c) => n + (c[0] - c[2]) * satOf(c), 0) / cs.length : 0; const half = Math.ceil(cs.length / 2); const most = (l) => l.reduce((a, b) => (satOf(b) * (0.4 + Math.max(...b)) > satOf(a) * (0.4 + Math.max(...a)) ? b : a)); const dark = cs.length ? hex(most(cs.slice(0, half))) : ''; const light = cs.length > 1 ? hex(most(cs.slice(half))) : '';
  const full = { contrast: 1.08 + h.contrast, color: h.gray ? 0 : 0.78 + avg * 0.5 + h.color, warmth: clamp(warm * 0.6 + h.warmth, -0.6, 0.6), lift: h.lift, dark, light };
  const part = (k) => cleanLook({ contrast: mix(1, full.contrast, k), color: h.gray ? 0 : mix(1, full.color, k), warmth: full.warmth * k, lift: full.lift * k, dark: full.dark, light: full.light });
  return [{ id: 'light', name: 'A light touch', say: 'Close to how it was shot, leaning toward the look.', amount: 0.45, look: part(0.5) }, { id: 'full', name: 'The look', say: 'The palette in the shadows and the highlights.', amount: 0.75, look: part(1) }, { id: 'strong', name: 'All the way', say: 'Strong color and deeper contrast.', amount: 1, look: cleanLook({ ...full, contrast: full.contrast + 0.16, color: h.gray ? 0 : full.color * 1.08, warmth: full.warmth * 1.25 }) }];
}
/** One color through a look. `amount` is how much of it, from 0 to 1. */
export function grade([r0, g0, b0], look, amount = 1) {
  let c = [r0, g0, b0]; const y0 = luma(c); const w = look.warmth * 0.09 * Math.min(1, (1 - y0) * 8); c = [c[0] * (1 + w), c[1] * (1 + w * 0.15), c[2] * (1 - w)];
  // The tint of the darks fades out toward the middle and the tint of the lights fades in, and neither changes how bright a thing is.
  const tint = (hexed, k) => { if (!hexed || k <= 0) return; const t = rgb(hexed); const y = luma(t); const far = Math.max(...t.map((v) => Math.abs(v - y))); if (far < 0.004) return; const s = (0.11 * k * Math.min(1, satOf(t) * 1.6)) / far; const room = Math.min(1, y0 * 8) * Math.min(1, (1 - y0) * 8); c = c.map((v, i) => v + (t[i] - y) * s * room); }; tint(look.dark, (1 - y0) ** 1.5); tint(look.light, 0.8 * y0 ** 1.5);
  const y = luma(c); c = c.map((v) => mix(y, v, look.color)); const k = look.contrast; c = c.map((v) => { const x = clamp(v); const p = 0.42; return x < p ? p * (x / p) ** k : 1 - (1 - p) * ((1 - x) / (1 - p)) ** k; }); c = c.map((v) => look.lift + v * (1 - look.lift)); return c.map((v, i) => clamp(mix([r0, g0, b0][i], v, amount)));
}
/** The file itself. Red changes fastest, the way the .cube format has it. */
export function cube(name, look, amount = 1) {
  const n = GRID - 1; const out = [`TITLE "${String(name).replace(/["\u0000-\u001f]/g, '').slice(0, 80)}"`, '# For Rec.709 pictures. Turn your camera\'s log footage into Rec.709 first, then put this after it.', `LUT_3D_SIZE ${GRID}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0'];
  for (let b = 0; b <= n; b += 1) for (let g = 0; g <= n; g += 1) for (let r = 0; r <= n; r += 1) out.push(grade([r / n, g / n, b / n], look, amount).map((v) => v.toFixed(6)).join(' ')); return `${out.join('\n')}\n`;
}
/** Things every film has in it, to see a look on: skin from deep to pale, the sky, leaves, a street lamp and gray. */
export const PATCHES = [['Deep skin', '#5a3825'], ['Brown skin', '#8d5a3c'], ['Tan skin', '#c68e6a'], ['Pale skin', '#e8bfa5'], ['Sky', '#7da7d0'], ['Leaves', '#5c7a3e'], ['Street lamp', '#f0b55a'], ['Night', '#141821'], ['Gray', '#808080'], ['White wall', '#e6e4de']];

/* The guide's own suggestions. */
export const ASK = { type: 'object', additionalProperties: false, required: ['ways'], properties: { ways: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'why', 'contrast', 'color', 'warmth', 'lift', 'dark', 'light'], properties: { name: { type: 'string' }, why: { type: 'string' }, contrast: { type: 'number' }, color: { type: 'number' }, warmth: { type: 'number' }, lift: { type: 'number' }, dark: { type: 'string' }, light: { type: 'string' } } } } } };
const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Up to three ways with a name and a reason, or null when the answer can't be used. */
export function cleanWays(r) { if (!Array.isArray(r?.ways)) return null; const out = r.ways.slice(0, 3).filter((w) => w && line(w.name, 40)).map((w, i) => ({ id: `guide-${i + 1}`, name: line(w.name, 40), say: line(w.why, 240), amount: 0.8, look: cleanLook(w) })); return out.length ? out : null; }
