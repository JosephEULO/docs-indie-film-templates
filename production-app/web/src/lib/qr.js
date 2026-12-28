// A QR code, made here so a slate works with no signal. Text only, medium error correction, up to about 210 characters.
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]; const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = new Uint8Array(512); const LOG = new Uint8Array(256); { let x = 1; for (let i = 0; i < 255; i += 1) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255]; }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function remainder(data, n) {
  let g = [1]; for (let i = 0; i < n; i += 1) { const next = new Array(g.length + 1).fill(0); g.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); }); g = next; }
  const r = new Array(n).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); for (let j = 0; j < n; j += 1) r[j] ^= mul(g[j + 1], f); } return r;
}
const bch = (v, poly, bits) => { let r = v << bits; const top = 31 - Math.clz32(poly); for (let i = 31 - Math.clz32(r || 1); i >= top; i = 31 - Math.clz32(r || 1)) { if (!r) break; r ^= poly << (i - top); } return (v << bits) | r; };
const utf8 = (t) => (typeof TextEncoder === 'undefined' ? [...unescape(encodeURIComponent(t))].map((c) => c.charCodeAt(0)) : [...new TextEncoder().encode(t)]);
const MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
function score(m) {
  const n = m.length; let s = 0; let dark = 0; const runs = (get) => { for (let i = 0; i < n; i += 1) { let run = 1; let bits = 0; for (let j = 0; j < n; j += 1) { const v = get(i, j); if (j && v === get(i, j - 1)) { run += 1; if (run === 5) s += 3; else if (run > 5) s += 1; } else run = 1; bits = ((bits << 1) | v) & 0x7ff; if (j >= 10 && (bits === 0x5d0 || bits === 0x05d)) s += 40; } } };
  runs((i, j) => m[i][j]); runs((i, j) => m[j][i]); for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) { dark += m[i][j]; if (i && j && m[i][j] === m[i - 1][j] && m[i][j] === m[i][j - 1] && m[i][j] === m[i - 1][j - 1]) s += 3; }
  return s + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}
/** Rows of 0 and 1, or null when the text is too long. Leave four empty squares around it when it's drawn. */
export function qr(text) {
  const bytes = utf8(String(text)); const v = EC.findIndex((_, i) => i && bytes.length + (i > 9 ? 3 : 2) <= TOTAL[i] - EC[i] * BLOCKS[i]); if (v < 1) return null; const room = TOTAL[v] - EC[v] * BLOCKS[v]; const size = 17 + 4 * v;
  let bits = ''; const put = (x, n) => { bits += x.toString(2).padStart(n, '0'); }; put(4, 4); put(bytes.length, v > 9 ? 16 : 8); bytes.forEach((b) => put(b, 8)); bits += '0'.repeat(Math.min(4, room * 8 - bits.length)); bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2)); for (let i = 0; data.length < room; i += 1) data.push(i % 2 ? 0x11 : 0xec);
  const n = BLOCKS[v]; const short = Math.floor(room / n); const long = room % n; const parts = []; let at = 0; for (let i = 0; i < n; i += 1) { const len = short + (i >= n - long ? 1 : 0); const d = data.slice(at, at + len); at += len; parts.push([d, remainder(d, EC[v])]); }
  const out = []; for (let i = 0; i <= short; i += 1) for (const [d] of parts) if (i < d.length) out.push(d[i]); for (let i = 0; i < EC[v]; i += 1) for (const [, e] of parts) out.push(e[i]);
  const m = Array.from({ length: size }, () => new Array(size).fill(0)); const fixed = Array.from({ length: size }, () => new Array(size).fill(false)); const set = (r, c, x) => { if (r >= 0 && c >= 0 && r < size && c < size) { m[r][c] = x ? 1 : 0; fixed[r][c] = true; } };
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) for (let r = -1; r <= 7; r += 1) for (let c = -1; c <= 7; c += 1) { const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, ring !== 2 && ring !== 4); }
  for (const r of ALIGN[v]) for (const c of ALIGN[v]) if (!fixed[r][c]) for (let y = -2; y <= 2; y += 1) for (let x = -2; x <= 2; x += 1) set(r + y, c + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  for (let i = 8; i < size - 8; i += 1) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const format = (mask) => { const f = bch(mask, 0x537, 10) ^ 0x5412; for (let i = 0; i < 15; i += 1) { const b = (f >> i) & 1; if (i < 6) set(i, 8, b); else if (i < 8) set(i + 1, 8, b); else set(size - 15 + i, 8, b); if (i < 8) set(8, size - 1 - i, b); else if (i === 8) set(8, 7, b); else set(8, 14 - i, b); } set(size - 8, 8, 1); }; format(0);
  if (v > 6) { const f = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i += 1) { const b = (f >> i) & 1; set(Math.floor(i / 3), size - 11 + (i % 3), b); set(size - 11 + (i % 3), Math.floor(i / 3), b); } }
  let k = 0; let up = true; for (let c = size - 1; c > 0; c -= 2) { if (c === 6) c = 5; for (let i = 0; i < size; i += 1) { const r = up ? size - 1 - i : i; for (const x of [c, c - 1]) if (!fixed[r][x]) { m[r][x] = k < out.length * 8 ? (out[k >> 3] >> (7 - (k & 7))) & 1 : 0; k += 1; } } up = !up; }
  let best = null; MASKS.forEach((f, i) => { format(i); const t = m.map((row, r) => row.map((x, c) => (fixed[r][c] ? x : x ^ (f(r, c) ? 1 : 0)))); const s = score(t); if (!best || s < best.s) best = { s, t }; }); return best.t;
}
