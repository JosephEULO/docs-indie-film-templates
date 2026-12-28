// Footage as it comes in (module 'footage'), shared by the server, the app and the preview: the cards it came on, every clip on them, which
// take each clip is, the copies on other drives, and the first cut. The files themselves never leave the filmmaker's drive. What's kept is
// what they're called, what's in them and where they are. A take's scene, who's in it and its mark are read from the slate, never copied.
import { isOmitted, placeOf } from './shootPlan.js';
import { nameOf } from './slate.js';

export const LIMITS = { clips: 10000, batch: 300, cards: 400, drives: 6, who: 30, name: 120, path: 400, root: 400, note: 500 };
export const CAMS = [['A', 'Camera A'], ['B', 'Camera B'], ['C', 'Camera C'], ['sound', 'Sound'], ['other', 'Something else']];
export const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
export const SIZES = [['3840x2160', '4K'], ['4096x2160', 'Cinema 4K'], ['1920x1080', 'HD'], ['2160x3840', 'Tall 4K']];
export const SETUP = { fps: 24, size: '3840x2160' };
const VIDEO = /\.(mov|mp4|m4v|mxf|braw|r3d|avi|mts|m2ts|crm|ari|mkv|webm)$/i; const SOUND = /\.(wav|bwf|rf64|aif|aiff|mp3|m4a|flac)$/i;
/** What a file is by its name, or '' when it isn't footage. A name that starts with a dot is the computer's own. */
export const kindOf = (file) => (/^\./.test(file) ? '' : VIDEO.test(file) ? 'video' : SOUND.test(file) ? 'sound' : '');

