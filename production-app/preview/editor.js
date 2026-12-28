// The Script Editor's sample server: the rules the real one keeps for saves, versions, comments, colored revisions and locked scene
// numbers, held in memory. A page load starts it over.
import * as SP from '../web/src/lib/screenplay.js';
import { isShut, SHUT } from '../web/src/lib/review.js';
import { lengthsOf } from '../web/src/lib/storyScript.js';
import { makeRegistry } from './registry.js';
import { makeReviews } from './review.js';

export function makeScripts({ rec, ok, copy, safety }) {
  const docs = new Map(); let n = 100; const now = () => new Date().toISOString(); const me = () => rec['/api/me']?.user ?? { id: 'me', name: 'Sam Rivera' };
  for (const k of Object.keys(rec)) { const m = /^\/api\/editor\/([^/]+)$/.exec(k); if (m) { const r = copy(rec[k]); docs.set(m[1], { ...r.doc, comments: r.comments, versions: (rec[`${k}/versions`]?.versions ?? []).map((v) => ({ ...copy(v), content: copy(r.doc.content) })), project: Object.keys(rec).find((p) => p.endsWith('/editor') && rec[p].docs.some((d) => d.id === m[1]))?.split('/')[3] }); } }
  if (safety) { safety.comments = () => [...docs.values()].flatMap((d) => d.comments); const d = [...docs.values()].find((x) => x.title === 'Static Bloom'); const e = d?.content.elements.filter((x) => x.type === 'action')[1]; if (e) d.comments.push({ id: ++n, element_id: e.id, parent_id: null, body: 'Can we shoot this from the hallway? The kitchen is too tight for two cameras.', quote: SP.displayText(e).slice(0, 160), created_at: new Date(Date.now() - 26 * 36e5).toISOString(), resolved_at: null, resolved_by_name: null, ...safety.line }); }
  const shown = (list) => (safety ? safety.hide(list) : list);
  // The sample was recorded before beats could have pages, so the script's scenes are tied to the sample story's first beats here.
  const at = ['s1', 's2', 's3', 's4']; for (const d of docs.values()) if (d.title === 'Static Bloom') d.content.elements.filter((e) => e.type === 'scene').forEach((e, i) => { if (at[i]) e.beat = at[i]; });
  const head = ({ content, comments, versions, project, gone, writer, lockedByName, ...d }) => ({ ...d, lockedAt: d.lockedAt ?? null }); // eslint-disable-line no-unused-vars
  const isOn = (project, id) => Boolean(rec[`/api/projects/${project}`]?.modules.find((x) => x.id === id)?.on);
  const revOf = (d) => (d.revision.active ? d.revision.current : null);
  const write = (d, content) => { const o = SP.outline(content.elements, d.scenesLocked); Object.assign(d, { content, version: d.version + 1, pageCount: o.pageCount, sceneCount: o.scenes.filter((s) => !s.omitted).length, size: JSON.stringify(content).length, updatedAt: now(), updatedByName: me().name }); };
  const keep = (d, label, kind) => d.versions.unshift({ id: ++n, version: d.version, label, kind, size: d.size, created_at: now(), created_by_name: me().name, content: copy(d.content) });
  const bare = (e, ...keys) => { const c = { ...e }; keys.forEach((k) => delete c[k]); return c; };

  const registry = makeRegistry({ rec, ok, docs, isOn, me }); const reviews = makeReviews({ rec, ok, copy, docs, isOn, write, keep, me }); const shut = () => ok({ error: SHUT, code: 'script_locked' }, 423);
  const closed = (d) => { const at = d.revision.sets.length - 1; return d.revision.sets.map((x, i) => (i === at && !x.finishedAt ? { ...x, finishedAt: now() } : x)); };

  const go = (method, path, b) => {
    const asked = reviews(method, path, b) ?? registry(method, path, b); if (asked) return asked;
    let m = /^\/api\/projects\/([^/]+)\/editor$/.exec(path);
    if (m) {
      const list = rec[path]; if (!list) return null;
      if (method === 'GET') { const sc = rec[`/api/projects/${m[1]}/script`]?.scenes ?? []; return ok({ ...list, docs: [...docs.values()].filter((d) => d.project === m[1] && !d.gone).sort((x, y) => (x.updatedAt < y.updatedAt ? 1 : -1)).map(head), scriptScenes: sc.filter((s) => s.body).length }); }
      const content = SP.cleanDoc(b.content || SP.blankDoc(b.title)); content.elements = SP.numberScenes(content.elements.filter((e) => !e.omitted).map((e) => bare(e, 'revision')), false); if (!content.titlePage.title) content.titlePage.title = b.title;
      const d = { id: `script-${++n}`, title: b.title, version: 0, scenesLocked: false, revision: { active: false, sets: [], current: null }, createdAt: now(), comments: [], versions: [], project: m[1] };
      write(d, content); keep(d, b.source === 'import' ? `Imported from ${b.filename || 'a file'}` : b.source === 'breakdown' ? 'Started from Script & Breakdown' : 'Started', 'created'); docs.set(d.id, d); return ok({ id: d.id, version: 1 });
    }
    m = /^\/api\/editor\/versions\/(\d+)(\/restore)?$/.exec(path);
    if (m) {
      const d = [...docs.values()].find((x) => x.versions.some((v) => String(v.id) === m[1])); const v = d?.versions.find((x) => String(x.id) === m[1]); if (!v) return ok({ error: 'That version does not exist.' }, 404);
      if (!m[2]) return ok({ version: v }); if (isShut(d)) return shut(); keep(d, `Before restoring "${v.label}"`, 'restore'); const back = copy(v.content); if (d.lockedAt) back.elements = SP.markRevisions(d.content.elements, SP.numberScenes(SP.keepOmitted(d.content.elements, back.elements), true), revOf(d)); write(d, back); return ok({ ok: true, version: d.version });
    }
    m = /^\/api\/editor\/comments\/(\d+)$/.exec(path);
    if (m) {
      const d = [...docs.values()].find((x) => x.comments.some((k) => String(k.id) === m[1])); const k = d?.comments.find((x) => String(x.id) === m[1]); if (!k) return ok({ error: 'That comment is gone.' }, 404);
      if (method === 'DELETE') d.comments = d.comments.filter((x) => x.id !== k.id && x.parent_id !== k.id); else Object.assign(d.comments.find((x) => x.id === (k.parent_id || k.id)), { resolved_at: b.resolved ? now() : null, resolved_by_name: b.resolved ? me().name : null }); return ok({ ok: true });
    }
    m = /^\/api\/editor\/([^/]+)(?:\/(versions|comments|revisions|lock|presence))?$/.exec(path); const d = m && docs.get(m[1]); if (!d) return null; const part = m[2];
    if (part === 'presence') return ok({ others: [], version: d.version, updatedByName: d.updatedByName, updatedAt: d.updatedAt, scenesLocked: d.scenesLocked, lockedAt: d.lockedAt ?? null, revision: d.revision });
    if (part === 'versions') { if (method === 'GET') return ok({ versions: d.versions.map((v) => bare(v, 'content')), current: d.version }); keep(d, b.label || `Saved version ${d.version}`, 'manual'); return ok({ ok: true }); }
    if (part === 'comments') {
      if (method === 'GET') return ok({ comments: shown(d.comments) }); const up = b.parentId && d.comments.find((k) => k.id === b.parentId);
      const k = { id: ++n, element_id: up ? up.element_id : b.elementId, parent_id: up ? up.id : null, body: b.body.trim(), quote: b.quote || '', created_at: now(), resolved_at: null, author_id: me().id, author_name: me().name, resolved_by_name: null }; d.comments.push(k); return ok({ comment: k });
    }
    if (part === 'revisions') {
      if (method === 'DELETE') { if (d.lockedAt && d.revision.active) keep(d, `${d.revision.current} pages`, 'revision'); d.revision = { sets: d.lockedAt ? closed(d) : d.revision.sets, active: false, current: null }; return ok({ ok: true }); }
      const name = (!d.lockedAt && b.name) || SP.nextRevisionName(d.revision.sets); keep(d, `Before ${name} revisions`, 'revision'); d.revision = { active: true, sets: [...(d.lockedAt ? closed(d) : d.revision.sets), { name, startedAt: now(), startedBy: me().name }], current: name };
      if (b.clearMarks) write(d, { ...d.content, elements: d.content.elements.map((e) => bare(e, 'revision')) }); return ok({ ok: true, name, version: d.version, revision: d.revision });
    }
    if (part === 'lock') { if (d.lockedAt) return ok({ error: 'The script is locked, so its scene numbers stay as they are.', code: 'script_locked' }, 409); keep(d, b.locked ? 'Before locking scene numbers' : 'Before unlocking scene numbers', 'lock'); d.scenesLocked = b.locked; write(d, { ...d.content, elements: SP.numberScenes(b.locked ? d.content.elements : d.content.elements.filter((e) => !e.omitted), false) }); return ok({ ok: true, version: d.version, scenesLocked: b.locked }); }
    if (method === 'GET') return ok({ doc: { ...head(d), content: d.content }, comments: shown(d.comments), presence: [], role: 'owner', asAdmin: false, scriptOn: true, beatsOn: isOn(d.project, 'beat_script') });
    if (method === 'DELETE') { d.gone = true; return ok({ ok: true }); }
    if (method === 'PATCH') { d.title = b.title; return ok({ ok: true, title: b.title }); }
    if (isShut(d)) return shut();
    if (b.baseVersion !== d.version) return ok({ error: 'Someone else saved this script since you opened it.', code: 'conflict', latest: { ...head(d), content: d.content } }, 409);
    const next = SP.cleanDoc(b.content); const had = new Map(d.content.elements.filter((e) => e.type === 'scene' && e.sceneNumber).map((e) => [e.id, e.sceneNumber])); const sent = b.content.elements.map((e) => e.id).join();
    next.elements = d.scenesLocked ? SP.keepOmitted(d.content.elements, next.elements.map((e) => (e.type === 'scene' && had.has(e.id) ? { ...e, sceneNumber: had.get(e.id) } : e.type === 'scene' && !e.omitted ? bare(e, 'sceneNumber') : e))) : next.elements.filter((e) => !e.omitted);
    next.elements = SP.markRevisions(d.content.elements, SP.numberScenes(next.elements, d.scenesLocked), revOf(d)); write(d, next);
    return ok({ version: d.version, updatedAt: d.updatedAt, marks: next.elements.filter((e) => e.sceneNumber || e.revision).map((e) => [e.id, e.sceneNumber || '', e.revision || '']), snapshot: false, ...(next.elements.map((e) => e.id).join() !== sent ? { content: next } : {}) });
  };
  go.held = (project) => [...docs.values()].filter((d) => d.project === project && !d.gone).map((d) => ({ id: d.id, title: d.title, beats: [...lengthsOf(d.content.elements)].map(([id, eighths]) => ({ id, eighths })) }));
  return go;
}
