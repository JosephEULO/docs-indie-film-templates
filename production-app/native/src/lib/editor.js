// The script while someone writes in it: every line, what Enter and Tab do, undo, and the saving. It lives outside the screens, so the
// page, the tools beside it and a phone being folded all read the same words. Which line follows which, scene numbers, page counts,
// combining two people's changes and every file format come from the web version's own screenplay.js.
import * as SP from '../../../web/src/lib/screenplay.js';
import { isShut } from '../../../web/src/lib/review.js';
import { arrange, keepStarts, letGo, makeRoom, smooth, startAt } from '../../../web/src/lib/storyScript.js';

const CHAR = 9.6;            // one letter of Courier at 16, the size a script is read at
export const FULL = 576;     // sixty letters: the width of a printed action line
export const SIZE = { font: 16, line: 21 };
const plain = (d) => ({ titlePage: { ...SP.emptyTitlePage(), ...(d?.titlePage || {}) }, elements: (d?.elements || []).map((e) => ({ ...e })) });
export const HINT = { scene: 'INT. LOCATION - DAY', action: 'Action', character: 'CHARACTER', parenthetical: '(beat)', dialogue: 'Dialogue', transition: 'CUT TO:', shot: 'CLOSE ON', general: 'Text' };
export const SHORT = { scene: 'Scene', action: 'Action', character: 'Character', parenthetical: '(Aside)', dialogue: 'Dialogue', transition: 'Transition', shot: 'Shot', general: 'General' };
export const KIND = { created: 'Started', manual: 'Saved version', auto: 'Automatic', restore: 'Before a restore', revision: 'Before a revision set', lock: 'Around a lock' };
export const caps = (type) => ['scene', 'character', 'transition', 'shot'].includes(type);

/** Where a kind of line sits in a column `w` wide: as printed when there's room, closer to the edges on a phone. */
export function boxFor(type, w) {
  const L = SP.LAYOUT[type]; if (L.right) return { left: w * 0.3, right: 0 };
  if (w >= 440) { const k = w / FULL; const left = L.indent * 96 * k; return { left, right: Math.max(0, w - left - L.width * CHAR * k) }; }
  const [l, r] = { character: [0.28, 0], parenthetical: [0.18, 0.14], dialogue: [0.1, 0.08] }[type] ?? [0, 0]; return { left: w * l, right: w * r };
}
/** Where each row of a wrapped line starts, for moving up and down between lines with the arrow keys. */
export function rowStarts(text, cols) {
  const out = [0]; let col = 0; let at = 0;
  for (const t of text.match(/\s+|[^\s-]*-+|[^\s-]+/g) ?? []) {
    let n = t.length;
    if (/\S/.test(t)) { if (col && col + n > cols) { out.push(at); col = 0; } while (n > cols) { out.push(out.at(-1) + cols); n -= cols; } }
    col += n; at += t.length;
  }
  return out;
}
export const rowOf = (text, at, width) => { const s = rowStarts(text, Math.floor(width / CHAR + 0.01)); let row = 0; s.forEach((x, i) => { if (x <= at) row = i; }); return { first: row === 0, last: row === s.length - 1 }; };
/** What was put in when `was` became `is`. */
export function putIn(was, is) {
  let a = 0; while (a < was.length && a < is.length && was[a] === is[a]) a += 1;
  let b = 0; while (b < was.length - a && b < is.length - a && was[was.length - 1 - b] === is[is.length - 1 - b]) b += 1;
  return { from: a, to: was.length - b, text: is.slice(a, is.length - b) };
}

export const STATUS = { saved: 'Saved', dirty: 'Saving', saving: 'Saving', offline: 'Can\'t reach the server. Trying again', error: 'Not saved', conflict: 'Needs your choice' };

