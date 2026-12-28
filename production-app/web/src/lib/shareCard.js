// A picture somebody can post when their film gets into a festival (module 'festivals'): the film's still or poster, the laurels, and when
// it plays. It's worked out here as plain shapes, so the screen, a phone's own drawing and a browser's canvas all make the same one.
import { tones } from './filmPage.js';
import { laurelOf, showsOf, showWords } from './festivals.js';
import { laurelPaths } from './laurel.js';

export const CARDS = [{ id: 'square', name: 'Square', say: 'For a feed', w: 1080, h: 1080 }, { id: 'tall', name: 'Tall', say: 'For stories', w: 1080, h: 1920 }];
/** About how wide a line is in the title letters, in ems. A little generous, so nothing runs off the edge. */
const wide = (t) => [...t].reduce((n, ch) => n + (/[ilI1.,'’!:;| ]/.test(ch) ? 0.26 : /[mwMW@]/.test(ch) ? 0.74 : /[A-Z0-9]/.test(ch) ? 0.52 : 0.46), 0);
/** Breaks words into at most `most` lines and picks the biggest size that fits. */
export function fitWords(text, room, big, small, most) {
  const all = String(text).trim().split(/\s+/).filter(Boolean); const lay = (size) => { const out = []; for (const w of all) { const next = out.length ? `${out.at(-1)} ${w}` : w; if (out.length && wide(next) * size <= room) out[out.length - 1] = next; else out.push(w); } return out; };
  for (let size = big; size > small; size -= 2) { const l = lay(size); if (l.length <= most && l.every((t) => wide(t) * size <= room)) return { size, lines: l }; } const l = lay(small); const kept = l.slice(0, most); if (l.length > most) kept[most - 1] = `${kept[most - 1].replace(/[\s,.]+$/, '')}…`; return { size: small, lines: kept };
}
/**
 * Everything on the picture, back to front: { box }, { image }, { fade }, { path } or { text }. `pic` is { w, h } of the picture behind it, or null.
 * `me` puts somebody's own name and part on it.
 */
export function shareCard({ film, f, shape = 'square', pic = null, colors = [], me = null, today = '' }) {
  const { w, h } = CARDS.find((x) => x.id === shape) ?? CARDS[0]; const tall = h > w; const t = tones(colors, 'dark'); const edge = 72; const ops = [{ box: [0, 0, w, h], fill: t.bg }]; const photo = Math.round(h * (tall ? 0.53 : 0.5)); const text = (words, x, y, size, fill, more = {}) => ops.push({ text: words, x, y, size, fill, ...more });
  if (pic) ops.push({ image: coverOf(pic.w, pic.h, w, photo + 60) }, { fade: [0, photo - 340, w, 290], color: t.bg }, { box: [0, photo - 51, w, h - photo + 51], fill: t.bg }); else for (let i = 0; i < 5; i += 1) ops.push({ box: [(w / 5) * i, 0, w / 5 + 1, photo - 120], fill: colors[i % Math.max(1, colors.length)] ?? t.panel });
  // The laurels sit on the seam between the picture and the words, on the film's own dark color.
  const L = laurelOf(f); const lw = tall ? 620 : 520; const lh = tall ? 330 : 270; const lx = tall ? (w - lw) / 2 : w - lw - 40; const ly = photo - (tall ? 90 : 70); const [a, b] = laurelPaths(lw, lh, lx, ly); ops.push({ path: a, fill: t.accent }, { path: b, fill: t.accent }); const mid = lx + lw / 2; const inside = lw * 0.6;
  const top = fitWords(L.top.toUpperCase(), inside, tall ? 30 : 26, 18, 2); const name = fitWords(L.name.toUpperCase(), inside, tall ? 58 : 48, 22, 3); const block = top.lines.length * top.size * 1.1 + 10 + name.lines.length * name.size * 1.04 + (L.year ? (tall ? 40 : 34) : 0); let y = ly + lh * 0.45 - block / 2;
  for (const l of top.lines) { y += top.size; text(l, mid, y, top.size, t.fg, { anchor: 'middle' }); y += top.size * 0.1; } y += 10; for (const l of name.lines) { y += name.size * 0.92; text(l, mid, y, name.size, t.fg, { anchor: 'middle', bold: true }); y += name.size * 0.12; } if (L.year) text(L.year, mid, y + (tall ? 38 : 32), tall ? 32 : 28, t.soft, { anchor: 'middle' });
  // The film, then the day it plays, then whoever is posting it.
  const room = tall ? w - edge * 2 : w - lw - 40 - edge - 24; const from = tall ? ly + lh + 60 : photo + 24; const title = fitWords(film.title.toUpperCase(), room, tall ? 150 : 124, 44, tall ? 2 : 3); let line = from; for (const l of title.lines) { line += title.size * 0.86; text(l, edge, line, title.size, t.fg, { bold: true }); line += title.size * 0.08; }
  const next = showsOf(f).find((s) => s.on && s.on >= today); const rows = []; if (next) rows.push([showWords(next), t.accent], [[next.venue, f.city].filter(Boolean).join(', '), t.fg]); else if (f.city || f.country) rows.push([[f.city, f.country].filter(Boolean).join(', '), t.fg]); if (me) rows.push([[me.credit, me.role && (me.kind === 'actor' ? `as ${me.role}` : me.role)].filter(Boolean).join(me.kind === 'actor' ? ' ' : ', '), t.soft]);
  const size = tall ? 46 : 38; const last = rows.filter(([v]) => v); let foot = h - edge - (last.length - 1) * size * 1.36; if (!tall) foot = Math.max(foot, line + size * 1.5); for (const [v, fill] of last) { const fit = fitWords(v, w - edge * 2, size, 24, 1); text(fit.lines[0] ?? '', edge, foot, fit.size, fill); foot += size * 1.36; }
  return { w, h, ops, tones: t };
}
/** Where to draw a picture `pw` by `ph` so it fills a box of `bw` by `bh`: [x, y, w, h]. A tall one keeps its upper part, where faces are. */
export function coverOf(pw, ph, bw, bh) { const k = Math.max(bw / pw, bh / ph); const w = pw * k; const h = ph * k; return [(bw - w) / 2, -Math.min((h - bh) / 2, h * 0.16), w, h]; }
