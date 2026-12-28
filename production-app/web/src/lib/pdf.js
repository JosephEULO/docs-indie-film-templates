// A small PDF writer of our own, so the binder's papers are real PDFs on a phone, in a browser and in a test, with nothing to buy and no
// service to send them to. It knows text in the typefaces every PDF reader carries, lines, boxes, drawn shapes and JPEG pictures.
// Those typefaces hold the letters of Western European languages. Anything else is written as near as it can be, and `missed` says so.
import { strToU8, zlibSync } from 'fflate';

export const LETTER = [612, 792];
const REGULAR = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500'.split(' ').map(Number);
const BOLD = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556'.split(' ').map(Number);
const FACES = { regular: ['Helvetica', REGULAR], bold: ['Helvetica-Bold', BOLD], script: ['Courier', null] };
// Letters outside the first 256 that these typefaces still have, and where a PDF looks for them.
const EXTRA = { '\u20ac': 128, '\u201a': 130, '\u0192': 131, '\u201e': 132, '\u2026': 133, '\u2020': 134, '\u2021': 135, '\u02c6': 136, '\u2030': 137, '\u0160': 138, '\u2039': 139, '\u0152': 140, '\u017d': 142, '\u2018': 145, '\u2019': 146, '\u201c': 147, '\u201d': 148, '\u2022': 149, '\u2013': 150, '\u2014': 151, '\u02dc': 152, '\u2122': 153, '\u0161': 154, '\u203a': 155, '\u0153': 156, '\u017e': 158, '\u0178': 159 };
const NEAR = { '\u0141': 'L', '\u0142': 'l', '\u0110': 'D', '\u0111': 'd', '\u0131': 'i', '\u2212': '-', '\u2010': '-', '\u2011': '-', '\u2032': "'", '\u2033': '"', '\u2192': '->', '\u2190': '<-', '\u2713': 'x', '\ufb01': 'fi', '\ufb02': 'fl', '\u2009': ' ', '\u202f': ' ', '\u200b': '', '\ufeff': '', '\u200d': '', '\ufe0f': '' };
const codeOf = (ch) => { const n = ch.codePointAt(0); return (n >= 32 && n < 127) || (n >= 160 && n < 256) ? n : EXTRA[ch] ?? null; };

/** Words as the codes these typefaces use. `miss` hears about every letter that had to be swapped for something else. */
export function codesOf(text, miss) {
  const out = [];
  for (const ch of String(text ?? '').normalize('NFC').replace(/[\t\n\r]+/g, ' ')) {
    const own = codeOf(ch); if (own !== null) { out.push(own); continue; }
    const like = NEAR[ch] ?? [...ch.normalize('NFKD')].filter((c) => codeOf(c) !== null).join('');
    if (like || ch in NEAR) { for (const c of like) out.push(codeOf(c)); if (/\p{L}/u.test(ch)) miss?.(ch); continue; }
    if (/[\p{C}\p{M}]/u.test(ch)) continue;
    out.push(63); miss?.(ch);
  }
  return out;
}
const wide = (codes, face, size) => { const w = FACES[face][1]; return (w ? codes.reduce((n, c) => n + (w[c - 32] ?? 556), 0) : codes.length * 600) * (size / 1000); };
export const widthOf = (text, face = 'regular', size = 10) => wide(codesOf(text), face, size);

/** Breaks words into lines no wider than `width`. A word that can't fit on a line by itself is cut. Line breaks in the words stay. */
export function linesOf(text, width, face = 'regular', size = 10) {
  const out = [];
  for (const para of String(text ?? '').split(/\r?\n/)) {
    let line = '';
    for (const word of para.split(/[ \t]+/)) {
      if (!word) continue; const both = line ? `${line} ${word}` : word;
      if (widthOf(both, face, size) <= width) { line = both; continue; }
      if (line) out.push(line); line = word;
      while (widthOf(line, face, size) > width && line.length > 1) { let n = line.length - 1; while (n > 1 && widthOf(line.slice(0, n), face, size) > width) n -= 1; out.push(line.slice(0, n)); line = line.slice(n); }
    }
    out.push(line);
  }
  return out;
}

