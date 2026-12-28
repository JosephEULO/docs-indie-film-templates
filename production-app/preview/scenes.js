// Script & Breakdown and Shot List in the React Native preview: a draft, tags, setups and shots stay as you leave them while the page is
// open. Same rules as the server: a new draft keeps tags on scenes with the same number, setups run A to K, and codes count up.
export function makeScenes({ rec, ok, copy }) {
  let n = 0; const no = (error) => ok({ error }, 400); const LETTERS = 'ABCDEFGHIJK';
  const all = (end) => Object.keys(rec).filter((k) => /^\/api\/projects\/[^/]+\/\w+$/.test(k) && k.endsWith(end)).map((k) => rec[k]);
  const scene = (id) => all('/script').flatMap((r) => r.scenes).find((s) => s.id === id);
  const setup = (id) => all('/shots').flatMap((r) => r.setups).find((s) => s.id === id); const shotIn = (id) => all('/shots').flatMap((r) => r.setups).find((s) => s.shots.some((h) => h.id === id));
  return function answer(method, path, b) {
    let m = /^\/api\/projects\/([^/]+)\/(script|setups)$/.exec(path);
    if (m && method === 'POST' && m[2] === 'script') {
      const key = `/api/projects/${m[1]}/script`; const old = rec[key].scenes;
      const scenes = b.scenes.map((s, i) => { const kept = (old.find((o) => o.number === s.number)?.items ?? []).map((t) => ({ ...t, id: `t${++n}` })); const has = new Set(kept.filter((t) => t.category === 'cast').map((t) => t.label.toLowerCase()));
        return { ...s, id: `sc${++n}`, position: i, int_ext: s.intExt, time_of_day: s.timeOfDay, items: [...kept, ...s.characters.filter((x) => !has.has(x.toLowerCase())).map((label) => ({ id: `t${++n}`, category: 'cast', label }))] }; });
      rec[key] = { script: { filename: b.filename, format: b.format, scene_count: scenes.length, page_count: b.pageCount, warnings: b.warnings || [] }, scenes }; return ok({ ok: true, scenes: scenes.length });
    }
    if (m && method === 'POST') {
      const list = rec[`/api/projects/${m[1]}/shots`].setups; const day = b.dayId || null; const used = list.filter((s) => (s.day_id || null) === day).map((s) => s.letter); const letter = [...LETTERS].find((l) => !used.includes(l));
      if (!letter) return no('This day already uses setups A to K.');
      const id = `set${++n}`; list.push({ id, day_id: day, letter, scene_number: '', description: '', rig: '', est_minutes: 0, shots: [] }); return ok({ id, letter });
    }
    m = /^\/api\/scenes\/([^/]+)\/items$/.exec(path);
    if (m && method === 'POST') { const s = scene(m[1]); if (!s) return null; const id = `t${++n}`; s.items.push({ id, category: b.category, label: b.label.trim() }); return ok({ id }); }
    m = /^\/api\/breakdown\/([^/]+)$/.exec(path);
    if (m && method === 'DELETE') { for (const s of all('/script').flatMap((r) => r.scenes)) s.items = s.items.filter((i) => String(i.id) !== m[1]); return ok({ ok: true }); }
    m = /^\/api\/setups\/([^/]+)(\/shots)?$/.exec(path);
    if (m) {
      const s = setup(m[1]); if (!s) return no('That setup doesn\'t exist.');
      if (m[2]) { const at = Math.max(0, ...s.shots.map((x) => Math.max(x.position, Number(/-(\d+)$/.exec(x.code)?.[1]) || 0))) + 1; const h = { id: `sh${++n}`, group_kind: b.groupKind, code: `${s.scene_number || ''}${s.letter}-${at}`, description: b.description, size: b.size, lens: b.lens, cameras: b.cameras, movement: b.movement, done: false, position: at }; s.shots.push(h); return ok({ id: h.id, code: h.code }); }
      if (method === 'DELETE') { for (const r of all('/shots')) r.setups = r.setups.filter((x) => x !== s); return ok({ ok: true }); }
      const scene = b.sceneNumber ?? s.scene_number; if (scene !== s.scene_number) for (const h of s.shots) if (!h.done) h.code = `${scene}${s.letter}${h.code.slice(h.code.indexOf('-'))}`;   // a shot is named after its scene, unless it's already on a slate
      Object.assign(s, { scene_number: b.sceneNumber, description: b.description, rig: b.rig, est_minutes: Math.max(0, Math.round(Number(b.estMinutes) || 0)) }); return ok({ ok: true });
    }
    m = /^\/api\/shots\/([^/]+)$/.exec(path);
    if (m) {
      const s = shotIn(m[1]); const h = s?.shots.find((x) => x.id === m[1]); if (!h) return no('That shot doesn\'t exist.');
      if (method === 'DELETE') { s.shots = s.shots.filter((x) => x !== h); return ok({ ok: true }); }
      const { groupKind, ...rest } = copy(b); Object.assign(h, rest, groupKind ? { group_kind: groupKind } : {}); return ok({ ok: true });
    }
    return null;
  };
}
