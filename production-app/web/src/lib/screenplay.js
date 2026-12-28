// The Script Editor's screenplay model, in plain JavaScript (no React), shared by the browser and the Worker.
// A script is { titlePage, elements }. Each element is one line on the page:
//   { id, type, text, sceneNumber?, omitted?, revision? }
// This file knows screenplay conventions (what Enter and Tab do, scene numbers, page counts, revision colors),
// how to merge two people's saves, and how to write and read every export format. It must not import
// scriptParse.js: the Worker bundles this file, and scriptParse pulls in the PDF reader.
import { zipSync, strToU8 } from 'fflate';

export const TYPES = ['scene', 'action', 'character', 'parenthetical', 'dialogue', 'transition', 'shot', 'general'];
export const TYPE_LABELS = {
  scene: 'Scene heading', action: 'Action', character: 'Character', parenthetical: 'Parenthetical',
  dialogue: 'Dialogue', transition: 'Transition', shot: 'Shot', general: 'General',
};
export const TITLE_KEYS = ['title', 'credit', 'author', 'source', 'draftDate', 'contact'];
export const TITLE_LABELS = { title: 'Title', credit: 'Credit', author: 'Written by', source: 'Based on', draftDate: 'Draft date', contact: 'Contact' };
export const MAX_ELEMENTS = 20000;
export const MAX_TEXT = 4000;
export const LINES_PER_PAGE = 55;

// --- ids and blank documents -------------------------------------------------------------------------------

export function newElementId() {
  const a = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(a);
  else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return 'e' + [...a].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
}

export const makeElement = (type, text = '', extra = {}) => ({ id: newElementId(), type, text, ...extra });
export const emptyTitlePage = () => ({ title: '', credit: '', author: '', source: '', draftDate: '', contact: '' });

export function blankDoc(title = '') {
  return { titlePage: { ...emptyTitlePage(), title, credit: 'Written by' }, elements: [makeElement('scene')] };
}

// --- what Enter and Tab do -----------------------------------------------------------------------------------

const ENTER_NEXT = { scene: 'action', action: 'action', character: 'dialogue', parenthetical: 'dialogue', dialogue: 'character', transition: 'scene', shot: 'action', general: 'general' };
const EMPTY_ENTER = { action: 'scene', scene: 'action', character: 'action', dialogue: 'action', parenthetical: 'dialogue', transition: 'scene', shot: 'action', general: 'action' };
const TAB_NEXT = { action: 'character', character: 'transition', transition: 'scene', scene: 'action', dialogue: 'parenthetical', parenthetical: 'dialogue', shot: 'scene', general: 'action' };
const TAB_PREV = { action: 'scene', scene: 'transition', transition: 'character', character: 'action', dialogue: 'parenthetical', parenthetical: 'dialogue', shot: 'action', general: 'action' };

/** The type of the new line made by pressing Enter at the end of a line that has text. */
export const nextType = (type) => ENTER_NEXT[type] || 'action';
/** Enter on an empty line changes that line instead (empty dialogue becomes action, and so on). */
export const enterOnEmpty = (type) => EMPTY_ENTER[type] || 'action';
/** Tab cycles action > character > transition > scene; dialogue and parenthetical swap. Shift+Tab goes back. */
export const tabType = (type, back = false) => (back ? TAB_PREV : TAB_NEXT)[type] || 'action';

export const HEADING_START = /^(?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|INT|EXT|EST)[.\s]/i;
const TRANSITION_TEXT = /^[A-Z0-9 .'’-]+TO:$|^FADE (IN|OUT)[.:]?$|^CUT TO BLACK\.?$/;

/** Changes a line's type from what was typed: "INT." in action makes a scene heading, "(" in dialogue a parenthetical. */
export function autoType(type, text) {
  if ((type === 'action' || type === 'general') && /^(int|ext|est|i\/e)\.\s?$/i.test(text)) return 'scene';
  if (type === 'dialogue' && text === '(') return 'parenthetical';
  return type;
}
/** On Enter, an action line written as "CUT TO:" becomes a transition. */
export const typeOnEnter = (type, text) => (type === 'action' && TRANSITION_TEXT.test(text.trim()) ? 'transition' : type);

// --- how a line reads on the page -----------------------------------------------------------------------------

/** The text as printed: headings, characters, transitions and shots in capitals, parentheticals in brackets. */
export function displayText(el) {
  const t = el.omitted ? 'OMITTED' : String(el.text ?? '');
  if (el.type === 'scene' || el.type === 'character' || el.type === 'transition' || el.type === 'shot') return t.toUpperCase();
  if (el.type === 'parenthetical') { const s = t.trim().replace(/^\(/, '').replace(/\)$/, '').trim(); return s ? `(${s})` : ''; }
  return t;
}
const isBlank = (el) => !displayText(el).trim();

/** Inches from the left margin, width in characters (Courier 12, 10 to the inch), and blank lines before. */
export const LAYOUT = {
  scene: { indent: 0, width: 60, before: 2 },
  action: { indent: 0, width: 60, before: 1 },
  character: { indent: 2.2, width: 38, before: 1 },
  parenthetical: { indent: 1.6, width: 23, before: 0 },
  dialogue: { indent: 1.0, width: 35, before: 0 },
  transition: { indent: 0, width: 60, before: 1, right: true },
  shot: { indent: 0, width: 60, before: 1 },
  general: { indent: 0, width: 60, before: 1 },
};

/** Word-wraps text to a width in characters. */
export function wrap(text, width) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let w of para.split(/ +/)) {
      if (!w) continue;
      while (w.length > width) { if (line) { out.push(line); line = ''; } out.push(w.slice(0, width)); w = w.slice(width); }
      if (!w) continue;
      if (!line) line = w; else if (line.length + 1 + w.length <= width) line += ' ' + w; else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}

/** Splits the script into printed pages of 55 lines. Headings and character cues stay with the line after them. */
export function paginate(elements) {
  const blocks = [];
  for (const el of elements) {
    if (isBlank(el)) continue;
    const L = LAYOUT[el.type] || LAYOUT.action;
    blocks.push({ el, rows: wrap(displayText(el), L.width), before: L.before });
  }
  const pages = [];
  let page = [], used = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    let before = used ? b.before : 0;
    let need = before + b.rows.length;
    if (['scene', 'character', 'shot', 'parenthetical'].includes(b.el.type) && blocks[i + 1]) need += blocks[i + 1].before + 1;
    if (used && used + need > LINES_PER_PAGE) { pages.push(page); page = []; used = 0; before = 0; }
    let rows = b.rows;
    while (used + before + rows.length > LINES_PER_PAGE) {
      const fit = Math.max(1, LINES_PER_PAGE - used - before);
      page.push({ ...b, rows: rows.slice(0, fit), before });
      pages.push(page); page = []; used = 0; before = 0; rows = rows.slice(fit);
    }
    page.push({ ...b, rows, before });
    used += before + rows.length;
  }
  if (page.length || !pages.length) pages.push(page);
  return pages;
}

// --- scene numbers ---------------------------------------------------------------------------------------------

const NUM_RE = /^([A-Z]*)(\d+)([A-Z]*)$/;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** Orders scene numbers the way a production does: A1, 1, 2, 2A, 2AA, 2B, 3. */
export function compareSceneNumbers(a, b) {
  const pa = NUM_RE.exec(String(a)), pb = NUM_RE.exec(String(b));
  if (!pa || !pb) return String(a).localeCompare(String(b), 'en', { numeric: true });
  const n = Number(pa[2]) - Number(pb[2]);
  if (n) return n;
  if (pa[1] !== pb[1]) { if (!pa[1]) return 1; if (!pb[1]) return -1; return pa[1] < pb[1] ? -1 : 1; }
  return pa[3] === pb[3] ? 0 : pa[3] < pb[3] ? -1 : 1;
}

