// The app's papers as PDFs. It takes the same blocks the screen draws (components/Paper.jsx) and the printer gets (paperHtml.js), so a
// call sheet in the binder says exactly what the call sheet in the app says. Letter size, page numbers at the foot, and a table that runs
// over a page starts the next one with its headings.
import { linesOf, makePdf, widthOf } from '../../../web/src/lib/pdf.js';

const INK = '#1c1914'; const SOFT = '#6b6353'; const RULE = '#cfc8b8'; const HAIR = '#e4dece'; const BAND = '#f7e2a0'; const M = 42; const FOOT = 40;
const LH = 12.5; const S = 9.5;   // the size of ordinary words, and the room a line of them takes

export function paperPdf(title, blocks) {
  const pdf = makePdf({ title }); const L = M; const R = pdf.W - M; const wide = R - L; const end = pdf.H - M - 14; let y = 0;
  const next = () => { pdf.page(); y = M; };
  const room = (h) => { if (y + h > end && y > M) { next(); return true; } return false; };
  /** Words that may run over several lines, and over the end of the page. */
  const words = (text, { x = L, w = wide, face = 'regular', size = S, color = INK, lh = size * 1.32 } = {}) => { for (const t of linesOf(text, w, face, size)) { room(lh); pdf.text(t, x, y + size, { face, size, color }); y += lh; } };
  const heading = (t) => { room(60); pdf.text(t, L, y + 11, { face: 'bold', size: 11.5, color: INK }); y += 16; pdf.line(L, y, R, y, RULE, 0.8); y += 6; };

  /** Columns with a fixed width get it, in the screen's own pixels, and the rest share what's left. */
  const table = ({ head, widths, rows, none, bold, foot }) => {
    const px = 0.86; const set = widths.reduce((n, w) => n + w * px, 0); const open = widths.filter((w) => !w).length; const cols = widths.map((w) => (w ? w * px : Math.max(40, (wide - set) / (open || 1)))); const xs = cols.map((_, i) => L + cols.slice(0, i).reduce((a, b) => a + b, 0));
    const top = () => { if (!head.some(Boolean)) return; head.forEach((h, i) => pdf.text(h, xs[i], y + 9, { face: 'bold', size: 8.5, color: SOFT })); y += 14; pdf.line(L, y, R, y, RULE); };
    if (!rows.length) { words(none ?? 'Nothing yet.', { color: SOFT }); return; }
    room(40); top();
    for (const r of rows) {
      const cells = r.cells.map((v, i) => linesOf(v, cols[i] - 8, i === bold ? 'bold' : 'regular', S)); let from = 0; const most = Math.max(...cells.map((x) => x.length));
      if (Math.min(most, 6) * LH + 7 > end - y) { next(); top(); }
      while (from < most) {   // a cell longer than the page goes on overleaf
        const fit = Math.max(1, Math.min(most - from, Math.floor((end - y - 7) / LH))); const h = fit * LH + 7;
        if (r.tone === 'me' || r.tone === 'meal' || r.tone === 'group') pdf.box(L - 4, y, wide + 8, h, { me: BAND, meal: '#f3eee0', group: '#efe9da' }[r.tone]);
        cells.forEach((lines, i) => lines.slice(from, from + fit).forEach((t, k) => pdf.text(t, xs[i], y + 4 + k * LH + S, { face: i === bold || r.tone === 'group' ? 'bold' : 'regular', size: S, color: r.tone === 'wait' ? '#8a8270' : INK })));
        y += h; pdf.line(L, y, R, y, HAIR); from += fit; if (from < most) { next(); top(); }
      }
    }
    if (foot) { y += 5; words(foot, { size: 8.5, color: SOFT }); }
  };
  /** Up to three things side by side. A row that won't fit goes to the next page whole. */
  const across = (items) => {
    const n = Math.min(3, items.length); const w = (wide - 16 * (n - 1)) / n;
    for (let i = 0; i < items.length; i += n) {
      const row = items.slice(i, i + n).map((x) => ({ ...x, lines: linesOf(x.text, w), more: x.small ? linesOf(x.small, w, 'regular', 8.5) : [] })); const h = Math.max(...row.map((x) => 13 + x.lines.length * LH + x.more.length * 11));
      if (h > end - M) { row.forEach((x) => { words(x.label, { face: 'bold', size: 8.5, color: SOFT }); words(x.text); if (x.small) words(x.small, { size: 8.5, color: SOFT }); y += 6; }); continue; }
      room(h); row.forEach((x, k) => { const at = L + k * (w + 16); pdf.text(x.label, at, y + 9, { face: 'bold', size: 8.5, color: SOFT }); x.lines.forEach((t, j) => pdf.text(t, at, y + 13 + j * LH + S, { size: S, color: INK })); x.more.forEach((t, j) => pdf.text(t, at, y + 13 + x.lines.length * LH + j * 11 + 8.5, { size: 8.5, color: SOFT })); }); y += h + 6;
    }
  };

  const DRAW = {
    head({ left, mid, right }) {
      const side = 158; const midW = wide - side * 2 - 24; const at = y; let a = at + 10; let b = at + 10; const c = L + wide / 2;
      const small = (t, x, yy, more) => pdf.text(t, x, yy, { size: 8.5, color: SOFT, ...more });
      small(left.label, L, a, { face: 'bold' }); for (const [n, role] of left.lines) { for (const t of linesOf(n, side, 'bold', S)) { a += 12; pdf.text(t, L, a, { face: 'bold', size: S, color: INK }); } if (role) { a += 11; small(role, L, a); } }
      small(right.label, R, b, { face: 'bold', align: 'right' }); for (const [k, v] of right.facts) for (const t of linesOf(`${k}  ${v}`, side, 'regular', 8.5)) { b += 12; pdf.text(t, R, b, { size: 8.5, color: INK, align: 'right' }); }
      let m = at + 4; for (const t of linesOf(mid.title, midW, 'bold', 17)) { m += 17; pdf.text(t, c, m, { face: 'bold', size: 17, color: INK, align: 'center' }); }
      if (mid.big) { m += 13; small(mid.label, c, m, { face: 'bold', align: 'center' }); m += 25; pdf.text(mid.big, c, m, { face: 'bold', size: 25, color: INK, align: 'center' }); m += 14; pdf.text(mid.times.map(([k, v]) => `${k} ${v}`).join('     '), c, m, { size: S, color: INK, align: 'center' }); }
      for (const t of linesOf(mid.foot ?? '', midW)) { m += 13; pdf.text(t, c, m, { size: S, color: INK, align: 'center' }); }
      y = Math.max(a, b, m) + 9; pdf.line(L, y, R, y, INK, 1.4); y += 2;
    },
    banner({ text }) { const lines = linesOf(text, wide - 24, 'bold', 10.5); const h = lines.length * 14 + 11; room(h); pdf.box(L, y, wide, h, BAND); lines.forEach((t, i) => pdf.text(t, L + wide / 2, y + 16 + i * 14, { face: 'bold', size: 10.5, color: INK, align: 'center' })); y += h; },
    cols: ({ items }) => across(items),
    table,
    depts: ({ groups, none }) => table({ head: ['Name', 'Role', 'Call'], widths: [0, 0, 92], none, rows: groups.flatMap((g) => [{ cells: [`${g.name}${g.note ? `, ${g.note}` : ''}`, '', ''], tone: 'group' }, ...g.rows.map((r) => ({ cells: [r.name, r.role, r.time], tone: r.tone }))]) }),
    list({ rows, none, foot }) {
      if (!rows.length) words(none ?? 'Nothing yet.', { color: SOFT });
      for (const r of rows) {
        const state = r.state ? widthOf(r.state, 'bold', S) + 14 : 0; const name = linesOf(r.name, wide - state, 'bold', S); room(name.length * LH + (r.lines.length ? 12 : 0) + 6);
        pdf.text(r.state ?? '', R, y + S + 2, { face: 'bold', size: S, color: INK, align: 'right' }); name.forEach((t, i) => pdf.text(t, L, y + S + 2 + i * LH, { face: 'bold', size: S, color: INK }));
        const last = widthOf(name.at(-1), 'bold', S) + 7; const beside = r.note && last + widthOf(r.note, 'regular', 8.5) <= wide - state; if (beside) pdf.text(r.note, L + last, y + S + 2 + (name.length - 1) * LH, { size: 8.5, color: SOFT });
        y += name.length * LH + 2; for (const t of [!beside && r.note, ...r.lines].filter(Boolean)) words(t, { size: 8.5, color: SOFT, lh: 11.5 }); y += 4; pdf.line(L, y, R, y, HAIR); y += 2;
      }
      if (foot) { y += 4; words(foot, { size: 8.5, color: SOFT }); }
    },
    text: ({ text }) => words(text, { lh: 13.5 }),
    /** Palette chips, each with its number under it, so a color can be typed into another app. */
    swatches({ colors }) { const w = Math.min(58, (wide - 6 * (colors.length - 1)) / colors.length); room(54); colors.forEach((hex, i) => { pdf.box(L + i * (w + 6), y, w, 34, hex); pdf.text(hex, L + i * (w + 6), y + 44, { size: 7.5, color: SOFT }); }); y += 50; },
    /** Pictures three across, each in its own shape. */
    pictures({ items }) {
      const w = (wide - 20) / 3;
      for (let i = 0; i < items.length; i += 3) {
        const row = items.slice(i, i + 3).map((p) => ({ ...p, high: Math.min(230, w * (p.h / p.w || 0.66)), notes: linesOf(p.note ?? '', w, 'regular', 8.5).slice(0, 4) })); const h = Math.max(...row.map((p) => p.high + 6 + p.notes.length * 11)); room(h);
        row.forEach((p, k) => { const x = L + k * (w + 10); const fit = Math.min(w, p.high * (p.w / p.h || 1.5)); if (!p.bytes || !pdf.picture(p.id, p.bytes, x, y, fit, p.high)) pdf.box(x, y, w, p.high, '#e4dece'); p.notes.forEach((t, j) => pdf.text(t, x, y + p.high + 11 + j * 11, { size: 8.5, color: SOFT })); }); y += h + 8;
      }
    },
  };

  next(); for (const b of blocks) { if (y > M) y += 13; if (b.title) heading(b.title); DRAW[b.kind](b); }
  const all = pdf.count; for (let i = 1; i <= all; i += 1) { pdf.turnTo(i); pdf.text(title, L, pdf.H - FOOT + 8, { size: 8, color: SOFT }); pdf.text(`${i} of ${all}`, R, pdf.H - FOOT + 8, { size: 8, color: SOFT, align: 'right' }); }
  return { bytes: pdf.save(), pages: all, missed: [...pdf.missed] };
}
