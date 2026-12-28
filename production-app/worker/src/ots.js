// OpenTimestamps, as much of it as the script registry needs: sending a stamp, reading and writing the proof file, and fetching the rest
// of a proof once it's in Bitcoin. The format is the project's own (opentimestamps.org), and test/registry.test.mjs reads real proof files.
// What leaves here is a scrambled fingerprint and nothing else: random bytes are added to it first, so the calendars can't tell which file
// it belongs to. There's no account or key. The calendars are run on donations and promise nothing, so a failure here is never an error
// for the person registering: it's tried again later.
import { sha256, toHex } from '../../web/src/lib/sha256.js';

export const CALENDARS = ['https://a.pool.opentimestamps.org', 'https://b.pool.opentimestamps.org', 'https://a.pool.eternitywall.com', 'https://ots.btc.catallaxy.com'];
/** A proof names the calendar that holds the rest of it. Only these are ever asked, whatever a proof says. */
const KNOWN = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(opentimestamps\.org|eternitywall\.com|catallaxy\.com)$/;
const MAGIC = Uint8Array.from([0, ...new TextEncoder().encode('OpenTimestamps'), 0, 0, ...new TextEncoder().encode('Proof'), 0, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94]);
const PENDING = '83dfe30d2ef90c8e'; const BITCOIN = '0588960d73d71901';
// OTHER is the rest of the steps the format allows. They're carried through as they are, not worked out.
const APPEND = 0xf0; const PREPEND = 0xf1; const SHA = 0x08; const OTHER = [0x02, 0x03, 0x67, 0xf2, 0xf3]; const MAX = 10_000; const DEEP = 256;
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

class Reader {
  constructor(bytes) { this.b = bytes; this.at = 0; }
  take(n) { if (this.at + n > this.b.length) throw new Error('The proof is cut short.'); const out = this.b.slice(this.at, this.at + n); this.at += n; return out; }
  byte() { return this.take(1)[0]; }
  number() { let v = 0; let k = 1; for (let i = 0; i < 7; i += 1) { const x = this.byte(); v += (x & 0x7f) * k; if (!(x & 0x80)) return v; k *= 128; } throw new Error('A number in the proof is too long.'); }
  run(max) { const n = this.number(); if (n > max) throw new Error('A part of the proof is too long.'); return this.take(n); }
}
const number = (v) => { const out = []; let n = v; do { let x = n % 128; n = Math.floor(n / 128); if (n) x |= 0x80; out.push(x); } while (n); return Uint8Array.from(out); };
const run = (bytes) => join(number(bytes.length), bytes);

// A proof is a tree: each step changes the number before it, and each branch ends in who can vouch for the result.
const node = (msg) => ({ msg, says: [], steps: [] });
const apply = (op, arg, msg) => { if (OTHER.includes(op)) return null; if (!msg && [SHA, APPEND, PREPEND].includes(op)) return null; if (op === SHA) return sha256(msg); if (op === APPEND) return join(msg, arg); if (op === PREPEND) return join(arg, msg); throw new Error('The proof uses a step this app doesn\'t know.'); };
function readNode(r, msg, depth = 0) {
  if (depth > DEEP) throw new Error('The proof is too deep.'); const n = node(msg);
  const one = (tag) => {
    if (tag === 0) { n.says.push({ tag: toHex(r.take(8)), body: r.run(8192) }); return; }
    const arg = tag === APPEND || tag === PREPEND ? r.run(4096) : null; n.steps.push({ op: tag, arg, to: readNode(r, apply(tag, arg, msg), depth + 1) });
  };
  let tag = r.byte(); while (tag === 0xff) { one(r.byte()); tag = r.byte(); } one(tag); return n;
}
const fromHex = (t) => Uint8Array.from(t.match(/../g), (x) => parseInt(x, 16));
function writeNode(n) {
  const parts = [...n.says.map((s) => join([0], fromHex(s.tag), run(s.body))), ...n.steps.map((s) => join([s.op], s.arg ? run(s.arg) : [], writeNode(s.to)))];
  if (!parts.length) throw new Error('There is nothing to write.'); return join(...parts.flatMap((p, i) => (i < parts.length - 1 ? [[0xff], p] : [p])));
}
/** Puts what a calendar answered into the proof, without saying anything twice. */
function merge(into, from) {
  for (const s of from.says) if (!into.says.some((x) => x.tag === s.tag && same(x.body, s.body))) into.says.push(s);
  for (const s of from.steps) { const has = into.steps.find((x) => x.op === s.op && (x.arg === s.arg || (x.arg && s.arg && same(x.arg, s.arg)))); if (has) merge(has.to, s.to); else into.steps.push(s); }
}
const each = (n, fn) => { fn(n); n.steps.forEach((s) => each(s.to, fn)); };