/** A number for a scene added between two locked scenes: 12A between 12 and 13, 12B after 12A, A1 before 1. */
export function insertNumber(prev, next, used) {
  const fits = (c) => !used.has(c) && (!next || compareSceneNumbers(c, next) < 0) && (!prev || compareSceneNumbers(c, prev) > 0);
  const cands = [];
  if (!prev) {
    const base = (next && NUM_RE.exec(next)?.[2]) || '1';
    for (const L of LETTERS) cands.push(L + base);
  } else {
    const m = NUM_RE.exec(prev);
    if (m && m[3]) {
      const last = m[3].charCodeAt(m[3].length - 1);
      for (let c = last + 1; c <= 90; c++) cands.push(m[1] + m[2] + m[3].slice(0, -1) + String.fromCharCode(c));
    }
    for (const L of LETTERS) cands.push(prev + L);
  }
  return cands.find(fits) || cands.find((c) => !used.has(c)) || `${prev || ''}X${used.size}`;
}

const withNumber = (e, n) => (e.sceneNumber === n ? e : { ...e, sceneNumber: n });
const withoutNumber = (e) => { if (!('sceneNumber' in e)) return e; const c = { ...e }; delete c.sceneNumber; return c; };

/**
 * Numbers the scene headings. Unlocked: 1, 2, 3 in order. Locked: every scene keeps its number; new scenes get
 * A/B numbers between their neighbours; omitted scenes keep theirs. Returns a new array (unchanged lines reused).
 */
export function numberScenes(elements, locked = false) {
  if (!locked) {
    let n = 0;
    return elements.map((e) => (e.type === 'scene' ? withNumber(e, String(++n)) : withoutNumber(e)));
  }
  const seen = new Set();
  const out = elements.map((e) => {
    if (e.type !== 'scene') return withoutNumber(e);
    if (e.sceneNumber && !seen.has(e.sceneNumber)) { seen.add(e.sceneNumber); return e; }
    return withoutNumber(e);
  });
  const used = new Set(seen);
  let prev = null;
  for (let i = 0; i < out.length; i++) {
    const e = out[i];
    if (e.type !== 'scene') continue;
    if (!e.sceneNumber) {
      let next = null;
      for (let j = i + 1; j < out.length; j++) if (out[j].type === 'scene' && out[j].sceneNumber) { next = out[j].sceneNumber; break; }
      const n = insertNumber(prev, next, used);
      used.add(n);
      out[i] = withNumber(e, n);
    }
    prev = out[i].sceneNumber;
  }
  return out;
}

/**
 * With scene numbers locked, a scene that was deleted (or turned into another kind of line) leaves an OMITTED
 * heading with its number, placed just before the next scene so the old scene's lines stay where they are.
 */
export function keepOmitted(prev, next) {
  const byId = new Map(next.map((e) => [e.id, e]));
  const missing = prev.filter((e) => e.type === 'scene' && e.sceneNumber && byId.get(e.id)?.type !== 'scene');
  if (!missing.length) return next;
  const out = next.slice();
  const ids = new Set(out.map((e) => e.id));
  for (const s of missing) {
    const id = ids.has(s.id) ? `${s.id}x` : s.id;
    if (ids.has(id) || out.some((e) => e.type === 'scene' && e.sceneNumber === s.sceneNumber)) continue;
    const pi = prev.indexOf(s);
    let at = 0;
    for (let j = pi - 1; j >= 0; j--) { const k = out.findIndex((e) => e.id === prev[j].id); if (k >= 0) { at = k + 1; break; } }
    while (at < out.length && out[at].type !== 'scene') at++;
    out.splice(at, 0, { id, type: 'scene', text: 'OMITTED', omitted: true, sceneNumber: s.sceneNumber, ...(s.revision ? { revision: s.revision } : {}) });
    ids.add(id);
  }
  return out;
}

// --- scenes, pages and characters ------------------------------------------------------------------------------

export const cueName = (t) => String(t).replace(/\(.*?\)/g, '').replace(/\^\s*$/, '').replace(/^@/, '').trim().toUpperCase();

