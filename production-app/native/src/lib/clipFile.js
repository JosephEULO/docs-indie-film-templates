// What a clip says about itself, read from the file without opening it as a picture: when it was shot, how long it is, its frame rate, its
// size and its sound. Only a few small pieces of the file are read, so a big one takes no longer than a small one. `read(from, length)`
// gives the bytes. Cameras that write formats of their own (BRAW, R3D, MXF) only give their name, size and date.
const text = (b) => String.fromCharCode(...b); const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength); const DEEP = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']); const SINCE_1904 = 2082844800;
function boxes(b, from = 0, to = b.length) {
  const out = []; const v = view(b); let at = from; while (at + 8 <= to) { let size = v.getUint32(at); let head = 8; const type = text(b.subarray(at + 4, at + 8)); if (size === 1 && at + 16 <= to) { size = Number(v.getBigUint64(at + 8)); head = 16; } else if (size === 0) size = to - at; if (size < head || at + size > to) break; out.push({ type, from: at + head, to: at + size }); at += size; } return out;
}
const find = (b, box, ...path) => path.reduce((at, type) => at && boxes(b, at.from, at.to).find((x) => x.type === type), box);
const iso = (secs) => { const t = (secs - SINCE_1904) * 1000; return secs > SINCE_1904 && t < Date.now() + 366 * 864e5 && t > 631152000000 ? new Date(t).toISOString() : ''; };

async function movie(read, size) {
  let at = 0; let moov = null; for (let i = 0; i < 200 && at + 8 <= size; i += 1) { const h = await read(at, 16); if (h.length < 8) break; const v = view(h); let n = v.getUint32(0); const type = text(h.subarray(4, 8)); if (n === 1 && h.length >= 16) n = Number(v.getBigUint64(8)); else if (n === 0) n = size - at; if (i === 0 && !/^(ftyp|moov|mdat|wide|free|skip|pnot)$/.test(type)) return null; if (type === 'moov') { if (n > 64e6) return null; moov = await read(at, n); break; } if (n < 8) break; at += n; }
  if (!moov) return null; const root = { from: moov.length > 16 && view(moov).getUint32(0) === 1 ? 16 : 8, to: moov.length }; const v = view(moov); const out = { secs: 0, fps: 0, w: 0, h: 0, codec: '', audio: 0, hz: 0, madeAt: '' }; const mvhd = find(moov, root, 'mvhd');
  if (mvhd) { const long = moov[mvhd.from] === 1; const p = mvhd.from + 4; const made = long ? Number(v.getBigUint64(p)) : v.getUint32(p); const scale = v.getUint32(p + (long ? 16 : 8)); const len = long ? Number(v.getBigUint64(p + 20)) : v.getUint32(p + 12); out.secs = scale ? len / scale : 0; out.madeAt = iso(made); }
  for (const trak of boxes(moov, root.from, root.to).filter((x) => x.type === 'trak')) {
    const hdlr = find(moov, trak, 'mdia', 'hdlr'); const stsd = find(moov, trak, 'mdia', 'minf', 'stbl', 'stsd'); if (!hdlr || !stsd) continue; const kind = text(moov.subarray(hdlr.from + 8, hdlr.from + 12)); const e = stsd.from + 8; const four = text(moov.subarray(e + 4, e + 8)).trim();
    if (kind === 'vide' && !out.w) {
      out.codec = four; out.w = v.getUint16(e + 32); out.h = v.getUint16(e + 34); const mdhd = find(moov, trak, 'mdia', 'mdhd'); const long = moov[mdhd.from] === 1; const scale = v.getUint32(mdhd.from + (long ? 20 : 12)); const stts = find(moov, trak, 'mdia', 'minf', 'stbl', 'stts');
      if (stts && scale) { const n = Math.min(v.getUint32(stts.from + 4), (stts.to - stts.from - 8) / 8); let count = 0; let time = 0; for (let i = 0; i < n; i += 1) { const c = v.getUint32(stts.from + 8 + i * 8); count += c; time += c * v.getUint32(stts.from + 12 + i * 8); } if (time) out.fps = Math.round((count * scale * 1000) / time) / 1000; }
      const tkhd = find(moov, trak, 'tkhd'); if (tkhd) { const m = tkhd.from + (moov[tkhd.from] === 1 ? 52 : 40); if (m + 8 <= tkhd.to && v.getInt32(m) === 0 && v.getInt32(m + 4) !== 0) [out.w, out.h] = [out.h, out.w]; }   // held upright: the picture is turned when it plays
    } else if (kind === 'soun') { out.audio += v.getUint16(e + 24) || 1; out.hz ||= v.getUint16(e + 32); }
  }
  return out;
}
const tag = (x, name) => { const m = new RegExp(`<${name}>([^<]*)</${name}>`, 'i').exec(x); return m ? m[1].trim() : ''; };
async function wave(read, size) {
  const h = await read(0, 12); if (h.length < 12 || !/^(RIFF|RF64|BW64)$/.test(text(h.subarray(0, 4))) || text(h.subarray(8, 12)) !== 'WAVE') return null;
  const out = { secs: 0, fps: 0, w: 0, h: 0, codec: 'pcm', audio: 0, hz: 0, madeAt: '' }; let at = 12; let per = 0; let data = 0; let big = 0;
  for (let i = 0; i < 60 && at + 8 <= size; i += 1) {
    const c = await read(at, 8); if (c.length < 8) break; const id = text(c.subarray(0, 4)); let n = view(c).getUint32(4, true); if (id === 'data' && n === 0xffffffff && big) n = big;
    if (id === 'ds64') big = Number(view(await read(at + 8, 24)).getBigUint64(8, true));
    else if (id === 'fmt ') { const f = view(await read(at + 8, 16)); out.audio = f.getUint16(2, true); out.hz = f.getUint32(4, true); per = f.getUint32(8, true); } else if (id === 'data') data = n;
    else if (id === 'bext' && n >= 346) { const b = text((await read(at + 8, 346)).subarray(320, 338)); const m = /^(\d{4})[-_:. ](\d{2})[-_:. ](\d{2})(\d{2})[-_:. ](\d{2})[-_:. ](\d{2})/.exec(b); if (m) { const t = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]); if (Number.isFinite(t)) out.madeAt = new Date(t).toISOString(); } }
    else if (id === 'iXML' && n < 1e6) { const x = new TextDecoder().decode(await read(at + 8, n)); const scene = tag(x, 'SCENE'); const take = tag(x, 'TAKE'); if (scene && Number.parseInt(take, 10)) out.said = { scene, take: Number.parseInt(take, 10) }; }
    at += 8 + n + (n % 2);
  }
  if (per && data) out.secs = data / per; return out;
}
/** Null when the file's own format can't be read here, which is fine: it's still listed by its name. */
export async function readFacts(read, size) { try { return (await wave(read, size)) ?? (await movie(read, size)); } catch { return null; } }