export function makeEditor({ id, first, canEdit: may, name, api, set = setTimeout, clear = clearTimeout, now = Date.now }) {
  const at = `/api/editor/${id}`; const { content: c0, ...m0 } = first.doc; const d0 = plain(c0);
  let s = { meta: m0, els: d0.elements, tp: d0.titlePage, status: 'saved', error: null, conflict: null, newer: null, comments: first.comments ?? [], presence: first.presence ?? [], scriptOn: Boolean(first.scriptOn), beatsOn: Boolean(first.beatsOn), story: first.story ?? null, picked: '', turned: 0, focusId: null, want: null, names: null, looking: null, said: '', review: null, reviewing: '', trouble: null, check: null, finished: null, info: SP.outline(d0.elements, m0.scenesLocked) };
  const open = () => may && !isShut(s.meta);   // a locked script opens for writing only while a round of colored pages is on
  const ears = new Set(); const put = (p) => { s = { ...s, ...p }; ears.forEach((f) => f()); };
  let base = plain(c0); let version = m0.version; let edits = 0; let dirty = false; let saving = false; let again = false; let firstDirty = 0; let typed = 0; let n = 0;
  let undo = []; let redo = []; let sel = { start: 0, end: 0 }; const T = {};   // the timers: save, page counts, an undo step, a word to the person, the check on who else is here
  const wait = (k, ms, fn) => { clear(T[k]); T[k] = set(() => { T[k] = null; fn(); }, ms); };
  const find = (x) => s.els.findIndex((e) => e.id === x); const rev = () => (s.meta.revision?.active ? s.meta.revision.current : null);
  const touch = (e) => (rev() ? { ...e, revision: rev() } : e); const swap = (i, ...e) => { const l = s.els.slice(); l.splice(i, 1, ...e); return l; };
  const count = () => wait('count', 350, () => put({ info: SP.outline(s.els, s.meta.scenesLocked) }));
  const say = (said) => { put({ said }); if (said) wait('said', 6000, () => put({ said: '' })); };
  const focusOn = (x, spot, center) => { n += 1; return { want: { id: x, at: spot, center, n } }; };

  // --- saving: a moment after the typing stops, and at least every few seconds while it goes on
  const mark = () => { if (!may) return; edits += 1; typed = now(); if (!dirty) { dirty = true; firstDirty = now(); } if (!['conflict', 'error'].includes(s.status)) put({ status: 'dirty' }); wait('save', now() - firstDirty > 8000 ? 300 : 1500, save); };
  const marks = (list) => { const m = new Map(list.map(([x, num, r]) => [x, [num, r]])); let any = false;
    const els = s.els.map((e) => { if (!m.has(e.id)) return e; const [num, r] = m.get(e.id); if ((e.sceneNumber || '') === num && (!r || e.revision === r)) return e; any = true; const c = { ...e }; if (num) c.sceneNumber = num; else delete c.sceneNumber; if (r) c.revision = r; return c; });
    if (any) put({ els }); };
  function adopt(doc) { const { content, ...meta } = doc; const d = plain(content); base = plain(content); version = doc.version; undo = []; redo = []; put({ meta, els: d.elements, tp: d.titlePage, newer: null, names: null, info: SP.outline(d.elements, meta.scenesLocked) }); }
  async function save({ manual = false, resolved } = {}) {
    if (!may || s.conflict) return false; if (saving) { again = true; return false; } if (!dirty && !manual) return true;
    clear(T.save); saving = true; put({ status: 'saving', error: null }); const content = { titlePage: s.tp, elements: s.els }; const mine = edits; dirty = false;
    try {
      const r = await api.put(at, { baseVersion: version, content, autosave: !manual, resolved }); version = r.version;
      put({ meta: { ...s.meta, version, updatedAt: r.updatedAt, updatedByName: name || s.meta.updatedByName }, newer: null });
      if (r.content) { base = plain(r.content); if (edits === mine) { put({ els: plain(r.content).elements }); count(); } else marks(base.elements.filter((e) => e.sceneNumber || e.revision).map((e) => [e.id, e.sceneNumber || '', e.revision || ''])); }
      else {
        const m = new Map((r.marks || []).map(([x, num, v]) => [x, [num, v]]));
        base = { titlePage: content.titlePage, elements: content.elements.map((e) => { const [num, v] = m.get(e.id) || ['', '']; const c = { ...e }; delete c.sceneNumber; delete c.revision; if (num) c.sceneNumber = num; if (v) c.revision = v; return c; }) };
        marks(r.marks || []);
      }
      put({ status: dirty ? 'dirty' : 'saved' }); return true;
    } catch (e) {
      dirty = true;
      if (e.status === 423) put({ status: 'error', error: e, meta: { ...s.meta, lockedAt: s.meta.lockedAt || new Date(now()).toISOString(), revision: { ...s.meta.revision, active: false, current: null } } });   // locked while they were writing: the words stay here until colored pages open
      else if (e.status === 409 && e.data?.latest) put({ conflict: e.data.latest, status: 'conflict' });
      else if (e.status && e.status < 500 && e.status !== 429) put({ status: 'error', error: e });
      else { put({ status: 'offline' }); wait('save', 10000, save); }
      return false;
    } finally { saving = false; if (again) { again = false; if (dirty && !s.conflict) wait('save', 400, save); } }
  }
  const idle = () => new Promise((ok) => { const look = () => (saving ? set(look, 60) : ok()); look(); });
  /** Saves now and waits. True when everything is in and nothing needs a choice. */
  async function flush() { clear(T.save); await idle(); if (dirty) await save({ manual: true }); return !dirty && !s.conflict; }
  async function latest(word) { const d = await api.get(at); if (dirty || saving) return false; adopt(d.doc); put({ comments: d.comments, presence: d.presence || [] }); if (word) say(word); return true; }

  // --- changes to the lines, and undo
  const snap = () => ({ els: s.els, tp: s.tp, focus: s.focusId ? { id: s.focusId, at: sel.start } : null });
  const step = () => { undo.push(snap()); if (undo.length > 200) undo.shift(); redo = []; clear(T.typing); T.typing = null; };
  const typing = () => { if (!T.typing) { undo.push(snap()); if (undo.length > 200) undo.shift(); redo = []; } wait('typing', 900, () => {}); };
  // `as` puts the lines in just as they are; otherwise a beat whose first line went starts on the line that took its place.
  const commit = (list, focus, as) => { if (!open()) return; const l = as ? list : keepStarts(s.els, list); put({ els: s.meta.scenesLocked ? SP.keepOmitted(base.elements, l) : l, ...(focus ? focusOn(...focus) : {}), names: null }); mark(); count(); };
  const back = (from, to) => { if (!open()) return; const x = from.pop(); if (!x) return; to.push({ ...snap(), moved: x.moved }); clear(T.typing); T.typing = null; put({ tp: x.tp }); commit(x.els, x.focus && x.els.some((e) => e.id === x.focus.id) ? [x.focus.id, x.focus.at] : null, true); if (x.moved) put({ turned: s.turned + 1 }); };

  function setType(x, type, { caret, quiet } = {}) {
    const i = find(x); const el = s.els[i]; if (!el || el.type === type || el.omitted || !open()) return; if (!quiet) step();
    let spot = caret ?? (x === s.focusId ? sel.start : el.text.length); let { text } = el;
    if (type === 'parenthetical' && !text.trim()) { text = '()'; spot = 1; } if (el.type === 'parenthetical' && text.trim() === '()') { text = ''; spot = 0; }
    const c = touch({ ...el, type, text }); if (type !== 'scene') { delete c.sceneNumber; delete c.omitted; } commit(swap(i, c), [x, spot]);
  }
  function enter(x, { start = sel.start, shift } = {}) {
    const i = find(x); const el = s.els[i]; if (!el || el.omitted) return; const { text } = el;
    if (!text.trim() && !shift) { setType(x, SP.enterOnEmpty(el.type)); return; } step(); const type = SP.typeOnEnter(el.type, text);
    if (start === 0 && text) { commit(swap(i, touch(SP.makeElement(type)), el), [x, 0]); return; }
    const l = text.slice(0, start).replace(/\s+$/, ''); const r = text.slice(start).replace(/^\s+/, ''); const nt = shift ? type : SP.nextType(type);
    let cur = { ...el, type, text: l }; if (l !== text || type !== el.type) cur = touch(cur); if (type !== 'scene') delete cur.sceneNumber;
    const fresh = touch(SP.makeElement(nt, nt === 'parenthetical' && !r ? '()' : r)); commit(swap(i, cur, fresh), [fresh.id, fresh.text === '()' ? 1 : 0]);
  }
  /** Backspace at the start of a line joins it to the one before. */
  function joinUp(x) { const i = find(x); const el = s.els[i]; const p = s.els[i - 1]; if (!el || !p) return; if (p.omitted) { put(focusOn(p.id, 0)); return; } step(); const l = s.els.slice(); l.splice(i - 1, 2, el.text ? touch({ ...p, text: p.text + el.text }) : p); commit(l, [p.id, p.text.length]); }
  /** Delete at the end of a line brings the next one up. */
  function joinDown(x) { const i = find(x); const el = s.els[i]; const q = s.els[i + 1]; if (!el || !q || q.omitted) return; step(); const l = s.els.slice(); l.splice(i, 2, touch({ ...el, text: el.text + q.text })); commit(l, [x, el.text.length]); }
  function cut(x) { const i = find(x); const el = s.els[i]; if (!el || el.omitted || !open()) return; step(); if (s.els.length === 1) { commit([touch({ ...el, text: '' })], [x, 0]); return; } const l = s.els.slice(); l.splice(i, 1); const to = l[Math.max(0, i - 1)]; commit(l, [to.id, 'end']); }
  function paste(i, { from, to, text }) {
    step(); const el = s.els[i]; const lines = SP.fromFountain(text, { titlePage: false }).elements.map(touch); const a = el.text.slice(0, from); const z = el.text.slice(to);
    const list = [...(a.trim() ? [touch({ ...el, text: a })] : []), ...lines, ...(z.trim() ? [touch(SP.makeElement(el.type, z))] : [])];
    commit(swap(i, ...(list.length ? list : [el])), lines.length ? [lines.at(-1).id, 'end'] : null); say(`Pasted ${lines.length} line${lines.length === 1 ? '' : 's'}.`);
  }
  /** Everything typed, pasted or dictated into a line comes through here. */
  function type(x, text) {
    const i = find(x); const el = s.els[i]; if (!el || el.omitted || !open()) return; let is = text;
    if (/[\r\n]/.test(text)) { const p = putIn(el.text, text.replace(/\r\n?/g, '\n')); if (p.text === '\n') { enter(x, { start: p.from }); return; } if (/\n/.test(p.text.trim())) { paste(i, p); return; } is = text.replace(/\s*[\r\n]+\s*/g, ' '); }
    typing(); is = is.slice(0, SP.MAX_TEXT); put({ els: swap(i, touch({ ...el, text: is })) }); const t = SP.autoType(el.type, is);
    if (t !== el.type) setType(x, t, { caret: is.length, quiet: true }); else { mark(); count(); }
    turn(); spot.typed = true; offer(x);
  }
  // --- noticing that they've moved on from a scene they were writing, so the app can ask about it. Once for each scene, and never in the way.
  let spot = { scene: null, typed: false }; const asked = new Set();
  function turn() {
    const now = sceneAt(s.els, s.focusId); if (now === spot.scene) return; const was = spot; spot = { scene: now, typed: false };
    if (!was.typed || !was.scene || asked.has(was.scene) || !s.review?.asks || !s.review.guide?.connected || !open()) return;
    const i = find(was.scene); if (i < 0 || find(now) < i) return; let n = 0; for (let k = i + 1; k < s.els.length && s.els[k].type !== 'scene'; k += 1) if (s.els[k].text.trim()) n += 1;
    if (n < 2) return; asked.add(was.scene); put({ finished: was.scene });
  }
  /** Names already in the script, while one is being typed. */
  function offer(x) {
    const el = s.els[find(x)]; const p = el?.type === 'character' ? el.text.trim().toUpperCase() : ''; const rest = p ? s.els.filter((e) => e.id !== x) : [];
    const items = p ? SP.characterNames(rest).filter((w) => w.startsWith(p) && w !== p).slice(0, 6) : []; if (items.length || s.names) put({ names: items.length ? { id: x, items, on: 0 } : null });
  }
  function pickName(word, thenEnter) { const x = s.names?.id; const i = find(x); if (i < 0) return; typing(); put({ els: swap(i, touch({ ...s.els[i], text: word })), names: null }); mark(); sel = { start: word.length, end: word.length }; if (thenEnter) enter(x); else put(focusOn(x, 'end')); }

  // --- the beats it's tied to (storyScript.js). `known` are the beats the story still has, `order` the ones in play, as the board has them.
  const tie = {
    story: (story) => put({ story }), pick: (picked) => put({ picked }),
    /** The pages go where their beats went. Undoing it puts the beats back too, so `turned` tells the screen. */
    arrange(order, known) { const l = arrange(s.els, order, known); if (l === s.els || !open()) return false; step(); undo.at(-1).moved = true; commit(l.map((e) => (e.added && !s.els.includes(e) ? touch(e) : e)), null, true); return true; },
    write(beat, order, known) { if (!open()) return; step(); const r = makeRoom(s.els, beat, order, known); put({ picked: '', looking: null }); commit(r.els.map((e) => (s.els.includes(e) ? e : touch(e))), [r.id, 0, true], true); },
    start(beat, x, known) { const l = open() && startAt(s.els, x, beat, known); if (!l) return false; step(); put({ picked: '' }); commit(l, null, true); return true; },
    letGo(beat) { if (!open()) return; step(); commit(letGo(s.els, beat), null, true); },
    smooth(x) { if (!open()) return; step(); commit(smooth(s.els, x), null, true); },
  };

  // --- who else is in the script, and a newer copy when they save
  async function beat() {
    try {
      const r = await api.post(`${at}/presence`, { editing: open() && now() - typed < 60e3 }); if (!T.on) return;
      const lock = r.scenesLocked !== s.meta.scenesLocked; put({ presence: r.others || [], meta: { ...s.meta, scenesLocked: r.scenesLocked, lockedAt: r.lockedAt ?? s.meta.lockedAt, revision: r.revision } }); if (lock) count();
      if (r.version > version && !s.conflict) { if (!dirty && !saving) await latest(`${r.updatedByName || 'A teammate'} saved changes. This is the latest.`); else put({ newer: { name: r.updatedByName } }); }
    } catch { /* no connection: try again on the next beat */ }
    if (T.on) wait('beat', 20000, beat);
  }
  /** Bring the two sets of changes together: 'merge', 'mine' or 'theirs'. */
  async function resolve(how) {
    const x = s.conflict; if (!x) return; if (how === 'theirs') { dirty = false; put({ conflict: null, status: 'saved' }); adopt(x); return; }
    const mine = { titlePage: s.tp, elements: s.els }; const { doc, conflicts } = how === 'merge' ? SP.mergeDocs(base, mine, x.content) : { doc: mine, conflicts: 0 };
    const { content, ...meta } = x; version = x.version; base = plain(content); const d = plain(doc); put({ conflict: null, meta, tp: d.titlePage }); commit(d.elements, null, true);
    if (await save({ manual: true, resolved: how === 'merge' ? 'merged' : 'kept_mine' })) say(how === 'mine' ? 'Saved your version.' : conflicts ? `Combined. ${conflicts} line${conflicts > 1 ? 's' : ''} you both changed kept your wording.` : 'Combined both sets of changes.');
  }
  const comments = async (fn) => { await fn(); put({ comments: (await api.get(`${at}/comments`)).comments }); };
  const settled = async () => { if (!(await flush())) throw new Error('Choose how to combine the changes first, then try again.'); };

  return {
    id, get: () => s, on: (f) => { ears.add(f); return () => ears.delete(f); }, get canEdit() { return open(); }, canSay: may, tie, type, enter, setType, joinUp, joinDown, cut, pickName, save, flush, latest, resolve, say,
    undo: () => back(undo, redo), redo: () => back(redo, undo), can: () => ({ undo: undo.length > 0, redo: redo.length > 0 }), unsaved: () => dirty || saving || Boolean(s.conflict),
    start() { if (T.on) return; T.on = true; beat(); },
    /** Leaving: whatever is waiting is saved, and the others stop seeing this person here. */
    leave() { T.on = false; clear(T.beat); clear(T.save); if (dirty && !s.conflict) save({ manual: true }); api.post(`${at}/presence`, { leaving: true }).catch(() => {}); },
    caret(x, start, end) { if (x === s.focusId) sel = { start, end }; }, where: () => sel,
    focus(x) { if (s.focusId !== x) { sel = { start: 0, end: 0 }; put({ focusId: x, ...(s.names && s.names.id !== x ? { names: null } : {}) }); turn(); } },
    goTo: (x) => put({ looking: null, ...focusOn(x, 0, true) }), spot: (x, spot) => put(focusOn(x, spot)), next: (x, by) => { const e = s.els[find(x) + by]; if (e) put(focusOn(e.id, by < 0 ? 'end' : 0)); return Boolean(e); },
    turnNames: (by) => put({ names: { ...s.names, on: (s.names.on + by + s.names.items.length) % s.names.items.length } }), dropNames: () => put({ names: null }),
    omit(x) { const i = find(x); if (i < 0) return; step(); let j = i + 1; while (j < s.els.length && s.els[j].type !== 'scene') j += 1; const l = s.els.slice(); l.splice(i, j - i, touch({ ...l[i], text: 'OMITTED', omitted: true })); commit(l); },
    title(k, v) { if (!open()) return; typing(); put({ tp: { ...s.tp, [k]: v } }); mark(); },
    async rename(title) { const r = await api.patch(at, { title }); put({ meta: { ...s.meta, title: r.title } }); },
    /** The script with its scene numbers worked out, for a file or the breakdown. */
    doc: () => ({ titlePage: s.tp, elements: SP.numberScenes(s.els.map((e) => ({ ...e })), s.meta.scenesLocked) }),
    async comment(body, parentId) { const e = s.els[find(s.focusId)]; const r = await api.post(`${at}/comments`, parentId ? { parentId, body } : { elementId: e.id, body, quote: SP.displayText(e).slice(0, 160) }); put({ comments: [...s.comments, r.comment] }); },
    freshComments: () => comments(async () => {}), settle: (c) => comments(() => api.patch(`/api/editor/comments/${c.id}`, { resolved: !c.resolved_at })), uncomment: (c) => comments(() => api.del(`/api/editor/comments/${c.id}`)),
    async keep(label) { await settled(); await api.post(`${at}/versions`, { label }); },
    async look(row) { const r = await api.get(`/api/editor/versions/${row.id}`); const d = plain(r.version.content); put({ looking: { row, els: d.elements, info: SP.outline(d.elements, s.meta.scenesLocked) } }); }, stopLooking: () => put({ looking: null }),
    async restore(row) { await settled(); await api.post(`/api/editor/versions/${row.id}/restore`, {}); put({ looking: null }); await latest('Restored. The script as it was just before is in History too.'); },
    async lock(locked) { await settled(); await api.put(`${at}/lock`, { locked }); await latest(locked ? 'Scene numbers are locked.' : 'Scene numbers are unlocked and counted again from 1.'); },
    async revise(color, clearMarks) { const late = isShut(s.meta); if (!late) await settled(); const r = await api.post(`${at}/revisions`, { name: color, clearMarks }); if (clearMarks) await latest(); else put({ meta: { ...s.meta, revision: r.revision } }); say(s.meta.lockedAt ? `${r.name} pages are open. Lines you change get a mark.` : `${r.name} revisions started. Lines you change get a mark.`); if (late && dirty) save(); return r.revision; },
    async stopRevising() { await settled(); const was = s.meta.revision?.current; await api.del(`${at}/revisions`); if (s.meta.lockedAt) { await latest(`${was} pages are closed, and the script is locked again.`); return; } put({ meta: { ...s.meta, revision: { ...s.meta.revision, active: false, current: null } } }); say('New changes are no longer marked.'); },

    // --- the review and the lock (module 'review_lock'). They live here so a review carries on while the panel is closed.
    async loadReview() { put({ review: await api.get(`${at}/review`) }); },
    /** `what` is 'script' or a scene's id. It reads what's saved, so what they've written is saved first. */
    async askReview(what, method) {
      if (s.reviewing) return; put({ reviewing: what, trouble: null, finished: null });
      try { await settled(); if (what === 'script') put({ review: await api.post(`${at}/review`, { method }) }); else put({ check: (await api.post(`${at}/review/scene`, { scene: what })).check }); } catch (e) { put({ trouble: { ...e, message: e.message, data: e.data, about: what } }); } finally { put({ reviewing: '' }); }
    },
    later: () => put({ finished: null }), dropCheck: () => put({ check: null }),
    async asks(scenes) { put({ review: await api.put(`${at}/review/asks`, { scenes }), ...(scenes ? {} : { finished: null }) }); },
    async dropReview(x) { put({ review: await api.del(`${at}/review/${x}`) }); },
    async nameWriter(userId) { put({ review: await api.put(`${at}/writer`, { userId }) }); },
    /** Locks it for good. Someone else's save that hasn't been seen here stops it, so nobody locks words they haven't read. */
    async lockScript() {
      await settled(); const seen = version;
      try { const review = await api.post(`${at}/lock`, { version: seen }); await latest('Locked. This is the White draft.'); put({ review, finished: null }); }
      catch (e) { if (e.data?.code === 'moved_on') await latest(); throw e; }
    },
  };
}

/** What each open line of comments hangs on: line id to how many. */
export const openOn = (comments) => { const m = new Map(); for (const c of comments) if (!c.parent_id && !c.resolved_at && !c.hidden) m.set(c.element_id, (m.get(c.element_id) || 0) + 1); return m; };
export const sceneAt = (els, x) => { for (let k = els.findIndex((e) => e.id === x); k >= 0; k--) if (els[k].type === 'scene') return els[k].id; return null; };
export const hereLine = (list) => { if (!list.length) return ''; const w = list.filter((p) => p.editing); const who = (w.length ? w : list).map((p) => p.name.split(' ')[0]); return `${who.join(' and ')} ${who.length > 1 ? 'are' : 'is'} ${w.length ? 'writing' : 'reading'}`; };