/** Character names used so far, most used first: for autocomplete. */
export function characterNames(elements) {
  const n = new Map();
  for (const e of elements) if (e.type === 'character') { const c = cueName(e.text); if (c) n.set(c, (n.get(c) || 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}

/**
 * The scene list with numbers, start pages and lengths in eighths, plus the page count and where each page
 * starts (element id -> page number, for page 2 on).
 */
export function outline(elements, locked = false) {
  const numbered = numberScenes(elements, locked);
  const pages = paginate(numbered);
  const pageOf = new Map(), pageStarts = new Map(), lines = new Map();
  pages.forEach((p, i) => p.forEach((b, j) => {
    if (!pageOf.has(b.el.id)) { pageOf.set(b.el.id, i + 1); if (j === 0 && i > 0) pageStarts.set(b.el.id, i + 1); }
    lines.set(b.el.id, (lines.get(b.el.id) || 0) + b.before + b.rows.length);
  }));
  const scenes = [];
  const numbers = new Map();
  let cur = null, page = 1;
  for (const e of numbered) {
    if (pageOf.has(e.id)) page = pageOf.get(e.id);
    if (e.type === 'scene') {
      numbers.set(e.id, e.sceneNumber);
      cur = { id: e.id, number: e.sceneNumber, heading: displayText(e), page, lines: 0, omitted: Boolean(e.omitted) };
      scenes.push(cur);
    }
    if (cur) cur.lines += lines.get(e.id) || 0;
  }
  for (const s of scenes) { s.eighths = s.omitted ? 0 : Math.max(1, Math.round((s.lines / LINES_PER_PAGE) * 8)); delete s.lines; }
  return { scenes, pageCount: pages.length, pageStarts, numbers };
}

const HEADING = /^(?:(\d+[A-Z]?)[\s.]+)?((?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|INT|EXT|EST)\.?)[\s.\-–]+(.+?)(?:\s+#?(\d+[A-Z]?)#?)?$/i;
function splitHeading(text) {
  const m = HEADING.exec(text.trim());
  if (!m) return { intExt: '', location: text.trim(), timeOfDay: '' };
  const dash = m[3].trim().split(/\s+[-–—]+\s+/);
  const timeOfDay = dash.length > 1 ? dash.pop().trim() : '';
  return { intExt: m[2].replace(/\.$/, '').replace(/\s+/g, '').toUpperCase(), location: dash.join(' - ').trim(), timeOfDay };
}

/** The scenes array that Script & Breakdown's import takes (POST /api/projects/:id/script). Omitted scenes are left out. */
export function toBreakdownScenes(doc, locked = false) {
  const { scenes: info } = outline(doc.elements, locked);
  const eighths = new Map(info.map((s) => [s.id, s.eighths]));
  const numbered = numberScenes(doc.elements, locked);
  const out = [];
  let cur = null;
  const close = () => { if (cur) { cur.body = cur.lines.join('\n').trim().slice(0, 20000); delete cur.lines; out.push(cur); } };
  for (const e of numbered) {
    if (e.type === 'scene') {
      close();
      cur = null;
      if (e.omitted) continue;
      const heading = displayText(e).trim() || 'UNTITLED SCENE';
      const h = splitHeading(heading);
      cur = { number: e.sceneNumber, heading, intExt: h.intExt, location: h.location.toUpperCase(), timeOfDay: h.timeOfDay.toUpperCase(),
        eighths: eighths.get(e.id) || 1, summary: '', characters: [], lines: [] };
      continue;
    }
    if (!cur || isBlank(e)) continue;
    const t = displayText(e);
    if (e.type === 'character') {
      const name = cueName(t);
      if (name && !cur.characters.includes(name)) cur.characters.push(name);
      cur.lines.push('', name);
    } else {
      if (!cur.summary && e.type === 'action') cur.summary = t.slice(0, 200);
      cur.lines.push(t);
    }
  }
  close();
  return out;
}

// --- revisions -------------------------------------------------------------------------------------------------

export const REVISION_BASE = ['White', 'Blue', 'Pink', 'Yellow', 'Green', 'Goldenrod', 'Buff', 'Salmon', 'Cherry'];
export const REVISION_NAMES = [...REVISION_BASE, ...REVISION_BASE.map((c) => `Double ${c}`), ...REVISION_BASE.map((c) => `Triple ${c}`)];
const TINT = { White: '#ffffff', Blue: '#dbe8ff', Pink: '#ffdbe8', Yellow: '#fff5c2', Green: '#dcf3d6', Goldenrod: '#f3d98a', Buff: '#f1e3c6', Salmon: '#ffd0bc', Cherry: '#ffb3bf' };
const INK = { White: '#9a927f', Blue: '#3c6fd1', Pink: '#d4528a', Yellow: '#c9a400', Green: '#3f9a4a', Goldenrod: '#c08a00', Buff: '#a5845a', Salmon: '#e0704a', Cherry: '#c9304a' };
const baseColor = (name) => String(name || '').replace(/^(Double|Triple) /, '');
export const revisionTint = (name) => TINT[baseColor(name)] || '#ffffff';
export const revisionInk = (name) => INK[baseColor(name)] || '#9a927f';
/** The next color in the industry order: White, Blue, Pink, Yellow, Green, Goldenrod, Buff, Salmon, Cherry, Double White... */
export const nextRevisionName = (sets = []) => REVISION_NAMES[Math.min(sets.length + 1, REVISION_NAMES.length - 1)];

/** Marks every line that's new or changed since the last save with the active revision; others keep their mark. */
export function markRevisions(prev, next, active) {
  const old = new Map(prev.map((e) => [e.id, e]));
  return next.map((e) => {
    const o = old.get(e.id);
    let rev = o?.revision || undefined;
    if (active && (!o || o.text !== e.text || o.type !== e.type || Boolean(o.omitted) !== Boolean(e.omitted))) rev = active;
    if (rev === e.revision) return e;
    const c = { ...e };
    if (rev) c.revision = rev; else delete c.revision;
    return c;
  });
}

/** The latest revision on a set of lines, by the order the sets were started. */
export function latestRevision(els, sets) {
  let best = null, at = -1;
  for (const e of els) if (e.revision) { const i = sets.findIndex((s) => s.name === e.revision); const k = i < 0 ? REVISION_NAMES.indexOf(e.revision) : i; if (k > at) { at = k; best = e.revision; } }
  return best;
}

// --- cleaning what comes in (used by the Worker on every save) --------------------------------------------------

/** Sanitizes a document from a client or a file. Throws RangeError('too_many') past MAX_ELEMENTS lines. */
export function cleanDoc(raw) {
  const tp = emptyTitlePage();
  for (const k of TITLE_KEYS) tp[k] = String(raw?.titlePage?.[k] ?? '').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').slice(0, k === 'contact' ? 600 : 300);
  const src = Array.isArray(raw?.elements) ? raw.elements : [];
  if (src.length > MAX_ELEMENTS) throw new RangeError('too_many');
  const seen = new Set(), begun = new Set();
  const elements = [];
  for (const e of src) {
    if (!e || typeof e !== 'object') continue;
    let id = typeof e.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(e.id) ? e.id : '';
    if (!id || seen.has(id)) id = newElementId();
    seen.add(id);
    const type = TYPES.includes(e.type) ? e.type : 'action';
    const text = String(e.text ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, MAX_TEXT);
    const out = { id, type, text };
    if (type === 'scene') {
      const n = String(e.sceneNumber ?? '').trim().toUpperCase();
      if (/^[A-Z0-9.-]{1,12}$/.test(n)) out.sceneNumber = n;
      if (e.omitted) { out.omitted = true; out.text = 'OMITTED'; }
    }
    if (typeof e.revision === 'string' && REVISION_NAMES.includes(e.revision)) out.revision = e.revision;
    // Where a beat starts, and a join nobody has read since it moved (see storyScript.js). A beat starts once.
    if (typeof e.beat === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(e.beat) && !begun.has(e.beat)) { out.beat = e.beat; begun.add(e.beat); }
    if (typeof e.join === 'string' && /^(\^|[A-Za-z0-9_-]{1,40})$/.test(e.join)) { out.join = e.join; if (e.added && type === 'scene') out.added = true; }
    elements.push(out);
  }
  if (!elements.length) elements.push(makeElement('scene'));
  return { titlePage: tp, elements };
}

// --- merging two people's saves --------------------------------------------------------------------------------

const same = (a, b) => a.type === b.type && a.text === b.text && Boolean(a.omitted) === Boolean(b.omitted);

const TIES = ['beat', 'join', 'added'];
/** The winning copy of a line, with each side's changes to what beat it starts kept, whoever wrote the words. */
function tied(x, b, m, t) {
  if (TIES.every((k) => m[k] === t[k])) return x;
  const c = { ...x };
  for (const k of TIES) { const v = m[k] !== b?.[k] ? m[k] : t[k]; if (v === undefined) delete c[k]; else c[k] = v; }
  return c;
}
/** The lines `next` has in another order than `prev`: the fewest that explain it, so one moved scene is that scene and not the rest. */
export function movedLines(prev, next) {
  const at = new Map(prev.map((e, i) => [e.id, i]));
  const list = next.filter((e) => at.has(e.id));
  const n = list.map((e) => at.get(e.id));
  if (n.every((x, i) => !i || x > n[i - 1])) return new Set();
  const ends = [], from = [];   // the longest run still in order stays put; everything else moved
  n.forEach((x, i) => { let lo = 0, hi = ends.length; while (lo < hi) { const m = (lo + hi) >> 1; if (n[ends[m]] < x) lo = m + 1; else hi = m; } from[i] = lo ? ends[lo - 1] : -1; ends[lo] = i; });
  const stay = new Set();
  for (let i = ends.at(-1); i >= 0; i = from[i]) stay.add(i);
  return new Set(list.filter((_, i) => !stay.has(i)).map((e) => e.id));
}

/**
 * Three-way merge, line by line: `base` is what both started from, `mine` and `theirs` are the two saves.
 * A line only one of you changed takes that change; a line you both changed differently keeps yours (counted
 * in `conflicts`); new lines from each side stay where they were written; a delete wins unless the other side
 * changed that line. Lines either of you moved stay moved, and what the other wrote among them goes along; if
 * you both moved the same lines, yours is where they end up.
 */
export function mergeDocs(base, mine, theirs) {
  const B = new Map(base.elements.map((e) => [e.id, e]));
  const M = new Map(mine.elements.map((e) => [e.id, e]));
  const T = new Map(theirs.elements.map((e) => [e.id, e]));
  let conflicts = 0;
  const out = [];
  for (const t of theirs.elements) {
    const m = M.get(t.id), b = B.get(t.id);
    if (!m) { if (!b) out.push(t); else if (!same(t, b)) { out.push(t); conflicts++; } continue; }
    if (!b) { out.push(m); continue; }
    const mc = !same(m, b), tc = !same(t, b);
    if (mc && tc && !same(m, t)) { conflicts++; out.push(tied(m, b, m, t)); } else out.push(tied(mc ? m : t, b, m, t));
  }
  const merged = new Map(out.map((e) => [e.id, e]));
  // What I moved comes out of their order, with what they wrote among it, and goes back in where I put it.
  const moved = movedLines(base.elements, mine.elements);
  const along = new Map();
  const still = [];
  if (moved.size) {
    let on = null;
    for (const e of out) {
      if (moved.has(e.id)) { on = e.id; continue; }
      if (on && !B.has(e.id) && !M.has(e.id) && !e.beat) { along.set(on, [...(along.get(on) || []), e]); continue; }
      on = null; still.push(e);
    }
  } else still.push(...out);
  const placed = new Set(still.map((e) => e.id));
  const after = new Map(), later = new Map();   // `later` goes in below anything new they wrote in the same spot
  let anchor = '^', low = false;
  for (const m of mine.elements) {
    if (placed.has(m.id)) { anchor = m.id; low = false; continue; }
    const move = moved.has(m.id) && merged.has(m.id);
    if (!move) { const b = B.get(m.id); if (b && !T.has(m.id)) { if (same(m, b)) continue; conflicts++; } }
    if (move) low = true;
    const to = low ? later : after;
    if (!to.has(anchor)) to.set(anchor, []);
    to.get(anchor).push(...(move ? [merged.get(m.id), ...(along.get(m.id) || [])] : [m]));
  }
  const elements = [...(after.get('^') || []), ...(later.get('^') || [])];
  let hold = null;
  for (const e of still) {
    if (hold && !(!B.has(e.id) && !M.has(e.id) && !e.beat)) { elements.push(...hold); hold = null; }
    elements.push(e);
    const g = after.get(e.id); if (g) elements.push(...g);
    const l = later.get(e.id); if (l) hold = l;
  }
  if (hold) elements.push(...hold);
  const begun = new Set();   // a beat starts once, also when each of you started it somewhere else
  elements.forEach((e, i) => { if (!e.beat) return; if (!begun.has(e.beat)) { begun.add(e.beat); return; } const c = { ...e }; delete c.beat; elements[i] = c; });
  const titlePage = {};
  for (const k of TITLE_KEYS) {
    const b = base.titlePage?.[k] ?? '', m = mine.titlePage?.[k] ?? '', t = theirs.titlePage?.[k] ?? '';
    if (m !== b && t !== b && m !== t) conflicts++;
    titlePage[k] = m !== b ? m : t;
  }
  return { doc: { titlePage, elements }, conflicts };
}

// --- shared helpers for the writers -----------------------------------------------------------------------------

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const htmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xmlDecode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const printable = (doc) => doc.elements.filter((e) => !isBlank(e));
const titleLines = (tp) => TITLE_KEYS.filter((k) => String(tp?.[k] ?? '').trim());
const iso = () => new Date().toISOString().slice(0, 10);

/** A file-safe name from the title. */
export const fileBase = (title) => (String(title || 'script').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'script');

// --- Fountain ----------------------------------------------------------------------------------------------------

const FOUNTAIN_KEYS = { title: 'Title', credit: 'Credit', author: 'Author', source: 'Source', draftDate: 'Draft date', contact: 'Contact' };
const looksLikeCue = (t) => { const s = t.replace(/\(.*?\)/g, '').trim(); return /[A-Z]/.test(s) && !/[a-z]/.test(s); };

export function toFountain(doc) {
  const out = [];
  const keys = titleLines(doc.titlePage);
  for (const k of keys) {
    const v = String(doc.titlePage[k]).trim().split('\n');
    if (v.length > 1) { out.push(`${FOUNTAIN_KEYS[k]}:`); for (const l of v) out.push(`    ${l.trim()}`); } else out.push(`${FOUNTAIN_KEYS[k]}: ${v[0]}`);
  }
  if (keys.length) out.push('');
  let prev = null;
  for (const el of printable(doc)) {
    const t = displayText(el);
    const tight = (el.type === 'dialogue' || el.type === 'parenthetical') && prev && ['character', 'dialogue', 'parenthetical'].includes(prev.type);
    if (prev && !tight) out.push('');
    let line;
    switch (el.type) {
      case 'scene': line = (HEADING_START.test(t) ? t : `.${t}`) + (el.sceneNumber ? ` #${el.sceneNumber}#` : ''); break;
      case 'character': line = looksLikeCue(t) && !/^[!.@>~=#]/.test(t) && !/[.!?:]$/.test(t.replace(/\(.*?\)/g, '').trim()) ? t : `@${t}`; break;
      case 'dialogue': case 'parenthetical': line = t; break;
      case 'transition': line = TRANSITION_TEXT.test(t) ? t : `> ${t}`; break;
      default: line = /^[!.@>~=#[]/.test(t) || HEADING_START.test(t) || looksLikeCue(t) || TRANSITION_TEXT.test(t) ? `!${t}` : t;
    }
    out.push(line);
    prev = el;
  }
  return out.join('\n') + '\n';
}

const TITLE_MAP = { title: 'title', credit: 'credit', author: 'author', authors: 'author', 'written by': 'author', source: 'source', 'draft date': 'draftDate', date: 'draftDate', contact: 'contact' };

/** Reads Fountain (and Markdown-ish plain screenplay text) into a document. */
export function fromFountain(text, { titlePage: readTitle = true } = {}) {
  const t = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\[\[[\s\S]*?\]\]/g, '');
  const lines = t.split('\n');
  const titlePage = emptyTitlePage();
  let i = 0;
  if (readTitle && /^[A-Za-z][A-Za-z ]*:/.test(lines[0] || '')) {
    let key = null;
    for (; i < lines.length && lines[i].trim() !== ''; i++) {
      const m = /^([A-Za-z][A-Za-z ]*):\s*(.*)$/.exec(lines[i]);
      if (m && !/^\s/.test(lines[i])) { key = TITLE_MAP[m[1].toLowerCase().trim()] || null; if (key) titlePage[key] = m[2].trim(); }
      else if (key) titlePage[key] = (titlePage[key] ? `${titlePage[key]}\n` : '') + lines[i].trim();
    }
  }
  const elements = [];
  const push = (type, txt, extra) => elements.push(makeElement(type, txt.trim(), extra));
  let mode = null;
  for (; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) { mode = null; continue; }
    if (/^={3,}$/.test(line) || /^#/.test(line) || /^=[^=]/.test(line)) continue;
    const prevBlank = i === 0 || !lines[i - 1].trim();
    const next = (lines[i + 1] || '').trim();
    if (mode === 'dialogue') { push(line.startsWith('(') ? 'parenthetical' : 'dialogue', line); continue; }
    if (line.startsWith('!')) { push('action', line.slice(1)); continue; }
    if (prevBlank && ((line.startsWith('.') && !line.startsWith('..') && line.length > 1) || HEADING_START.test(line))) {
      let h = line.startsWith('.') && !HEADING_START.test(line) ? line.slice(1) : line;
      let sceneNumber;
      const n = /\s*#([^#]+)#\s*$/.exec(h);
      if (n) { h = h.slice(0, n.index); sceneNumber = n[1].trim().toUpperCase(); }
      const extra = sceneNumber ? { sceneNumber } : {};
      if (/^omitted$/i.test(h.trim()) && sceneNumber) { extra.omitted = true; h = 'OMITTED'; }
      push('scene', h, extra);
      continue;
    }
    if (line.startsWith('>') && line.endsWith('<')) { push('action', line.slice(1, -1)); continue; }
    if (line.startsWith('>')) { push('transition', line.slice(1)); continue; }
    if (prevBlank && !next && TRANSITION_TEXT.test(line)) { push('transition', line); continue; }
    if (line.startsWith('@') || (prevBlank && next && looksLikeCue(line) && !/[.!?:]$/.test(line.replace(/\(.*?\)/g, '').trim()))) {
      push('character', line.replace(/^@/, '').replace(/\s*\^$/, ''));
      mode = 'dialogue';
      continue;
    }
    push('action', line.replace(/^~/, ''));
  }
  if (!elements.length) elements.push(makeElement('scene'));
  return { titlePage, elements };
}

// --- Final Draft (.fdx) ------------------------------------------------------------------------------------------

const FD_TYPE = { scene: 'Scene Heading', action: 'Action', character: 'Character', parenthetical: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition', shot: 'Shot', general: 'General' };
const FD_BACK = Object.fromEntries(Object.entries(FD_TYPE).map(([k, v]) => [v, k]));
const fdColor = (hex) => `#${hex.slice(1).match(/../g).map((b) => b + b).join('').toUpperCase()}`;

/** Final Draft XML. With notes, comments go in as ScriptNotes anchored to their lines. */
export function toFdx(doc, { withNotes = false, comments = [], revisionSets = [] } = {}) {
  const sets = revisionSets.map((s) => s.name);
  const L = ['<?xml version="1.0" encoding="UTF-8" standalone="no" ?>', '<FinalDraft DocumentType="Script" Template="No" Version="5">', '  <Content>'];
  const starts = new Map();
  let pos = 0;
  for (const el of printable(doc)) {
    const t = displayText(el);
    starts.set(el.id, [pos, t.length]);
    pos += t.length + 1;
    const num = el.type === 'scene' && el.sceneNumber ? ` Number="${xmlEsc(el.sceneNumber)}"` : '';
    const rid = el.revision && sets.includes(el.revision) ? ` RevisionID="${sets.indexOf(el.revision) + 1}"` : '';
    L.push(`    <Paragraph Type="${FD_TYPE[el.type] || 'General'}"${num}>`, `      <Text${rid}>${xmlEsc(t)}</Text>`, '    </Paragraph>');
  }
  L.push('  </Content>');
  const tp = doc.titlePage || {};
  if (titleLines(tp).length) {
    L.push('  <TitlePage>', '    <Content>');
    const para = (text, align = 'Center') => L.push(`      <Paragraph Alignment="${align}" Type="Text">`, `        <Text>${xmlEsc(text)}</Text>`, '      </Paragraph>');
    for (const k of ['title', 'credit', 'author', 'source']) if (String(tp[k] ?? '').trim()) para(k === 'title' ? String(tp[k]).toUpperCase() : tp[k]);
    for (const line of String(tp.contact ?? '').split('\n').filter((x) => x.trim())) para(line.trim(), 'Left');
    if (String(tp.draftDate ?? '').trim()) para(tp.draftDate, 'Right');
    L.push('    </Content>', '  </TitlePage>');
  }
  if (sets.length) {
    L.push(`  <Revisions ActiveSet="${sets.length}" RevisionMode="No" RevisionsShown="All" ShowAllMarks="Yes" ShowAllSets="Yes">`);
    revisionSets.forEach((s, i) => L.push(`    <Revision Color="${fdColor(revisionInk(s.name))}" FullRevision="No" ID="${i + 1}" Mark="*" Name="${xmlEsc(s.name)} Rev." PageColor="${fdColor(revisionTint(s.name))}" Style=""/>`));
    L.push('  </Revisions>');
  }
  if (withNotes) {
    const roots = comments.filter((c) => !c.parent_id && starts.has(c.element_id));
    if (roots.length) {
      L.push('  <ScriptNotes>');
      roots.forEach((c, i) => {
        const [at, len] = starts.get(c.element_id);
        const replies = comments.filter((r) => r.parent_id === c.id);
        L.push(`    <ScriptNote Color="#FFFFF2F26464" Date="${xmlEsc(String(c.created_at || '').slice(0, 10))}" ID="${i + 1}" Name="${xmlEsc(c.author_name || '')}" Range="${at},${Math.max(1, len)}">`);
        L.push('      <Paragraph>', `        <Text>${xmlEsc(c.body)}${c.resolved_at ? ' (resolved)' : ''}</Text>`, '      </Paragraph>');
        for (const r of replies) L.push('      <Paragraph>', `        <Text>${xmlEsc(`${r.author_name || 'Reply'}: ${r.body}`)}</Text>`, '      </Paragraph>');
        L.push('    </ScriptNote>');
      });
      L.push('  </ScriptNotes>');
    }
  }
  L.push('</FinalDraft>');
  return L.join('\n') + '\n';
}

function fdxParagraphs(xml) {
  return [...xml.matchAll(/<Paragraph\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Paragraph>)/g)].map((m) => ({
    type: /\bType="([^"]*)"/.exec(m[1])?.[1] || '',
    number: /\bNumber="([^"]*)"/.exec(m[1])?.[1] || '',
    align: /\bAlignment="([^"]*)"/.exec(m[1])?.[1] || '',
    text: xmlDecode([...(m[2] || '').matchAll(/<Text\b[^>]*?(?:\/>|>([\s\S]*?)<\/Text>)/g)].map((t) => t[1] || '').join('')).replace(/\s*\n\s*/g, ' '),
  }));
}

