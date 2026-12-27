// Breaking a script down with AI (module 'ai_breakdown'), shared by the server, the app and the preview: what it looks for, the shape its
// answer comes in, and what's kept of it. Nothing it finds is a tag until someone says yes.
export const KINDS = {
  cast: 'a character who speaks or is named', extras: 'people in the background, with how many when the page says so', props: 'a thing somebody handles, or that the story needs',
  wardrobe: 'clothes the page calls for, or that something happens to', vehicle: 'anything driven, ridden, flown or sailed', sfx: 'an effect made on the set: rain, smoke, fire, breakaway glass, blood',
  sound: 'a sound somebody on screen reacts to, or music that plays in the scene', makeup: 'wounds, ageing, wet hair, a wig, anything beyond an everyday look', stunts: 'falls, fights, driving at speed, anything with a real chance of getting hurt',
  set: 'something the place has to have in it that nobody picks up',
};
const str = { type: 'string' }; const obj = (properties, more = {}) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false, ...more });
export const FOUND = obj({
  scenes: { type: 'array', items: obj({
    scene: { ...str, description: 'The scene\'s number exactly as it\'s given.' },
    items: { type: 'array', items: obj({ kind: { type: 'string', enum: Object.keys(KINDS) }, name: { ...str, description: 'The thing in a few words, like "Matchbook" or "Wet raincoat".' }, have: { ...str, description: 'When the studio already has it: its name exactly as it stands on the studio\'s list. Otherwise empty.' } }) },
    flags: { type: 'array', items: obj({ what: { ...str, description: 'The hard thing, in a few words.' }, why: { ...str, description: 'One sentence on why it\'s hard to get for a small film.' }, instead: { ...str, description: 'One way to keep what the scene is about without it.' } }), description: 'Often empty.' },
  }) },
});
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const rows = (v, max) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object').slice(0, max);
export const sameThing = (kind, name) => `${kind}|${name.toLowerCase()}`;

/** What it found, by scene number, or null when the answer isn't one. `skip` holds what each scene has already (see sameThing), and `list` the names of what the studio has. */
export function cleanFound(raw, numbers, { skip = new Map(), list = [] } = {}) {
  if (!raw || !Array.isArray(raw.scenes)) return null; const real = new Map(numbers.map((n) => [String(n).toUpperCase(), n])); const own = new Map(list.map((n) => [n.toLowerCase(), n])); const out = new Map();
  for (const s of rows(raw.scenes, numbers.length * 2)) {
    const n = real.get(text(s.scene, 24).replace(/^scene\s*/i, '').replace(/\.$/, '').toUpperCase()); if (n === undefined || out.has(n)) continue; const had = new Set(skip.get(n));
    const items = rows(s.items, 60).map((i) => ({ kind: i.kind, name: text(i.name, 80), have: own.get(text(i.have, 200).toLowerCase()) ?? '' })).filter((i) => { const k = sameThing(i.kind, i.name); if (!Object.hasOwn(KINDS, i.kind) || !i.name || had.has(k)) return false; had.add(k); return true; });
    const flags = rows(s.flags, 6).map((f) => ({ what: text(f.what, 80), why: text(f.why, 400), instead: text(f.instead, 600) })).filter((f) => { const k = sameThing('flag', f.what); if (!f.what || !f.why || had.has(k)) return false; had.add(k); return true; });
    out.set(n, { items, flags });
  }
  return out;
}
/** How many scenes go in one question: enough to be quick, few enough that the answer always fits. */
export function nextBatch(scenes, { most = 12, letters = 24000 } = {}) { const out = []; let n = 0; for (const s of scenes) { const long = Math.min(20000, (s.body ?? '').length); if (out.length && (out.length >= most || n + long > letters)) break; out.push(s); n += long; } return out; }

/** Everything the film needs, a kind at a time, each thing with the scenes it's in. Places come from the headings. */
export function byKind(scenes, labels) {
  const gather = (pairs) => { const by = new Map(); for (const [name, s] of pairs) { const k = name.toLowerCase(); if (!by.has(k)) by.set(k, { name, scenes: [] }); const row = by.get(k); if (!row.scenes.includes(s)) row.scenes.push(s); } return [...by.values()].sort((a, b) => b.scenes.length - a.scenes.length || a.name.localeCompare(b.name)); };
  return [['place', 'Places', gather(scenes.filter((s) => s.location).map((s) => [s.location, s]))], ...labels.map(([id, label]) => [id, label, gather(scenes.flatMap((s) => s.items.filter((i) => i.category === id).map((i) => [i.label, s])))])].filter(([, , list]) => list.length).map(([id, label, list]) => ({ id, label, list }));
}