export const ENDS = 65536;
/** A fingerprint from how long a file is and how it starts and ends. Two copies that match are almost certainly whole, and it takes a moment. */
export async function printOf(read, size, digest) { const a = await read(0, Math.min(ENDS, size)); const b = size > ENDS ? await read(Math.max(ENDS, size - ENDS), Math.min(ENDS, size - ENDS)) : new Uint8Array(0); const all = new Uint8Array(8 + a.length + b.length); view(all).setBigUint64(0, BigInt(size)); all.set(a, 8); all.set(b, 8 + a.length); return [...new Uint8Array(await digest(all)).subarray(0, 8)].map((n) => n.toString(16).padStart(2, '0')).join(''); }

/** The seconds to look for the slate at: the start, close together, then the end for a slate held up last. */
export function glances(secs) { const out = [0.1, 0.7, 1.4, 2.1, 2.8, 3.6, 4.5, 5.5, 6.5, 8, 9.5, 11, 13, 15, 18, 21].filter((t) => t < secs - 0.05); return [...out, ...[0.4, 1.5, 3, 5, 8].map((t) => secs - t).filter((t) => t > (out.at(-1) ?? 0) + 0.5)]; }
/** The picture and the folder a file came in: "A001/CLIP/C0001.MP4" is folder A001 and the path inside it. */
export function insideOf(path) { const p = path.split('/'); return p.length > 1 ? { folder: p[0], path: p.slice(1).join('/') } : { folder: '', path }; }
/** "A001", from a folder or a clip named the way cameras do it. */
export function cardName(folder, files) { const m = files.map((f) => /^([A-Z]\d{3})[_-]?C\d{3}/i.exec(f)?.[1]).find(Boolean); return (m || folder || 'Card').toUpperCase().slice(0, 40); }
export function cameraOf(name, kinds) { return kinds.length && kinds.every((k) => k === 'sound') ? 'sound' : /^B\d/i.test(name) ? 'B' : /^C\d{3}/i.test(name) ? 'C' : 'A'; }