/** Guesses the title page fields from its lines, in order. */
function guessTitlePage(lines) {
  const tp = emptyTitlePage();
  const rest = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (!t) continue;
    if (!tp.title) { tp.title = t; continue; }
    if (!tp.credit && /^((written|screenplay|story|teleplay)\s+)?by$/i.test(t)) { tp.credit = t; continue; }
    if (tp.credit && !tp.author && !/^based on/i.test(t)) { tp.author = t; continue; }
    if (!tp.source && /^(based on|from the)\b/i.test(t)) { tp.source = t; continue; }
    if (!tp.draftDate && /draft|revis|\b(19|20)\d\d\b|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/i.test(t) && !/@/.test(t)) { tp.draftDate = t; continue; }
    rest.push(t);
  }
  tp.contact = rest.join('\n').slice(0, 600);
  return tp;
}

export function fromFdx(xml) {
  const text = String(xml);
  const tpXml = /<TitlePage\b[^>]*>([\s\S]*?)<\/TitlePage>/.exec(text)?.[1] || '';
  const body = text.replace(/<TitlePage\b[\s\S]*?<\/TitlePage>/g, '').replace(/<ScriptNotes\b[\s\S]*?<\/ScriptNotes>/g, '');
  const content = /<Content\b[^>]*>([\s\S]*?)<\/Content>/.exec(body)?.[1] ?? body;
  const elements = [];
  for (const p of fdxParagraphs(content)) {
    const type = FD_BACK[p.type] || 'general';
    if (!p.text.trim() && type !== 'scene') continue;
    const extra = {};
    if (type === 'scene' && p.number) extra.sceneNumber = p.number.trim().toUpperCase();
    if (type === 'scene' && /^omitted$/i.test(p.text.trim()) && p.number) extra.omitted = true;
    elements.push(makeElement(type, p.text.trim(), extra));
  }
  if (!elements.length) elements.push(makeElement('scene'));
  return { titlePage: guessTitlePage(fdxParagraphs(tpXml).map((p) => p.text)), elements };
}

