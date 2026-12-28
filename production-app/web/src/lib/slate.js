// The slate (module 'slate'), shared by the server, the app and the preview. A shot already has its name from the shot list ("2A-1"), so on
// set only the take number moves. Takes are made on the device, with or without a signal, and the newest word on each one wins.
export const LIMITS = { takes: 500, who: 20, name: 80, note: 300 };
export const MARKS = [['good', 'Good take'], ['no', 'No good']];
const line = (v, max = LIMITS.name) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const iso = (v) => { const t = Date.parse(v ?? ''); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
/** "2A-1" is scene 2, setup A, shot 1: on a slate that's scene "2A", shot "1". */
export const partsOf = (code) => { const m = /^(.*)-(\d+)$/.exec(String(code ?? '')); return m ? { scene: m[1], shot: m[2] } : { scene: String(code ?? ''), shot: '' }; };
export const nameOf = (t) => (t.shot ? `${t.scene}-${t.shot}` : t.scene);
/** One take, as it's saved, or null when it isn't one. */
export function cleanTake(t) {
  const id = String(t?.id ?? ''); const at = iso(t?.at); if (!/^[a-z0-9-]{8,60}$/i.test(id) || !at) return null; const take = Math.round(Number(t.take)); if (!(take >= 1 && take <= 999)) return null;
  return { id, shotId: line(t.shotId, 60), scene: line(t.scene, 16), shot: line(t.shot, 8), take, rolls: Object.fromEntries(['A', 'B', 'C'].filter((c) => line(t.rolls?.[c], 12)).map((c) => [c, line(t.rolls[c], 12)])), sound: line(t.sound, 12), who: [...new Set((Array.isArray(t.who) ? t.who : []).map((w) => line(w)).filter(Boolean))].slice(0, LIMITS.who),
    mark: MARKS.some(([k]) => k === t.mark) ? t.mark : '', note: line(t.note, LIMITS.note), day: line(t.day, 60), at, gone: Boolean(t.gone), changedAt: iso(t.changedAt) || at };
}
/** Two copies of the takes put together: every take once, the one changed last. */
export function mergeTakes(a, b) { const out = new Map(a.map((t) => [t.id, t])); for (const t of b) { const had = out.get(t.id); if (!had || t.changedAt > had.changedAt) out.set(t.id, t); } return [...out.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0)); }
export const standing = (takes) => takes.filter((t) => !t.gone);
export const takesOf = (takes, { scene, shot }) => standing(takes).filter((t) => t.scene === scene && t.shot === shot).sort((a, b) => a.take - b.take);
/** The next number for this shot. A take that was taken back gives its number up. */
export const nextTake = (takes, at) => Math.max(0, ...takesOf(takes, at).map((t) => t.take)) + 1;
/** "A001" to "A002": the number at the end goes up and keeps its zeros. */
export const nextRoll = (roll) => { const m = /^(.*?)(\d+)$/.exec(roll ?? ''); return m ? `${m[1]}${String(Number(m[2]) + 1).padStart(m[2].length, '0')}` : roll ? `${roll}1` : ''; };
export const firstRoll = (cam) => `${cam}001`;
/** What the cameras are on now: the last roll slated for each one. */
export const rollsNow = (takes) => { const out = {}; for (const t of standing(takes)) for (const [c, r] of Object.entries(t.rolls)) out[c] = r; return out; };
/** The recorder's roll, from the last take that had one. */
export const soundNow = (takes) => standing(takes).findLast((t) => t.sound && t.sound !== 'No sound')?.sound ?? '';

/** The code on the slate. It holds the take itself, so a clip can be named from its first frame without asking the app. */
export const codeFor = (t) => ['IFC1', t.id.replace(/-/g, ''), t.scene, t.shot, t.take, Object.values(t.rolls).join('+')].map((x) => String(x).replace(/\|/g, '')).join('|');
export function readCode(text) { const p = String(text ?? '').split('|'); return p.length === 6 && p[0] === 'IFC1' && Number(p[4]) >= 1 ? { id: p[1], scene: p[2], shot: p[3], take: Number(p[4]), rolls: Object.fromEntries(p[5].split('+').filter(Boolean).map((r) => [/^[A-C]/.exec(r)?.[0] ?? 'A', r])) } : null; }

/** Who's likely in the shot: the ones its description names, or everybody in the scene when it names nobody. `cast` is [{ name, character }]. */
export function whoIn(shot, scene, cast) {
  const all = (scene?.characters ?? []).map((c) => ({ character: c, name: cast.find((p) => (p.character ?? '').toLowerCase() === c.toLowerCase())?.name ?? '' })); const text = String(shot?.description ?? '').toLowerCase();
  const named = all.filter((c) => [c.character, ...c.character.split(/\s+/)].some((w) => w.length > 2 && new RegExp(`\\b${w.toLowerCase().replace(/[^a-z0-9 ]/g, '.')}\\b`).test(text)));
  return (named.length ? named : /insert|no one|empty|establishing/.test(text) ? [] : all).map((c) => (c.name ? `${c.character} (${c.name})` : c.character));
}
/** One day's numbers, for the production report. */
export function dayCount(takes, day) { const t = standing(takes).filter((x) => x.day === day); const rolls = {}; for (const x of t) for (const [c, r] of Object.entries(x.rolls)) (rolls[c] ??= new Set()).add(r); return { takes: t.length, shots: new Set(t.map(nameOf)).size, good: t.filter((x) => x.mark === 'good').length, rolls: Object.fromEntries(Object.entries(rolls).map(([c, s]) => [c, [...s]])), sound: [...new Set(t.map((x) => x.sound).filter(Boolean))] }; }
const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+@-]/.test(s) ? `"${(/^[=+@-]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s; };
/** Every take as a spreadsheet for whoever edits. */
export const takesCsv = (takes) => [['Scene', 'Shot', 'Take', 'Good', 'Camera rolls', 'Sound', 'In it', 'Note', 'Date', 'Slated at'], ...standing(takes).map((t) => [t.scene, t.shot, t.take, t.mark === 'good' ? 'Yes' : t.mark === 'no' ? 'No' : '', Object.values(t.rolls).join(' '), t.sound, t.who.join('; '), t.note, t.at.slice(0, 10), t.at])].map((r) => r.map(cell).join(',')).join('\r\n');