export function readProof(bytes) {
  const r = new Reader(bytes); if (!same(r.take(MAGIC.length), MAGIC)) throw new Error('That isn\'t a proof file.'); if (r.number() !== 1) throw new Error('That proof is a newer kind.');
  if (r.byte() !== SHA) throw new Error('That proof is for another kind of fingerprint.'); const digest = r.take(32); const top = readNode(r, digest); if (r.at !== bytes.length) throw new Error('There is something after the proof.'); return { digest, top };
}
export const writeProof = ({ digest, top }) => join(MAGIC, number(1), [SHA], digest, writeNode(top));

/** Who vouches for it: the calendars still to be asked, and the Bitcoin blocks that already do, the earliest first. */
export function standing({ top }) {
  const waiting = []; const blocks = [];
  each(top, (n) => n.says.forEach((s) => { if (s.tag === PENDING) waiting.push({ at: n, url: new TextDecoder().decode(new Reader(s.body).run(1000)) }); if (s.tag === BITCOIN) blocks.push(new Reader(s.body).number()); }));
  return { waiting, blocks: blocks.sort((a, b) => a - b) };
}

async function ask(url, init, wait, get) {
  const res = await get(url, { ...init, headers: { Accept: 'application/vnd.opentimestamps.v1', 'User-Agent': 'script-registry' }, redirect: 'manual', signal: AbortSignal.timeout(wait) });
  if (res.status !== 200) throw new Error(`answered ${res.status}`); const bytes = new Uint8Array(await res.arrayBuffer()); if (bytes.length > MAX) throw new Error('answered too much'); return bytes;
}
const read = (bytes, msg) => { const r = new Reader(bytes); const n = readNode(r, msg); if (r.at !== bytes.length) throw new Error('answered something else'); return n; };

/** Asks the calendars to stamp a fingerprint. Resolves to the proof so far, or null when none of them answered. */
export async function stamp(digest, { wait = 6000, get = fetch, mix = crypto.getRandomValues(new Uint8Array(16)) } = {}) {
  const top = node(digest); const mixed = join(digest, mix); const sent = node(sha256(mixed)); const step = node(mixed); step.steps.push({ op: SHA, arg: null, to: sent }); top.steps.push({ op: APPEND, arg: mix, to: step });
  const back = await Promise.allSettled(CALENDARS.map(async (c) => read(await ask(`${c}/digest`, { method: 'POST', body: sent.msg }, wait, get), sent.msg)));
  back.forEach((b) => { if (b.status === 'fulfilled') merge(sent, b.value); }); return sent.says.length || sent.steps.length ? { digest, top } : null;
}
/** Asks for the rest of a proof. Says whether anything new came. */
export async function upgrade(proof, { wait = 6000, get = fetch } = {}) {
  const { waiting } = standing(proof); let news = false;
  await Promise.allSettled(waiting.filter((w) => w.at.msg && KNOWN.test(w.url)).slice(0, 8).map(async (w) => { const more = read(await ask(`${w.url}/timestamp/${toHex(w.at.msg)}`, {}, wait, get), w.at.msg); merge(w.at, more); news = true; }));
  return news;
}
