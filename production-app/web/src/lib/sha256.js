// SHA-256 in plain JavaScript, so a phone, a browser and the server all work out a file's fingerprint the same way, and a script someone
// picks never has to leave their phone or computer. Checked against Node's own in test/registry.test.mjs.
const K = new Uint32Array(64); const START = new Uint32Array(8);
{ const frac = (x) => ((x - Math.floor(x)) * 2 ** 32) >>> 0; let n = 0; for (let p = 2; n < 64; p += 1) { let prime = true; for (let d = 2; d * d <= p; d += 1) if (p % d === 0) { prime = false; break; } if (!prime) continue; if (n < 8) START[n] = frac(Math.sqrt(p)); K[n] = frac(Math.cbrt(p)); n += 1; } }

/** The 32 bytes for some bytes. */
export function sha256(bytes) {
  const h = START.slice(); const w = new Uint32Array(64); const end = (((bytes.length + 8) >> 6) + 1) << 6; const all = new Uint8Array(end); all.set(bytes); all[bytes.length] = 0x80;
  const view = new DataView(all.buffer); view.setUint32(end - 8, Math.floor(bytes.length / 2 ** 29)); view.setUint32(end - 4, (bytes.length << 3) >>> 0);
  for (let at = 0; at < end; at += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(at + i * 4);
    for (let i = 16; i < 64; i += 1) { const a = w[i - 15]; const b = w[i - 2]; w[i] = w[i - 16] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3) + w[i - 7] + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10); }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i += 1) {
      const x = (k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const y = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      k = g; g = f; f = e; e = (d + x) >>> 0; d = c; c = b; b = a; a = (x + y) >>> 0;
    }
    [a, b, c, d, e, f, g, k].forEach((v, i) => { h[i] += v; });
  }
  const out = new Uint8Array(32); const o = new DataView(out.buffer); h.forEach((v, i) => o.setUint32(i * 4, v)); return out;
}
export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const fromHex = (t) => Uint8Array.from(t.match(/../g) ?? [], (x) => parseInt(x, 16));
export const fingerprintOf = (bytes) => toHex(sha256(bytes));
