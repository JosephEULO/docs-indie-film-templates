// Script & Breakdown and Shot List: the words and small rules both screens share. Same categories, groups and letters as the server.
export const CATS = [['cast', 'Cast'], ['extras', 'Extras'], ['props', 'Props'], ['wardrobe', 'Wardrobe'], ['vehicle', 'Vehicles'], ['sfx', 'Special effects'], ['sound', 'Sound'], ['makeup', 'Makeup'], ['stunts', 'Stunts'], ['set', 'Set dressing']];

/** Page length the way a script supervisor writes it: whole pages and eighths. */
export const pagesOf = (e = 0) => { const p = Math.floor(e / 8); const r = e % 8; return p && r ? `${p} ${r}/8` : p ? `${p}` : `${r}/8`; };
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const draftLine = (script, scenes) => { const e = scenes.reduce((n, s) => n + (s.eighths || 0), 0); return `${many(scenes.length, 'scene')}, ${pagesOf(e)} ${e > 8 ? 'pages' : 'page'}`; };

/** The colours of a strip board: inside or outside, day or night. Anything between, like dusk, gets its own. */
export function stripOf({ int_ext: where = '', time_of_day: when = '' }) {
  const out = /ext/i.test(where) && !/int/i.test(where); const night = /night|midnight|evening/i.test(when); const daytime = /\b(day|morning|afternoon|noon)\b/i.test(when);
  return night ? (out ? '#5c8f62' : '#5b83b8') : daytime ? (out ? '#d9b648' : '#e9e3d4') : '#c07f8d';
}
/** What a scene needs, under its categories, leaving out the empty ones. */
export const needsOf = (scene) => CATS.map(([id, label]) => ({ id, label, items: scene.items.filter((i) => i.category === id) })).filter((g) => g.items.length);

/** A scene's page in parts, so a character's name and lines can sit where they do in a screenplay. */
export function pageOf(body = '') {
  const parts = body.split(/\n\s*\n/).map((b) => b.replace(/^\n+|\s+$/g, '')).filter(Boolean);
  return parts.map((text, i) => {
    const [first, ...rest] = text.split('\n'); const caps = /[A-Z]/.test(first) && first === first.toUpperCase();
    if (i === 0 && /^\s*\.?(INT|EXT|EST|I\/E)\b/i.test(first)) return { kind: 'heading', text };
    return caps && rest.length ? { kind: 'speech', who: first.trim(), text: rest.map((l) => l.trim()).join('\n') } : { kind: 'action', text };
  });
}

export const LETTERS = 'ABCDEFGHIJK'.split('');
export const GROUPS = [['abc', 'A/B/C cameras rolling together'], ['ots', 'Over the shoulder (OTS)'], ['icu', 'Close-ups (ICU)'], ['single', 'Singles']];
export const SIZES = ['WS', 'MWS', 'MS', 'MCU', 'CU', 'ECU', 'Insert', 'OTS', 'POV', '2-shot'];
export const grouped = (shots) => GROUPS.map(([id, label]) => ({ id, label, shots: shots.filter((s) => s.group_kind === id) })).filter((g) => g.shots.length);
export const setupName = (s) => [s.scene_number && `Scene ${s.scene_number}`, s.description].filter(Boolean).join(': ') || 'Not described yet';
export const setupLine = (s) => [s.rig, s.est_minutes ? `${s.est_minutes} minutes` : '', s.shots.length ? `${s.shots.filter((x) => x.done).length} of ${many(s.shots.length, 'shot')} done` : 'no shots yet'].filter(Boolean).join(', ').replace(/^n/, 'N');

/** Two cameras or more always means they roll together, and one camera never does. */
export function withCamera({ cameras, groupKind }, cam) {
  const next = cameras.includes(cam) ? cameras.filter((x) => x !== cam) : [...cameras, cam].sort(); const on = next.length ? next : ['A'];
  return { cameras: on, groupKind: on.length > 1 ? 'abc' : groupKind === 'abc' ? 'single' : groupKind };
}
export const withGroup = ({ cameras }, groupKind) => ({ groupKind, cameras: groupKind === 'abc' ? (cameras.length > 1 ? cameras : ['A', 'B']) : cameras.slice(0, 1) });