let made = 0; export const newId = (k) => `${k}${Date.now().toString(36)}${(made += 1).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const exact = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, max);   // a file's name is kept to the letter
const num = (v, max, or = 0) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : or; };
const iso = (v) => { const t = Date.parse(v ?? ''); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
const one = (v, list, or = '') => (list.includes(v) ? v : or); const isId = (v) => /^[a-z0-9-]{6,60}$/i.test(String(v ?? ''));
const names = (v) => [...new Set((Array.isArray(v) ? v : []).map((w) => line(w, LIMITS.name)).filter(Boolean))].slice(0, LIMITS.who);

/** One clip as it's saved, or null when it isn't one. `who` stays null until somebody changes it, and then it no longer follows the slate. */
export function cleanClip(b) {
  const file = exact(b?.file, 200).trim(); const kind = kindOf(file); if (!isId(b?.id) || !isId(b?.card) || !kind) return null;
  return { id: String(b.id), card: String(b.card), file, path: exact(b.path, LIMITS.path) || file, kind, bytes: Math.round(num(b.bytes, 1e15)), secs: Math.round(num(b.secs, 360000) * 1000) / 1000, fps: Math.round(num(b.fps, 1000) * 1000) / 1000, w: Math.round(num(b.w, 20000)), h: Math.round(num(b.h, 20000)), codec: line(b.codec, 20),
    audio: b.audio === undefined || b.audio === null || Number(b.audio) < 0 ? -1 : Math.round(num(b.audio, 64)), hz: Math.round(num(b.hz, 400000)), madeAt: iso(b.madeAt), print: /^[0-9a-f]{16}$/.test(b.print ?? '') ? b.print : '', takeId: isId(b.takeId) ? String(b.takeId) : '', how: isId(b.takeId) ? one(b.how, ['code', 'name', 'clock', 'hand'], 'hand') : '', sure: isId(b.takeId) && (b.sure === true || b.how === 'code' || b.how === 'hand'),
    slateEnd: Math.round(num(b.slateEnd, 360000) * 100) / 100, scene: line(b.scene, 16), who: Array.isArray(b.who) ? names(b.who) : null, place: line(b.place, 160), use: one(b.use, ['in', 'out']), note: line(b.note, LIMITS.note), gone: b.gone === true, changedAt: iso(b.changedAt) || new Date().toISOString() };
}
export function cleanCard(b) {
  if (!isId(b?.id)) return null; const drives = (Array.isArray(b.drives) ? b.drives : []).slice(0, LIMITS.drives).filter((d) => d && isId(d.id)).map((d) => ({ id: String(d.id), name: line(d.name, LIMITS.name), away: Boolean(d.away), at: iso(d.at), check: d.check && iso(d.check.at) ? { at: iso(d.check.at), same: Math.round(num(d.check.same, 1e6)), missing: Math.round(num(d.check.missing, 1e6)), wrong: Math.round(num(d.check.wrong, 1e6)) } : null }));
  return { id: String(b.id), name: line(b.name, 40) || 'Card', cam: one(b.cam, CAMS.map(([k]) => k), 'A'), on: /^\d{4}-\d{2}-\d{2}$/.test(b.on ?? '') ? b.on : '', root: exact(b.root, LIMITS.root).trim(), folder: exact(b.folder, 200), drives, note: line(b.note, LIMITS.note), gone: b.gone === true, changedAt: iso(b.changedAt) || new Date().toISOString() };
}
export const cleanSetup = (b) => ({ fps: RATES.includes(Number(b?.fps)) ? Number(b.fps) : SETUP.fps, size: SIZES.some(([k]) => k === b?.size) ? b.size : SETUP.size });

// --- which take is it --------------------------------------------------------------------------------------------------------------
const flat = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); const keyOf = (t) => `${flat(t.scene)}${flat(t.shot)}`; const at = (v) => Date.parse(v) / 1000; const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
/** "2A-1_T03.WAV" is the third take of 2A-1. Recorders and some cameras write the scene and take into the name or the file. */
function byName(clip, takes) {
  const said = clip.said?.scene ? `${flat(clip.said.scene)}t${Number(clip.said.take) || 0}` : ''; const own = flat(clip.file.replace(/\.[^.]+$/, '').replace(/[_\s-]*(take|tk|t)[_\s-]*0*(\d+)/i, 't$2'));
  return takes.filter((t) => { const k = `${keyOf(t)}t${t.take}`; return said === k || (own.startsWith(k) && !/^\d/.test(own.slice(k.length))); });
}
/**
 * How far a camera's clock is from the slate's. Cameras are rarely set right, so it's worked out from the clips that are already matched, or
 * from the one difference most clips and takes agree on. Null when nothing agrees.
 */
export function clockGap(clips, takes) {
  const timed = clips.filter((c) => c.madeAt); const known = timed.filter((c) => c.takeId).map((c) => { const t = takes.find((x) => x.id === c.takeId); return t && at(c.madeAt) - at(t.at); }).filter((d) => typeof d === 'number'); if (known.length) return mid(known);
  if (timed.length < 3 || takes.length < 3) return null; const all = []; for (const c of timed) for (const t of takes) all.push(at(c.madeAt) - at(t.at)); all.sort((a, b) => a - b); let best = [];
  for (let i = 0, j = 0; i < all.length; i += 1) { while (all[i] - all[j] > 20) j += 1; if (i - j + 1 > best.length) best = all.slice(j, i + 1); }
  return best.length >= Math.max(3, Math.ceil(Math.min(timed.length, takes.length) * 0.6)) ? mid(best) : null;
}
/**
 * Finds the take for every clip on one card. The slate's own code is certain. A name that says the scene and take is as good. The clock is
 * a guess for someone to check. A clip somebody has set by hand is left alone. `codes` is { clipId: what readCode() gave back }.
 */
export function matchCard(card, clips, takes, codes = {}) {
  const live = takes.filter((t) => !t.gone); const roll = (t) => (card.cam === 'sound' ? t.sound : t.rolls?.[card.cam]) ?? ''; const same = live.filter((t) => flat(roll(t)) && flat(roll(t)) === flat(card.name)); const near = same.length ? same : live;
  const out = clips.map((c) => {
    if (c.how === 'hand') return c; const code = codes[c.id]; const t = code && live.find((x) => x.id.replace(/-/g, '') === code.id); if (t) return { ...c, takeId: t.id, how: 'code', sure: true, scene: '' };
    const n = byName(c, near); return n.length === 1 ? { ...c, takeId: n[0].id, how: 'name', sure: true, scene: '' } : c.how === 'clock' && !c.sure ? { ...c, takeId: '', how: '' } : c;
  });
  const used = new Set(out.filter((c) => c.takeId).map((c) => c.takeId)); const gap = clockGap(out, near); if (gap === null) return out; const free = near.filter((t) => !used.has(t.id));
  // The slate is clapped a few seconds into a clip, and some cameras write the time they stopped instead of the time they started.
  const pairs = out.filter((c) => !c.takeId && c.madeAt).flatMap((c) => free.map((t) => ({ c, t, off: Math.abs(at(c.madeAt) - gap - at(t.at)) }))).filter((p) => p.off <= Math.max(30, p.c.secs / 2)).sort((a, b) => a.off - b.off); const got = new Map(); const gone = new Set();
  for (const { c, t } of pairs) if (!got.has(c.id) && !gone.has(t.id)) { got.set(c.id, t.id); gone.add(t.id); }
  return out.map((c) => (got.has(c.id) ? { ...c, takeId: got.get(c.id), how: 'clock', sure: false } : c));
}

// --- a clip with everything known about it -------------------------------------------------------------------------------------------
const two = (n) => String(n).padStart(2, '0'); const stem = (f) => f.replace(/\.[^.]+$/, '');
/** Which scene of the script a slate's scene is: "2A" is scene 2, unless the script has a scene 2A of its own. */
export function sceneOf(all, slated) { const s = String(slated ?? ''); return (all.scenes ?? []).find((x) => x.number === s) ?? (all.scenes ?? []).find((x) => x.number === s.replace(/[A-Z]$/i, '')) ?? null; }
/** Every clip with its take, scene, people, place and new name, in the order it was shot. */
export function wholeClips(all) {
  const takes = new Map((all.takes ?? []).map((t) => [t.id, t])); const cards = new Map(all.cards.filter((c) => !c.gone).map((c) => [c.id, c])); const seen = new Map();
  return all.clips.filter((c) => !c.gone && cards.has(c.card)).sort((a, b) => ((a.madeAt || '') < (b.madeAt || '') ? -1 : (a.madeAt || '') > (b.madeAt || '') ? 1 : a.path < b.path ? -1 : 1)).map((c) => {
    const card = cards.get(c.card); const t = takes.get(c.takeId) ?? null; const s = sceneOf(all, t ? t.scene : c.scene); const cam = c.kind === 'sound' ? 'SOUND' : card.cam === 'other' || card.cam === 'sound' ? '' : card.cam;
    let name = t ? [nameOf(t), `T${two(t.take)}`, cam].filter(Boolean).join('_') : c.scene ? [c.scene, stem(c.file)].join('_') : ''; if (t) { const n = (seen.get(name) ?? 0) + 1; seen.set(name, n); if (n > 1) name = `${name}_${n}`; }
    const heading = s ? placeOf(s) : ''; return { ...c, cardOf: card, cam, t, scene: s?.number ?? (t ? t.scene : c.scene), slated: t ? nameOf(t) : '', take: t?.take ?? 0, who: c.who ?? t?.who ?? [], mark: t?.mark ?? '', takeNote: t?.note ?? '', place: c.place || all.places?.[s?.number] || heading, name };
  });
}
/** Seconds of a clip that are the scene: from just after the slate to the end. */
export const startOf = (c) => (c.slateEnd > 0 && c.slateEnd + 1 < c.secs ? c.slateEnd + 1 : 0);
export const playsFor = (c) => Math.max(0, c.secs - startOf(c));

/** Why a take isn't used, in a few words, or '' when it's solid. Only what's plainly wrong: whether it's any good is for a person to say. */
export function whyOut(c, list) {
  if (c.mark === 'no') return c.takeNote ? `Marked no good: ${c.takeNote}` : 'Marked no good on set'; if (c.secs > 0 && playsFor(c) < 2) return 'Only a moment long';
  const same = list.filter((x) => x.kind === 'video' && x.id !== c.id && x.slated && x.slated === c.slated && x.cam === c.cam && x.secs > 0 && x.mark !== 'no'); const usual = same.length ? mid(same.map(playsFor)) : 0; if (c.secs > 0 && usual >= 6 && playsFor(c) < usual * 0.35) return `Cut short: ${Math.round(playsFor(c))} seconds, and the others run about ${Math.round(usual)}`;
  if (c.audio === 0 && !list.some((x) => x.kind === 'sound' && x.takeId && x.takeId === c.takeId)) return 'No sound on it'; return '';
}
/**
 * The first cut: every solid take in the order of the script, shot by shot. What's left out says why and stays on the drive and in the list.
 * Clips nobody could place wait on their own. A person's yes or no always wins.
 */
export function assemblyOf(all) {
  const list = wholeClips(all); const video = list.filter((c) => c.kind === 'video'); const order = new Map((all.scenes ?? []).filter((s) => !isOmitted(s)).map((s, i) => [s.number, i])); const shots = new Map((all.shots ?? []).map((code, i) => [code, i]));
  const placed = video.filter((c) => c.scene).map((c) => ({ ...c, why: c.use === 'in' ? '' : c.use === 'out' ? 'You left it out' : whyOut(c, list) })); const rank = (m, k) => m.get(k) ?? 1e6;
  const by = (a, b) => rank(order, a.scene) - rank(order, b.scene) || String(a.scene).localeCompare(String(b.scene), 'en', { numeric: true }) || rank(shots, a.slated) - rank(shots, b.slated) || a.slated.localeCompare(b.slated, 'en', { numeric: true }) || a.take - b.take || a.cam.localeCompare(b.cam) || a.path.localeCompare(b.path); placed.sort(by);
  const cut = placed.filter((c) => !c.why).map((c) => ({ ...c, from: startOf(c), to: c.secs })); return { list, cut, out: placed.filter((c) => c.why), loose: video.filter((c) => !c.scene), sound: list.filter((c) => c.kind === 'sound'), secs: cut.reduce((n, c) => n + (c.to - c.from), 0), missing: [...order.keys()].filter((n) => !cut.some((c) => c.scene === n)) };
}

// --- copies --------------------------------------------------------------------------------------------------------------------------
/** A quick check of a copy against its card: every file is there, is as big, and starts and ends the same way. `files` is [{ path, bytes, print }]. */
export function compareCopy(clips, files) {
  const by = new Map(); for (const f of files) { const k = f.path.split(/[\\/]/).pop().toLowerCase(); by.set(k, [...(by.get(k) ?? []), f]); } const missing = []; const wrong = []; let same = 0;
  for (const c of clips) { const f = by.get(c.file.toLowerCase()) ?? []; if (!f.length) missing.push(c.file); else if (f.some((x) => x.bytes === c.bytes && (!x.print || !c.print || x.print === c.print))) same += 1; else wrong.push(c.file); } return { same, missing, wrong };
}
export const goodCopy = (d) => Boolean(d.check && !d.check.missing && !d.check.wrong && d.check.same);
/** Where a card's copies stand: how many there are, how many were checked, and whether the card can be used again. */
export function copiesOf(card) { const checked = card.drives.filter(goodCopy).length; const bad = card.drives.some((d) => d.check && !goodCopy(d)); return { copies: card.drives.length, checked, bad, away: card.drives.some((d) => d.away), safe: checked >= 2 }; }

// --- worth a look before the edit ------------------------------------------------------------------------------------------------------
const close = (a, b) => Math.abs(a - b) < 0.02; const many = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;
/** What would trip up the edit, in plain words: DaVinci fixes a project's frame rate at the first clip, so it's worth getting right here. */
export function worthALook(all, setup = SETUP) {
  const list = wholeClips(all); const out = []; const video = list.filter((c) => c.kind === 'video'); const odd = video.filter((c) => c.fps && !close(c.fps, setup.fps)); if (odd.length) out.push({ id: 'fps', ids: odd.map((c) => c.id), say: `${many(odd.length, 'clip')} ${odd.length === 1 ? 'was' : 'were'} shot at ${[...new Set(odd.map((c) => rateWord(c.fps)))].join(' and ')} frames a second, and the project is ${rateWord(setup.fps)}.` });
  const hz = list.filter((c) => c.hz && c.hz !== 48000); if (hz.length) out.push({ id: 'hz', ids: hz.map((c) => c.id), say: `${many(hz.length, 'file')} ${hz.length === 1 ? 'has' : 'have'} sound at ${[...new Set(hz.map((c) => `${c.hz / 1000} kHz`))].join(' and ')}. Film sound is 48 kHz.` });
  const [w] = setup.size.split('x').map(Number); const small = video.filter((c) => c.w && Math.max(c.w, c.h) < w * 0.98 && Math.min(c.w, c.h) < 2000); if (small.length) out.push({ id: 'size', ids: small.map((c) => c.id), say: `${many(small.length, 'clip')} ${small.length === 1 ? 'is' : 'are'} smaller than the project, so ${small.length === 1 ? 'it' : 'they'} will look softer.` });
  return out;
}
export const rateWord = (n) => String(Math.round(n * 1000) / 1000);
/** The frame rate most of the footage has, for a film nobody has set yet. */
export function usualRate(clips) { const n = new Map(); for (const c of clips) { const r = RATES.find((x) => close(x, c.fps)); if (r) n.set(r, (n.get(r) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? SETUP.fps; }
/** Who could be in a clip: the ones it has, then everybody else in its scene, each once, by character and actor. */
export function whoCould(has, scene, cast = []) { const said = [...new Set(has)]; const heard = said.map((w) => w.toLowerCase()); const rest = (scene?.characters ?? []).map((ch) => ({ ch, name: cast.find((p) => (p.character ?? '').toLowerCase() === ch.toLowerCase())?.name ?? '' })).filter(({ ch, name }) => !heard.some((w) => w === ch.toLowerCase() || w.startsWith(`${ch.toLowerCase()} (`) || (name && w.includes(name.toLowerCase())))); return [...said, ...rest.map(({ ch, name }) => (name ? `${ch} (${name})` : ch))]; }