const n2 = (n) => String(Math.round(n * 100) / 100);
const ink = (hex) => [1, 3, 5].map((i) => n2(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
const bytesOf = (codes) => codes.map((c) => (c === 40 || c === 41 || c === 92 ? `\\${String.fromCharCode(c)}` : c < 127 ? String.fromCharCode(c) : `\\${c.toString(8)}`)).join('');
/** Pixels across and down of a JPEG, and how many colors each one has, from its own header. */
export function jpegSize(b) {
  let i = 2; if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  while (i + 9 < b.length) { if (b[i] !== 0xff) { i += 1; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8], parts: b[i + 9] }; if (m === 0xff) { i += 1; continue; } i += 2 + ((m >= 0xd0 && m <= 0xd9) || m === 1 ? 0 : (b[i + 2] << 8) | b[i + 3]); }
  return null;
}

/** A PDF being written. Everything is measured in points from the top left of the page, 72 to the inch. */
export function makePdf({ title = '', size = LETTER } = {}) {
  const [W, H] = size; const pages = []; const pictures = new Map(); const missed = new Set(); let ops = null; const miss = (ch) => missed.add(ch);
  const pdf = {
    W, H, missed, get count() { return pages.length; },
    page() { ops = []; pages.push(ops); return pages.length; },
    /** Goes back to a page that's already written, to put the page numbers on once there's a last one. */
    turnTo(n) { ops = pages[n - 1]; },
    /** Puts one line of text with its baseline at `y`. `align` says which side of `x` it hangs from. */
    text(words, x, y, { face = 'regular', size: s = 10, color = '#000000', align = 'left' } = {}) {
      const codes = codesOf(words, miss); if (!codes.length) return; const back = align === 'left' ? 0 : wide(codes, face, s) / (align === 'center' ? 2 : 1);
      ops.push(`BT /${face} ${n2(s)} Tf ${ink(color)} rg ${n2(x - back)} ${n2(H - y)} Td (${bytesOf(codes)}) Tj ET`);
    },
    box(x, y, w, h, color) { ops.push(`${ink(color)} rg ${n2(x)} ${n2(H - y - h)} ${n2(w)} ${n2(h)} re f`); },
    line(x1, y1, x2, y2, color = '#000000', w = 0.5) { ops.push(`${ink(color)} RG ${n2(w)} w ${n2(x1)} ${n2(H - y1)} m ${n2(x2)} ${n2(H - y2)} l S`); },
    /** A drawn shape through `pts`, filled, outlined or both. An open one is only a line. */
    shape(pts, { fill = '', line = '', w = 0.5, open = false, dash = false } = {}) {
      const act = open ? 'S' : fill && line ? 'b' : fill ? 'f' : 's'; if (!pts.length || (!fill && !line) || (open && !line)) return;
      ops.push(`q ${fill && !open ? `${ink(fill)} rg ` : ''}${line ? `${ink(line)} RG ${n2(w)} w 1 J 1 j ${dash ? `[${n2(w * 3)} ${n2(w * 2.4)}] 0 d ` : ''}` : ''}${pts.map(([x, y], i) => `${n2(x)} ${n2(H - y)} ${i ? 'l' : 'm'}`).join(' ')} ${act} Q`);
    },
    oval(cx, cy, rx, ry, { fill = '', line = '', w = 0.5 } = {}) {
      const k = 0.5523; const at = (x, y) => `${n2(cx + x * rx)} ${n2(H - cy - y * ry)}`; const act = fill && line ? 'b' : fill ? 'f' : 's'; if (!fill && !line) return;
      ops.push(`q ${fill ? `${ink(fill)} rg ` : ''}${line ? `${ink(line)} RG ${n2(w)} w ` : ''}${at(1, 0)} m ${at(1, k)} ${at(k, 1)} ${at(0, 1)} c ${at(-k, 1)} ${at(-1, k)} ${at(-1, 0)} c ${at(-1, -k)} ${at(-k, -1)} ${at(0, -1)} c ${at(k, -1)} ${at(1, -k)} ${at(1, 0)} c ${act} Q`);
    },
    /** Whatever `draw` puts down shows only inside this box. */
    inside(x, y, w, h, draw) { ops.push(`q ${n2(x)} ${n2(H - y - h)} ${n2(w)} ${n2(h)} re W n`); draw(); ops.push('Q'); },
    /** A JPEG, as it is. The same one used twice is kept once. */
    picture(id, bytes, x, y, w, h) {
      if (!pictures.has(id)) { const at = jpegSize(bytes); if (!at) return false; pictures.set(id, { name: `P${pictures.size + 1}`, bytes, ...at }); }
      ops.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(H - y - h)} cm /${pictures.get(id).name} Do Q`); return true;
    },
    save() {
      const parts = []; const at = []; let length = 0; const put = (x) => { const b = typeof x === 'string' ? strToU8(x, true) : x; parts.push(b); length += b.length; };
      const obj = (n, head, body) => { at[n] = length; put(`${n} 0 obj\n${head}\n`); if (body) { put('stream\n'); put(body); put('\nendstream\n'); } put('endobj\n'); };
      const faces = Object.keys(FACES); const pics = [...pictures.values()]; const firstPic = 4 + faces.length; const firstPage = firstPic + pics.length; const total = firstPage + pages.length * 2;
      const words = (t) => `<feff${[...Array(t.length)].map((_, i) => t.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;
      put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));   // says the file isn't plain text, so nothing rewrites its line ends
      obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>');
      obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(' ')}] /MediaBox [0 0 ${W} ${H}] /Resources << /Font << ${faces.map((f, i) => `/${f} ${4 + i} 0 R`).join(' ')} >> /XObject << ${pics.map((p, i) => `/${p.name} ${firstPic + i} 0 R`).join(' ')} >> >> >>`);
      obj(3, `<< /Title ${words(title)} >>`);
      faces.forEach((f, i) => obj(4 + i, `<< /Type /Font /Subtype /Type1 /BaseFont /${FACES[f][0]} /Encoding /WinAnsiEncoding >>`));
      pics.forEach((p, i) => obj(firstPic + i, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /${{ 1: 'DeviceGray', 4: 'DeviceCMYK' }[p.parts] ?? 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>`, p.bytes));
      pages.forEach((page, i) => { const body = zlibSync(strToU8(page.join('\n'), true)); obj(firstPage + i * 2, `<< /Type /Page /Parent 2 0 R /Contents ${firstPage + i * 2 + 1} 0 R >>`); obj(firstPage + i * 2 + 1, `<< /Length ${body.length} /Filter /FlateDecode >>`, body); });
      const from = length; put(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${from}\n%%EOF\n`);
      const out = new Uint8Array(length); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out;
    },
  };
  return pdf;
}