// --- Word (.docx), a minimal WordprocessingML package --------------------------------------------------------

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DOCX_STYLE = { scene: 'SceneHeading', action: 'Action', character: 'Character', parenthetical: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition', shot: 'Shot', general: 'General' };
const TW = 1440; // twips per inch

function docxStyles() {
  const st = (id, name, next, pPr, caps) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="${next}"/><w:qFormat/><w:pPr>${pPr}</w:pPr>${caps ? '<w:rPr><w:caps/></w:rPr>' : ''}</w:style>`;
  const sp = (type) => `<w:spacing w:before="${LAYOUT[type].before * 240}" w:after="0"/>`;
  const ind = (left, right = 0) => `<w:ind w:left="${Math.round(left * TW)}" w:right="${Math.round(right * TW)}"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:eastAsia="Courier New" w:cs="Courier New"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${st('SceneHeading', 'Scene Heading', 'Action', `<w:keepNext/>${sp('scene')}${ind(0)}`, true)}
${st('Action', 'Action', 'Action', `${sp('action')}${ind(0)}`, false)}
${st('Character', 'Character', 'Dialogue', `<w:keepNext/>${sp('character')}${ind(2.2)}`, true)}
${st('Parenthetical', 'Parenthetical', 'Dialogue', `<w:keepNext/>${sp('parenthetical')}${ind(1.6, 2.1)}`, false)}
${st('Dialogue', 'Dialogue', 'Character', `${sp('dialogue')}${ind(1.0, 1.5)}`, false)}
${st('Transition', 'Transition', 'SceneHeading', `${sp('transition')}<w:jc w:val="right"/>`, true)}
${st('Shot', 'Shot', 'Action', `<w:keepNext/>${sp('shot')}${ind(0)}`, true)}
${st('General', 'General', 'General', `${sp('general')}${ind(0)}`, false)}
<w:style w:type="paragraph" w:styleId="TitlePage"><w:name w:val="Title Page"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr></w:style>
</w:styles>`;
}

/** A Word document with screenplay styles (Courier 12, 1.5in left margin, dialogue and character indents). */
export function toDocx(doc) {
  const run = (t) => `<w:r><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`;
  const P = [];
  const tp = doc.titlePage || {};
  if (titleLines(tp).length) {
    const tpara = (t, before, align = 'center') => P.push(`<w:p><w:pPr><w:pStyle w:val="TitlePage"/><w:spacing w:before="${before}"/><w:jc w:val="${align}"/></w:pPr>${run(t)}</w:p>`);
    if (tp.title) tpara(String(tp.title).toUpperCase(), 4320);
    if (tp.credit) tpara(tp.credit, 480);
    if (tp.author) tpara(tp.author, 240);
    if (tp.source) tpara(tp.source, 480);
    if (tp.draftDate) tpara(tp.draftDate, 2880, 'right');
    String(tp.contact || '').split('\n').filter((l) => l.trim()).forEach((l, i) => tpara(l.trim(), i ? 0 : 480, 'left'));
    P.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  }
  for (const el of printable(doc)) {
    const t = displayText(el);
    const num = el.type === 'scene' && el.sceneNumber;
    const pPr = `<w:pPr><w:pStyle w:val="${DOCX_STYLE[el.type] || 'General'}"/>${num ? `<w:ind w:left="0" w:hanging="${TW / 2}"/>` : ''}</w:pPr>`;
    P.push(`<w:p>${pPr}${num ? `${run(el.sceneNumber)}<w:r><w:tab/></w:r>` : ''}${run(t)}${el.revision ? `<w:r><w:tab/><w:t>*</w:t></w:r>` : ''}</w:p>`);
  }
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}"><w:body>${P.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="2160" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'word/document.xml': document,
    'word/styles.xml': docxStyles(),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

// --- RTF ---------------------------------------------------------------------------------------------------------

const CP1252_BACK = { '‘': "\\'91", '’': "\\'92", '“': "\\'93", '”': "\\'94", '–': "\\'96", '—': "\\'97", '…': "\\'85" };
function rtfEsc(s) {
  let out = '';
  for (const ch of String(s)) {
    if (ch === '\\' || ch === '{' || ch === '}') out += `\\${ch}`;
    else if (CP1252_BACK[ch]) out += CP1252_BACK[ch];
    else { const c = ch.codePointAt(0); if (c < 128) out += ch; else if (c < 0x10000) out += `\\u${c > 32767 ? c - 65536 : c}?`; else out += '?'; }
  }
  return out;
}

export function toRtf(doc) {
  const L = ['{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fmodern\\fcharset0 Courier New;}}', '\\paperw12240\\paperh15840\\margl2160\\margr1440\\margt1440\\margb1440\\f0\\fs24'];
  const tp = doc.titlePage || {};
  if (titleLines(tp).length) {
    if (tp.title) L.push(`\\pard\\qc\\sb4320 ${rtfEsc(String(tp.title).toUpperCase())}\\par`);
    if (tp.credit) L.push(`\\pard\\qc\\sb480 ${rtfEsc(tp.credit)}\\par`);
    if (tp.author) L.push(`\\pard\\qc\\sb240 ${rtfEsc(tp.author)}\\par`);
    if (tp.source) L.push(`\\pard\\qc\\sb480 ${rtfEsc(tp.source)}\\par`);
    if (tp.draftDate) L.push(`\\pard\\qr\\sb2880 ${rtfEsc(tp.draftDate)}\\par`);
    for (const l of String(tp.contact || '').split('\n').filter((x) => x.trim())) L.push(`\\pard\\ql ${rtfEsc(l.trim())}\\par`);
    L.push('\\page');
  }
  const width = 6 * TW;
  // One paragraph reset, then each paragraph sets all its own properties (some readers read every reset as a blank line).
  L.push('\\pard');
  for (const el of printable(doc)) {
    const lay = LAYOUT[el.type] || LAYOUT.action;
    const li = Math.round(lay.indent * TW);
    const ri = lay.right ? 0 : Math.max(0, width - li - lay.width * 144);
    const num = el.type === 'scene' && el.sceneNumber ? `${rtfEsc(el.sceneNumber)}\\tab  ` : '';
    const fi = num ? `\\fi-${TW / 2}` : '\\fi0';
    L.push(`${lay.right ? '\\qr' : '\\ql'}\\li${li}\\ri${ri}${fi}\\sb${lay.before * 240} ${num}${rtfEsc(displayText(el))}${el.revision ? '\\tab  *' : ''}\\par`);
  }
  L.push('}');
  return L.join(''); // RTF ignores raw line breaks, but some readers don't
}

// --- HTML, plain text, CSV and JSON ------------------------------------------------------------------------------

const HTML_CLASS = { scene: 'scene-heading', action: 'action', character: 'character', parenthetical: 'parenthetical', dialogue: 'dialogue', transition: 'transition', shot: 'shot', general: 'general' };

/** A web page with screenplay layout. */
export function toHtml(doc, { title } = {}) {
  const tp = doc.titlePage || {};
  const name = title || tp.title || 'Screenplay';
  const body = printable(doc).map((el) => {
    const n = el.type === 'scene' && el.sceneNumber ? htmlEsc(el.sceneNumber) : '';
    const rev = el.revision ? `<span class="rev" title="${htmlEsc(el.revision)} revision">*</span>` : '';
    return `<p class="${HTML_CLASS[el.type]}">${n ? `<span class="num-l">${n}</span>` : ''}${htmlEsc(displayText(el))}${n ? `<span class="num-r">${n}</span>` : ''}${rev}</p>`;
  }).join('\n');
  const tpHtml = titleLines(tp).length ? `<section class="page title-page">
<h1>${htmlEsc(String(tp.title || '').toUpperCase())}</h1>
${tp.credit ? `<p class="credit">${htmlEsc(tp.credit)}</p>` : ''}${tp.author ? `<p class="author">${htmlEsc(tp.author)}</p>` : ''}${tp.source ? `<p class="source">${htmlEsc(tp.source)}</p>` : ''}
${tp.contact ? `<p class="contact">${htmlEsc(tp.contact)}</p>` : ''}${tp.draftDate ? `<p class="draft-date">${htmlEsc(tp.draftDate)}</p>` : ''}
</section>` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${htmlEsc(name)}</title>
<style>
body{margin:0;background:#e9e6de;color:#111}
.page{background:#fff;max-width:8.5in;margin:24px auto;padding:1in 1in 1in 1.5in;box-sizing:border-box;font:12pt/1.2 "Courier Prime","Courier New",Courier,monospace;box-shadow:0 4px 20px rgba(0,0,0,.15)}
.page p{margin:0;white-space:pre-wrap;position:relative}
.title-page{min-height:11in;position:relative;text-align:center}
.title-page h1{font:inherit;margin:3in 0 0;text-decoration:underline}
.title-page .credit{margin-top:2.4em}.title-page .author{margin-top:1.2em}.title-page .source{margin-top:2.4em}
.title-page .contact{position:absolute;left:1.5in;bottom:1in;text-align:left}.title-page .draft-date{position:absolute;right:1in;bottom:1in}
.scene-heading{margin-top:2.4em !important;text-transform:uppercase}
.action,.general{margin-top:1.2em !important}
.character{margin:1.2em 0 0 36.6% !important;text-transform:uppercase}
.parenthetical{margin:0 35% 0 26.6% !important}
.dialogue{margin:0 25% 0 16.6% !important}
.transition{margin-top:1.2em !important;text-align:right;text-transform:uppercase}
.shot{margin-top:1.2em !important;text-transform:uppercase}
.script > p:first-child{margin-top:0 !important}
.num-l{position:absolute;right:calc(100% + .4in)}.num-r{position:absolute;left:calc(100% + .25in)}
.rev{position:absolute;left:calc(100% + .7in)}
@media (max-width:700px){.page{padding:24px 16px 24px 44px}.num-l{right:calc(100% + 8px)}.num-r,.rev{display:none}}
@media print{body{background:#fff}.page{box-shadow:none;margin:0;max-width:none}}
</style>
</head>
<body>
${tpHtml}
<main class="page script">
${body}
</main>
</body>
</html>
`;
}

/** Plain text laid out with spaces, like a typed page. */
export function toText(doc) {
  const out = [];
  const tp = doc.titlePage || {};
  const center = (s) => ' '.repeat(Math.max(0, Math.floor((66 - s.length) / 2))) + s;
  if (titleLines(tp).length) {
    out.push('', '', '', '');
    if (tp.title) out.push(center(String(tp.title).toUpperCase()), '');
    if (tp.credit) out.push(center(tp.credit));
    if (tp.author) out.push(center(tp.author), '');
    if (tp.source) out.push(center(tp.source), '');
    if (tp.draftDate) out.push('', center(tp.draftDate));
    for (const l of String(tp.contact || '').split('\n').filter((x) => x.trim())) out.push('      ' + l.trim());
    out.push('', '', '');
  }
  let first = true;
  for (const el of printable(doc)) {
    const lay = LAYOUT[el.type] || LAYOUT.action;
    if (!first) for (let k = 0; k < lay.before; k++) out.push('');
    first = false;
    const rows = wrap(displayText(el), lay.width);
    rows.forEach((r, i) => {
      if (lay.right) out.push(' '.repeat(6 + Math.max(0, 60 - r.length)) + r);
      else if (el.type === 'scene' && i === 0) out.push((el.sceneNumber || '').padEnd(6) + r);
      else out.push(' '.repeat(6 + Math.round(lay.indent * 10)) + r);
    });
  }
  return out.join('\n') + '\n';
}

/** Reads plain text: laid out with spaces (like toText or a PDF copy), or else read like Fountain. */
export function fromText(text) {
  const lines = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/\f/g, '\n').replace(/\t/g, '    ').split('\n');
  const indent = (l) => /^ */.exec(l)[0].length;
  const first = lines.findIndex((l) => HEADING_START.test(l.trim().replace(/^\d+[A-Z]*\s+/, '')));
  if (first < 0) return fromFountain(text);
  const headingText0 = lines[first].trim().replace(/^\d+[A-Z]*\s+/, '');
  const base = lines[first].indexOf(headingText0);
  const body = lines.slice(first).filter((l) => l.trim());
  if (body.filter((l) => indent(l) - base >= 8).length < body.length * 0.15) return fromFountain(text);
  const titlePage = first > 0 ? guessTitlePage(lines.slice(0, first)) : emptyTitlePage();
  const elements = [];
  let mode = null, prevBlank = true;
  const last = () => elements[elements.length - 1];
  for (const raw of lines.slice(Math.max(0, first))) {
    const line = raw.trim();
    if (!line) { mode = null; prevBlank = true; continue; }
    const rel = indent(raw) - base;
    const numbered = /^(\d+[A-Z]*)\s+(.*)$/.exec(line);
    const inGutter = Boolean(numbered) && rel < 0; // only scene headings carry a number in the left margin
    const headingText = numbered && (inGutter || HEADING_START.test(numbered[2])) ? numbered[2] : line;
    if (rel < 4 && prevBlank && (inGutter || HEADING_START.test(headingText))) {
      const extra = numbered && headingText !== line ? { sceneNumber: numbered[1] } : {};
      elements.push(makeElement('scene', headingText.replace(/\s+\d+[A-Z]*$/, ''), extra));
      mode = null;
    } else if (rel >= 30 && /^[A-Z0-9 .'’-]+:$|^FADE OUT\.?$/.test(line)) {
      elements.push(makeElement('transition', line)); mode = null;
    } else if (rel >= 18 && prevBlank && looksLikeCue(line)) {
      elements.push(makeElement('character', line)); mode = 'dialogue';
    } else if (mode && rel >= 13 && (line.startsWith('(') || (last()?.type === 'parenthetical' && !last().text.endsWith(')')))) {
      if (!line.startsWith('(') && last()?.type === 'parenthetical') last().text += ` ${line}`; else elements.push(makeElement('parenthetical', line));
    } else if (mode && rel >= 7) {
      if (last()?.type === 'dialogue' && !prevBlank) last().text += ` ${line}`; else elements.push(makeElement('dialogue', line));
    } else if (last()?.type === 'action' && !prevBlank) {
      last().text += ` ${line}`;
    } else {
      elements.push(makeElement('action', line)); mode = null;
    }
    prevBlank = false;
  }
  if (!elements.length) elements.push(makeElement('scene'));
  return { titlePage, elements };
}

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

/** One row per line: scene number, type, text, revision. */
export function toCsv(doc) {
  const rows = [['Scene', 'Type', 'Text', 'Revision'].map(csvCell).join(',')];
  let scene = '';
  for (const el of printable(doc)) {
    if (el.type === 'scene') scene = el.sceneNumber || '';
    rows.push([scene, TYPE_LABELS[el.type], displayText(el), el.revision || ''].map(csvCell).join(','));
  }
  return '﻿' + rows.join('\r\n') + '\r\n';
}

/** The full model, for backups and other apps. */
export function toJson(doc, { title = '', scenesLocked = false, revisionSets = [], comments = [] } = {}) {
  return JSON.stringify({
    app: 'IFC Production Workflow', format: 'ifc-screenplay', version: 1, exportedAt: new Date().toISOString(),
    title, scenesLocked, revisionSets, titlePage: doc.titlePage, elements: doc.elements,
    comments: comments.map((c) => ({ id: c.id, elementId: c.element_id, parentId: c.parent_id || null, author: c.author_name || '', body: c.body, createdAt: c.created_at, resolved: Boolean(c.resolved_at) })),
  }, null, 2);
}

export function fromJson(text) {
  let v;
  try { v = JSON.parse(String(text)); } catch { throw new Error('That JSON file could not be read.'); }
  if (!v || !Array.isArray(v.elements)) throw new Error('That JSON file is not a script from this app.');
  return cleanDoc(v);
}

// --- Celtx (old .celtx project zip): best effort ------------------------------------------------------------

const CELTX_CLASS = { scene: 'sceneheading', action: 'action', character: 'character', parenthetical: 'parenthetical', dialogue: 'dialog', transition: 'transition', shot: 'shot', general: 'action' };

/** An old-style Celtx project: project.rdf plus the script as Celtx's HTML. Best effort: check it opens. */
export function toCeltx(doc, { title } = {}) {
  const name = title || doc.titlePage?.title || 'Screenplay';
  const html = `<html>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<title>${htmlEsc(name)}</title>
</head>
<body>
${printable(doc).map((el) => `<p class="${CELTX_CLASS[el.type]}">${htmlEsc(displayText(el))}</p>`).join('\n')}
</body>
</html>
`;
  const rdf = `<?xml version="1.0"?>
<RDF:RDF xmlns:RDF="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:NC="http://home.netscape.com/NC-rdf#" xmlns:cx="http://celtx.com/NS/v1/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <RDF:Seq RDF:about="http://celtx.com/res/root">
    <RDF:li RDF:resource="http://celtx.com/res/script1"/>
  </RDF:Seq>
  <cx:Project RDF:about="http://celtx.com/project/ifc" dc:title="${xmlEsc(name)}" cx:projectRoot="http://celtx.com/res/root"/>
  <cx:ScriptDocument RDF:about="http://celtx.com/res/script1" dc:title="${xmlEsc(name)}" dc:creator="${xmlEsc(doc.titlePage?.author || '')}" dc:date="${iso()}" cx:localFile="script-1.html" cx:doctype="http://celtx.com/NS/v1/ScriptDocument"/>
</RDF:RDF>
`;
  return zipSync({ 'project.rdf': strToU8(rdf), 'script-1.html': strToU8(html) });
}

// --- PDF: a print view with screenplay margins, saved as PDF from the browser's print dialog ---------------------

/**
 * HTML for printing: Letter pages, Courier 12, 1.5in left and 1in other margins, page numbers from page 2,
 * scene numbers on both sides, revision asterisks in the right margin, and a revision header (and, if asked,
 * a tinted page) on pages that carry revisions.
 */
export function toPrintHtml(doc, { title, revisionSets = [], colorPages = false, sceneNumbers = true } = {}) {
  const tp = doc.titlePage || {};
  const name = title || tp.title || 'Screenplay';
  const pages = paginate(doc.elements);
  const dateOf = (n) => { const s = revisionSets.find((x) => x.name === n); return s?.startedAt ? new Date(s.startedAt).toLocaleDateString('en-US') : ''; };
  const parts = [];
  if (titleLines(tp).length) {
    parts.push(`<section class="page tp">
<div class="tp-main"><div>${htmlEsc(String(tp.title || '').toUpperCase())}</div>${tp.credit ? `<div class="gap">${htmlEsc(tp.credit)}</div>` : ''}${tp.author ? `<div>${htmlEsc(tp.author)}</div>` : ''}${tp.source ? `<div class="gap">${htmlEsc(tp.source)}</div>` : ''}</div>
${tp.contact ? `<div class="tp-contact">${htmlEsc(tp.contact)}</div>` : ''}${tp.draftDate ? `<div class="tp-date">${htmlEsc(tp.draftDate)}</div>` : ''}
</section>`);
  }
  pages.forEach((p, i) => {
    const rev = latestRevision(p.map((b) => b.el), revisionSets);
    const style = rev && colorPages ? ` style="background:${revisionTint(rev)}"` : '';
    const rows = [];
    for (const b of p) {
      const lay = LAYOUT[b.el.type] || LAYOUT.action;
      for (let k = 0; k < b.before; k++) rows.push('<div class="r"></div>');
      b.rows.forEach((r, j) => {
        const n = sceneNumbers && j === 0 && b.el.type === 'scene' && b.el.sceneNumber ? htmlEsc(b.el.sceneNumber) : '';
        const st = lay.right ? ' style="text-align:right"' : lay.indent ? ` style="padding-left:${lay.indent}in"` : '';
        rows.push(`<div class="r"${st}>${n ? `<span class="sl">${n}</span>` : ''}${htmlEsc(r)}${n ? `<span class="sr">${n}</span>` : ''}${b.el.revision ? '<span class="rv">*</span>' : ''}</div>`);
      });
    }
    parts.push(`<section class="page"${style}>${rev ? `<div class="rh">${htmlEsc(rev)} Rev.${dateOf(rev) ? ` ${htmlEsc(dateOf(rev))}` : ''}</div>` : ''}${i > 0 ? `<div class="pn">${i + 1}.</div>` : ''}
${rows.join('\n')}
</section>`);
  });
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${htmlEsc(name)}</title>
<style>
@page{size:8.5in 11in;margin:0}
html,body{margin:0;padding:0;background:#8a8579}
.page{width:8.5in;height:11in;box-sizing:border-box;padding:1in 1in 0 1.5in;position:relative;background:#fff;color:#000;margin:0 auto .25in;overflow:hidden;break-after:page;page-break-after:always;font-family:"Courier Prime","Courier New",Courier,monospace;font-size:12pt;line-height:12pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page:last-child{break-after:auto;page-break-after:auto}
.r{white-space:pre;height:12pt;position:relative}
.sl{position:absolute;left:-.85in}.sr{position:absolute;left:6.15in}.rv{position:absolute;left:6.6in}
.pn{position:absolute;top:.5in;right:1in}.rh{position:absolute;top:.5in;left:1.5in}
.tp-main{position:absolute;top:3.5in;left:1.5in;right:1in;text-align:center}.tp-main .gap{margin-top:24pt}.tp-main div+div{margin-top:12pt}
.tp-contact{position:absolute;left:1.5in;bottom:1in;white-space:pre-line}.tp-date{position:absolute;right:1in;bottom:1in}
@media print{html,body{background:none}.page{margin:0}}
</style>
</head>
<body>
${parts.join('\n')}
</body>
</html>
`;
}

// --- reading files and Script & Breakdown scenes -------------------------------------------------------------

/** Reads a text-based script file by its extension: .fdx, .fountain/.spmd/.md, .txt or .json. */
export function importScreenplay(filename, text) {
  const ext = String(filename).toLowerCase().split('.').pop();
  if (ext === 'fdx') return fromFdx(text);
  if (ext === 'json') return fromJson(text);
  if (ext === 'txt') return fromText(text);
  return fromFountain(text);
}

/**
 * Turns Script & Breakdown scenes (heading + body text) back into lines. The body text doesn't say which lines
 * are dialogue, so lines after a character name count as dialogue until a blank line.
 */
export function fromBreakdownScenes(scenes) {
  const elements = [];
  for (const s of scenes || []) {
    elements.push(makeElement('scene', String(s.heading || [s.intExt, s.location, s.timeOfDay].filter(Boolean).join(' ')).trim()));
    let mode = null, prevBlank = true;
    for (const raw of String(s.body || '').split('\n')) {
      const line = raw.trim();
      if (!line) { mode = null; prevBlank = true; continue; }
      if (prevBlank && looksLikeCue(line) && !/[.!?]$/.test(line) && line.length <= 40) { elements.push(makeElement('character', line)); mode = 'dialogue'; }
      else if (mode) elements.push(makeElement(line.startsWith('(') ? 'parenthetical' : 'dialogue', line));
      else if (TRANSITION_TEXT.test(line)) elements.push(makeElement('transition', line));
      else elements.push(makeElement('action', line));
      prevBlank = false;
    }
  }
  if (!elements.length) elements.push(makeElement('scene'));
  return { titlePage: emptyTitlePage(), elements };
}

/** Every export format the editor offers. `kind` says how the UI delivers it. */
export const EXPORTS = [
  { id: 'pdf', label: 'PDF', ext: 'pdf', kind: 'print', note: 'Opens the print dialog. Choose Save as PDF.' },
  { id: 'fdx', label: 'Final Draft (.fdx)', ext: 'fdx', mime: 'application/xml', note: 'Opens in Final Draft, WriterDuet, Fade In and Highland.' },
  { id: 'fdx-notes', label: 'Final Draft with notes (.fdx)', ext: 'fdx', mime: 'application/xml', note: 'Comments come along as script notes.' },
  { id: 'fountain', label: 'Fountain (.fountain)', ext: 'fountain', mime: 'text/plain', note: 'Plain-text screenplay format. Opens in Highland, Slugline, WriterDuet and more.' },
  { id: 'docx', label: 'Word (.docx)', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', note: 'Courier 12 with screenplay indents.' },
  { id: 'rtf', label: 'Rich text (.rtf)', ext: 'rtf', mime: 'application/rtf', note: 'Opens in most word processors.' },
  { id: 'txt', label: 'Plain text (.txt)', ext: 'txt', mime: 'text/plain', note: 'Laid out with spaces.' },
  { id: 'html', label: 'Web page (.html)', ext: 'html', mime: 'text/html', note: 'For reading in a browser.' },
  { id: 'csv', label: 'Spreadsheet (.csv)', ext: 'csv', mime: 'text/csv', note: 'One row per line: scene, type, text.' },
  { id: 'json', label: 'Backup (.json)', ext: 'json', mime: 'application/json', note: 'Everything, for backups. Opens back up in this editor.' },
  { id: 'celtx', label: 'Celtx (.celtx)', ext: 'celtx', mime: 'application/zip', note: 'Best effort for older Celtx. Check that it opens.' },
];

/** Builds an export: { data: string | Uint8Array, filename, mime }. PDF returns print HTML for the UI to print. */
export function exportDoc(id, doc, opts = {}) {
  const f = EXPORTS.find((x) => x.id === id);
  if (!f) throw new Error('That export format is not available.');
  const filename = `${fileBase(opts.title || doc.titlePage?.title)}.${f.ext}`;
  const data = {
    pdf: () => toPrintHtml(doc, opts), fdx: () => toFdx(doc, opts), 'fdx-notes': () => toFdx(doc, { ...opts, withNotes: true }),
    fountain: () => toFountain(doc), docx: () => toDocx(doc), rtf: () => toRtf(doc), txt: () => toText(doc), html: () => toHtml(doc, opts),
    csv: () => toCsv(doc), json: () => toJson(doc, opts), celtx: () => toCeltx(doc, opts),
  }[id]();
  return { data, filename, mime: f.mime || 'text/html' };
}
