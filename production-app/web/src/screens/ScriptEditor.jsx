// Script Editor: write the screenplay right in the app, like WriterDuet. One line per element; Enter and Tab
// switch elements the screenplay way. Saves happen on their own every few seconds; if two people save at once,
// the writer chooses to combine both, keep theirs or keep their own. Comments, colored revisions, locked scene
// numbers, version history, every export format, and "Send to Script & Breakdown".
// Typing doesn't re-render the page: each line is its own editable box that React leaves alone while you type.
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { unzipSync, strFromU8 } from 'fflate';
import { get, post, put, patch, del } from '../api.js';
import { Avatar, ErrorNote, Loading, Pill, Toggle, useAction, useLoad, useToast, eighthsLabel } from '../ui.jsx';
import { parseScriptFile } from '../lib/scriptParse.js';
import * as SP from '../lib/screenplay.js';
import './ScriptEditor.css';
import { ScriptDone } from './Business.jsx';

const PLAIN = (() => { try { const d = document.createElement('div'); d.contentEditable = 'plaintext-only'; return d.contentEditable === 'plaintext-only'; } catch { return false; } })();
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = MAC ? '⌘' : 'Ctrl';
const TYPE_KEY = 'Ctrl'; // Cmd+number switches browser tabs on a Mac, so line types use Ctrl everywhere
const cloneEl = (e) => ({ ...e });
const cloneDoc = (d) => ({ titlePage: { ...SP.emptyTitlePage(), ...(d?.titlePage || {}) }, elements: (d?.elements || []).map(cloneEl) });
const openDoc = (projectId, id) => { window.location.hash = `#/project/${projectId}/editor${id ? `/${id}` : ''}`; };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const noteKey = (id) => `ifc-editor-note-${id}`;
const KIND = { created: 'Started', manual: 'Saved version', auto: 'Automatic', restore: 'Before a restore', revision: 'Before a revision set', lock: 'Before a scene number change' };

export default function ScriptEditor(props) {
  return (
    <>
      <ScriptDone project={props.project} modules={props.modules} reload={props.reload} />
      {props.sub ? <DocLoader key={props.sub} docId={props.sub} {...props} /> : <DocList {...props} />}
    </>
  );
}

// --- the list of scripts and starting a new one --------------------------------------------------------------

function DocList({ project, canEdit }) {
  const list = useLoad(() => get(`/api/projects/${project.id}/editor`), [project.id]);
  if (list.loading) return <Loading />;
  if (list.error) return <ErrorNote error={list.error} />;
  const { docs, scriptOn, scriptScenes } = list.data;
  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-h"><h3>Scripts</h3><span className="muted">{docs.length ? `${docs.length} in this project` : 'None yet'}</span></div>
        {docs.length > 0 ? (
          <div className="tscroll"><table>
            <thead><tr><th>Title</th><th>Pages</th><th>Scenes</th><th>Status</th><th>Last saved</th></tr></thead>
            <tbody>{docs.map((d) => (
              <tr key={d.id} className="click" onClick={() => openDoc(project.id, d.id)}>
                <td><a href={`#/project/${project.id}/editor/${d.id}`} onClick={(e) => e.stopPropagation()}><b>{d.title}</b></a></td>
                <td className="mono">{d.pageCount}</td>
                <td className="mono">{d.sceneCount}</td>
                <td><span className="se-tags">{d.scenesLocked && <Pill tone="info">Scenes locked</Pill>}{d.revision.active && <RevPill name={d.revision.current} />}</span></td>
                <td className="muted">{when(d.updatedAt)}{d.updatedByName ? ` by ${d.updatedByName}` : ''}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="panel-b muted">Write your screenplay here and it flows into your breakdown, shot list and call sheets. Start one below.</p>}
      </section>
      {canEdit && <NewScript project={project} scriptOn={scriptOn} scriptScenes={scriptScenes} />}
    </div>
  );
}

const TEXT_EXT = ['fdx', 'fountain', 'spmd', 'txt', 'md', 'json'];
async function readScriptFile(file) {
  const ext = file.name.toLowerCase().split('.').pop();
  if (TEXT_EXT.includes(ext)) return { doc: SP.importScreenplay(file.name, await file.text()), note: '' };
  if (ext === 'highland') {
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const key = Object.keys(files).find((k) => /\.(fountain|md|txt)$/i.test(k));
    if (!key) throw new Error('That Highland file has no screenplay text inside.');
    return { doc: SP.fromFountain(strFromU8(files[key])), note: '' };
  }
  const parsed = await parseScriptFile(file);
  if (!parsed.scenes.length) throw new Error('No scenes were found in that file. Check that it has scene headings like INT. KITCHEN - NIGHT.');
  return { doc: SP.fromBreakdownScenes(parsed.scenes), note: 'This kind of file doesn\'t say which lines are dialogue, so lines were sorted by their shape. Give it a read and fix any line that landed in the wrong place.' };
}

function NewScript({ project, scriptOn, scriptScenes }) {
  const [title, setTitle] = useState('');
  const [from, setFrom] = useState('blank');
  const file = useRef(null);
  const a = useAction();
  const create = async (content, source, filename, note) => {
    const name = title.trim() || content?.titlePage?.title?.trim() || (filename ? filename.replace(/\.[^.]+$/, '') : '') || project.title;
    const r = await post(`/api/projects/${project.id}/editor`, { title: name, content, source, filename });
    if (note) try { sessionStorage.setItem(noteKey(r.id), note); } catch { /* private window */ }
    openDoc(project.id, r.id);
  };
  const start = () => a.run(async () => {
    if (from === 'blank') return create(null, 'blank');
    const s = await get(`/api/projects/${project.id}/script`);
    const doc = SP.fromBreakdownScenes(s.scenes);
    doc.titlePage.title = title.trim() || project.title;
    return create(doc, 'breakdown', '', 'This draft was built from the Script & Breakdown scenes, which don\'t say which lines are dialogue. Give it a read and fix any line that landed in the wrong place.');
  });
  const importFile = (f) => a.run(async () => { const { doc, note } = await readScriptFile(f); await create(doc, 'import', f.name, note); });
  const choices = [['blank', 'Blank page', 'Start writing from FADE IN.'],
    ...(scriptOn && scriptScenes > 0 ? [['breakdown', 'From Script & Breakdown', `Use the ${scriptScenes} scenes already in this project.`]] : []),
    ['import', 'Import a file', 'Final Draft, Fountain, Highland, PDF, Word, RTF, Celtx, text or a backup.']];
  return (
    <section className="panel panel-b">
      <h3>Start a script</h3>
      <div className="field"><label htmlFor="se-new-title">Title</label><input id="se-new-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={project.title} /></div>
      <div className="choices" role="group" aria-label="How to start">{choices.map(([k, l, d]) => (
        <button key={k} type="button" className="choice" aria-pressed={from === k} onClick={() => setFrom(k)}><b>{l}</b><span>{d}</span></button>
      ))}</div>
      <input ref={file} type="file" hidden accept=".fdx,.fountain,.spmd,.txt,.md,.json,.highland,.fadein,.celtx,.docx,.rtf,.pdf,.html,.htm"
        onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); }} />
      <div className="row">
        {from === 'import'
          ? <button className="btn gold" type="button" disabled={a.busy} onClick={() => file.current.click()}>{a.busy ? 'Reading…' : 'Choose a file'}</button>
          : <button className="btn gold" type="button" disabled={a.busy} onClick={start}>{a.busy ? 'Setting up…' : 'Start writing'}</button>}
      </div>
      {from === 'import' && <p className="note">Files are read on your device. Final Draft, Fountain and backups keep every line exactly; PDF, Word and RTF are sorted by their shape, so give those a read.</p>}
      <ErrorNote error={a.error} />
    </section>
  );
}

function DocLoader(props) {
  const d = useLoad(() => get(`/api/editor/${props.docId}`), [props.docId]);
  if (d.loading) return <Loading />;
  if (d.error) return <div className="stack"><a href={`#/project/${props.project.id}/editor`}>Back to scripts</a><ErrorNote error={d.error} /></div>;
  return <Writer {...props} initial={d.data} />;
}

// --- caret helpers ---------------------------------------------------------------------------------------------

function textNodes(node) {
  const out = [];
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
  return out;
}
function selOffsets(node) {
  const sel = window.getSelection();
  const len = node.textContent.length;
  if (!sel || !sel.rangeCount) return { start: len, end: len };
  const r = sel.getRangeAt(0);
  if (!node.contains(r.startContainer)) return { start: len, end: len };
  const at = (c, o) => { const p = document.createRange(); p.selectNodeContents(node); p.setEnd(c, o); return p.toString().length; };
  return { start: at(r.startContainer, r.startOffset), end: node.contains(r.endContainer) ? at(r.endContainer, r.endOffset) : len };
}
const caretOffset = (node) => selOffsets(node).start;
function setCaret(node, offset) {
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  let left = Math.max(0, offset);
  const nodes = textNodes(node);
  if (!nodes.length) r.setStart(node, 0);
  else {
    let placed = false;
    for (const t of nodes) { if (left <= t.length) { r.setStart(t, left); placed = true; break; } left -= t.length; }
    if (!placed) { const t = nodes[nodes.length - 1]; r.setStart(t, t.length); }
  }
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}
/** Whether the caret is on the first or last visual row of a wrapped line (for moving up and down between lines). */
function caretRows(node) {
  const { start } = selOffsets(node);
  const len = node.textContent.length;
  const sel = window.getSelection();
  const rect = sel?.rangeCount ? sel.getRangeAt(0).getClientRects()[0] : null;
  if (!rect) return { first: start === 0 || !len, last: start === len || !len };
  const box = node.getBoundingClientRect();
  const lh = parseFloat(getComputedStyle(node).lineHeight) || 20;
  return { first: rect.top - box.top < lh * 0.75, last: box.bottom - rect.bottom < lh * 0.75 };
}

// --- one line of the script ------------------------------------------------------------------------------------

const PLACEHOLDER = { scene: 'INT. LOCATION - DAY', action: 'Action', character: 'CHARACTER', parenthetical: '(beat)', dialogue: 'Dialogue', transition: 'CUT TO:', shot: 'CLOSE ON', general: 'Text' };

const Line = memo(function Line({ el, label, rev, cmt, readOnly }) {
  const ref = useRef(null);
  useLayoutEffect(() => { const n = ref.current; if (n && n.textContent !== el.text) n.textContent = el.text; }, [el]);
  return (
    <div className={`se-line t-${el.type}${rev ? ' rev' : ''}${cmt ? ' has-cmt' : ''}${el.omitted ? ' omitted' : ''}`}>
      {label && <span className="se-num l" aria-hidden="true">{label}</span>}
      <div ref={ref} className="se-text" data-id={el.id} data-ph={PLACEHOLDER[el.type]} role="textbox" aria-label={SP.TYPE_LABELS[el.type]}
        contentEditable={readOnly ? 'false' : PLAIN ? 'plaintext-only' : 'true'} suppressContentEditableWarning spellCheck={el.type === 'action' || el.type === 'dialogue'} />
      {label && <span className="se-num r" aria-hidden="true">{label}</span>}
      {rev && <span className="se-rev" title={`${rev} revision`}>*</span>}
      {cmt > 0 && <button type="button" className="se-cmt" data-cmt={el.id} aria-label={`${cmt} open comment${cmt > 1 ? 's' : ''}`}>{cmt}</button>}
    </div>
  );
});

// --- the writing screen ----------------------------------------------------------------------------------------

function Writer({ project, docId, initial, canEdit, isProducer, me }) {
  const toast = useToast();
  const readOnly = !canEdit;
  const [meta, setMeta] = useState(initial.doc);
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const [els, setEls] = useState(() => initial.doc.content.elements.map(cloneEl));
  const elsRef = useRef(els);
  const [tp, setTp] = useState(() => cloneDoc(initial.doc.content).titlePage);
  const tpRef = useRef(tp);
  const baseRef = useRef(cloneDoc(initial.doc.content));
  const versionRef = useRef(initial.doc.version);
  const [status, setStatus] = useState('saved');
  const [saveError, setSaveError] = useState(null);
  const [conflict, setConflict] = useState(null);
  const conflictRef = useRef(null);
  const [newer, setNewer] = useState(null);
  const dirtyRef = useRef(false), savingRef = useRef(false), pendingRef = useRef(false);
  const editsRef = useRef(0), lastTypedRef = useRef(0), firstDirtyRef = useRef(0);
  const timer = useRef(null), tickTimer = useRef(null), typingRef = useRef(null);
  const undoRef = useRef([]), redoRef = useRef([]);
  const [tick, setTick] = useState(0);
  const [focusId, setFocusId] = useState(null);
  const focusIdRef = useRef(null);
  const [focusReq, setFocusReq] = useState(null);
  const [panel, setPanel] = useState(null);
  const [comments, setComments] = useState(initial.comments);
  const [presence, setPresence] = useState(initial.presence || []);
  const [ac, setAc] = useState(null);
  const acRef = useRef(null);
  acRef.current = ac;
  const pageRef = useRef(null);
  const [titleDraft, setTitleDraft] = useState(initial.doc.title);
  const [note, setNote] = useState(() => { try { const n = sessionStorage.getItem(noteKey(docId)); sessionStorage.removeItem(noteKey(docId)); return n; } catch { return null; } });
  const scriptOn = initial.scriptOn;

  const indexOf = (id) => elsRef.current.findIndex((e) => e.id === id);
  const nodeOf = (id) => pageRef.current?.querySelector(`.se-text[data-id="${id}"]`);
  const activeRev = () => (metaRef.current.revision?.active ? metaRef.current.revision.current : null);
  const scheduleTick = () => { clearTimeout(tickTimer.current); tickTimer.current = setTimeout(() => setTick((t) => t + 1), 350); };

  // --- saving --------------------------------------------------------------------------------------------------
  const saveRef = useRef(null);
  const markDirty = useCallback(() => {
    if (readOnly) return;
    editsRef.current++;
    lastTypedRef.current = Date.now();
    if (!dirtyRef.current) { dirtyRef.current = true; firstDirtyRef.current = Date.now(); }
    setStatus((s) => (s === 'conflict' || s === 'error' ? s : 'dirty'));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveRef.current(), Date.now() - firstDirtyRef.current > 8000 ? 300 : 1500);
  }, [readOnly]);

  const applyMarks = (marks) => {
    const m = new Map(marks.map(([id, n, r]) => [id, [n, r]]));
    let changed = false;
    const list = elsRef.current.map((e) => {
      if (!m.has(e.id)) return e;
      const [n, r] = m.get(e.id);
      if ((e.sceneNumber || '') === n && (!r || e.revision === r)) return e;
      changed = true;
      const c = { ...e };
      if (n) c.sceneNumber = n; else delete c.sceneNumber;
      if (r) c.revision = r;
      return c;
    });
    if (changed) { elsRef.current = list; setEls(list); }
  };

  const adopt = (doc) => {
    const d = cloneDoc(doc.content);
    elsRef.current = d.elements; setEls(d.elements);
    tpRef.current = d.titlePage; setTp(d.titlePage);
    baseRef.current = cloneDoc(doc.content);
    versionRef.current = doc.version;
    const { content, ...m } = doc; // eslint-disable-line no-unused-vars
    setMeta(m); setTitleDraft(m.title);
    undoRef.current = []; redoRef.current = [];
    setNewer(null);
  };

  saveRef.current = async ({ manual = false, resolved } = {}) => {
    if (readOnly || conflictRef.current) return false;
    if (savingRef.current) { pendingRef.current = true; return false; }
    if (!dirtyRef.current && !manual) return true;
    clearTimeout(timer.current);
    savingRef.current = true; setStatus('saving'); setSaveError(null);
    const content = { titlePage: { ...tpRef.current }, elements: elsRef.current.map(cloneEl) };
    const startEdits = editsRef.current;
    dirtyRef.current = false;
    try {
      const r = await put(`/api/editor/${docId}`, { baseVersion: versionRef.current, content, autosave: !manual, resolved });
      versionRef.current = r.version;
      setMeta((m) => ({ ...m, version: r.version, updatedAt: r.updatedAt, updatedByName: me?.name || m.updatedByName }));
      setNewer(null);
      if (r.content) {
        baseRef.current = cloneDoc(r.content);
        if (editsRef.current === startEdits) { const list = r.content.elements.map(cloneEl); elsRef.current = list; setEls(list); }
        else applyMarks(r.content.elements.filter((e) => e.sceneNumber || e.revision).map((e) => [e.id, e.sceneNumber || '', e.revision || '']));
      } else {
        const m = new Map((r.marks || []).map(([id, n, rv]) => [id, [n, rv]]));
        baseRef.current = { titlePage: content.titlePage, elements: content.elements.map((e) => {
          const [n, rv] = m.get(e.id) || ['', ''];
          const c = { ...e }; delete c.sceneNumber; delete c.revision; if (n) c.sceneNumber = n; if (rv) c.revision = rv; return c;
        }) };
        applyMarks(r.marks);
      }
      setStatus(dirtyRef.current ? 'dirty' : 'saved');
      return true;
    } catch (e) {
      dirtyRef.current = true;
      if (e.status === 409 && e.data?.latest) { conflictRef.current = e.data.latest; setConflict(e.data.latest); setStatus('conflict'); }
      else if (e.status && e.status < 500 && e.status !== 429) { setStatus('error'); setSaveError(e); }
      else { setStatus('offline'); clearTimeout(timer.current); timer.current = setTimeout(() => saveRef.current(), 10000); }
      return false;
    } finally {
      savingRef.current = false;
      if (pendingRef.current) { pendingRef.current = false; if (dirtyRef.current && !conflictRef.current) { clearTimeout(timer.current); timer.current = setTimeout(() => saveRef.current(), 400); } }
    }
  };

  /** Saves now and waits; true when everything is saved and nothing needs a choice. */
  const flush = async () => {
    clearTimeout(timer.current);
    for (let i = 0; savingRef.current && i < 100; i++) await sleep(100);
    if (dirtyRef.current) await saveRef.current({ manual: true });
    return !dirtyRef.current && !conflictRef.current;
  };

  const loadLatest = async (message) => {
    const d = await get(`/api/editor/${docId}`);
    if (dirtyRef.current || savingRef.current) return false;
    adopt(d.doc); setComments(d.comments); setPresence(d.presence || []);
    if (message) toast(message);
    return true;
  };

  // --- structure changes and undo ---------------------------------------------------------------------------
  const commit = (list, focus, { dirty = true } = {}) => {
    const next = metaRef.current.scenesLocked ? SP.keepOmitted(baseRef.current.elements, list) : list;
    elsRef.current = next; setEls(next);
    if (focus) setFocusReq({ ...focus, n: Math.random() });
    if (dirty) markDirty();
    scheduleTick();
  };
  const snap = () => {
    const id = focusIdRef.current; const node = id && nodeOf(id);
    return { els: elsRef.current.map(cloneEl), tp: { ...tpRef.current }, focus: id ? { id, offset: node ? caretOffset(node) : 0 } : null };
  };
  const pushUndo = () => { undoRef.current.push(snap()); if (undoRef.current.length > 200) undoRef.current.shift(); redoRef.current = []; clearTimeout(typingRef.current); typingRef.current = null; };
  const typingCheckpoint = () => {
    if (!typingRef.current) { undoRef.current.push(snap()); if (undoRef.current.length > 200) undoRef.current.shift(); redoRef.current = []; }
    clearTimeout(typingRef.current);
    typingRef.current = setTimeout(() => { typingRef.current = null; }, 900);
  };
  const restore = (from, to) => {
    const s = from.current.pop();
    if (!s) return;
    to.current.push(snap());
    clearTimeout(typingRef.current); typingRef.current = null;
    tpRef.current = s.tp; setTp(s.tp);
    commit(s.els, s.focus && s.els.some((e) => e.id === s.focus.id) ? s.focus : null);
  };
  const touch = (c) => { const r = activeRev(); if (r) c.revision = r; return c; };

  const setType = (id, type, opts = {}) => {
    const i = indexOf(id);
    if (i < 0) return;
    const el = elsRef.current[i];
    if (el.type === type || el.omitted) return;
    if (!opts.noUndo) pushUndo();
    const node = nodeOf(id);
    let offset = opts.caret ?? (node ? caretOffset(node) : el.text.length);
    let text = node ? node.textContent : el.text;
    if (type === 'parenthetical' && !text.trim()) { text = '()'; offset = 1; }
    if (el.type === 'parenthetical' && text.trim() === '()') { text = ''; offset = 0; }
    const c = touch({ ...el, type, text });
    if (type !== 'scene') { delete c.sceneNumber; delete c.omitted; }
    const list = elsRef.current.slice();
    list[i] = c;
    commit(list, { id, offset });
  };

  const enter = (node, shift) => {
    const i = indexOf(node.dataset.id);
    if (i < 0) return;
    const el = elsRef.current[i];
    const text = node.textContent;
    el.text = text;
    if (!text.trim() && !shift) { setType(el.id, SP.enterOnEmpty(el.type)); return; }
    pushUndo();
    const type = SP.typeOnEnter(el.type, text);
    const off = caretOffset(node);
    const list = elsRef.current.slice();
    if (off === 0 && text) {
      list.splice(i, 0, touch(SP.makeElement(type)));
      commit(list, { id: el.id, offset: 0 });
      return;
    }
    const left = text.slice(0, off).replace(/\s+$/, ''), right = text.slice(off).replace(/^\s+/, '');
    const nt = shift ? type : SP.nextType(type);
    const cur = { ...el, type, text: left };
    if (cur.text !== el.text || cur.type !== el.type) touch(cur);
    if (type !== 'scene') delete cur.sceneNumber;
    const fresh = touch(SP.makeElement(nt, nt === 'parenthetical' && !right ? '()' : right));
    list[i] = cur;
    list.splice(i + 1, 0, fresh);
    commit(list, { id: fresh.id, offset: fresh.text === '()' ? 1 : 0 });
  };

  const mergeUp = (i) => {
    if (i <= 0) return;
    const list = elsRef.current.slice();
    const cur = list[i], prev = list[i - 1];
    if (prev.omitted) { setFocusReq({ id: prev.id, offset: 0, n: Math.random() }); return; }
    pushUndo();
    const node = nodeOf(cur.id);
    const curText = node ? node.textContent : cur.text;
    list[i - 1] = curText ? touch({ ...prev, text: prev.text + curText }) : prev;
    list.splice(i, 1);
    commit(list, { id: prev.id, offset: prev.text.length });
  };
  const mergeDown = (i) => {
    const list = elsRef.current.slice();
    const cur = list[i], next = list[i + 1];
    if (!next || next.omitted) return;
    pushUndo();
    const node = nodeOf(cur.id);
    const curText = node ? node.textContent : cur.text;
    list[i] = touch({ ...cur, text: curText + next.text });
    list.splice(i + 1, 1);
    commit(list, { id: cur.id, offset: curText.length });
  };

  const acceptAc = (name, thenEnter) => {
    const a = acRef.current;
    setAc(null);
    const node = a && nodeOf(a.id);
    const i = a ? indexOf(a.id) : -1;
    if (!node || i < 0) return;
    typingCheckpoint();
    node.textContent = name;
    elsRef.current[i].text = name;
    touch(elsRef.current[i]);
    markDirty();
    setCaret(node, name.length);
    if (thenEnter) enter(node, false);
  };
  const updateAc = (node, el, names) => {
    const prefix = el.text.trim().toUpperCase();
    const items = prefix ? names.filter((n) => n.startsWith(prefix) && n !== prefix).slice(0, 6) : [];
    if (!items.length) { if (acRef.current) setAc(null); return; }
    const pr = pageRef.current.getBoundingClientRect(), nr = node.getBoundingClientRect();
    setAc({ id: el.id, items, index: 0, top: nr.bottom - pr.top + 2, left: nr.left - pr.left });
  };

  // --- scene list, pages, characters, comments --------------------------------------------------------------
  const info = useMemo(() => SP.outline(els, meta.scenesLocked), [els, tick, meta.scenesLocked]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => SP.characterNames(els), [els, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const namesRef = useRef(names);
  namesRef.current = names;
  const openCount = useMemo(() => {
    const m = new Map();
    for (const c of comments) if (!c.parent_id && !c.resolved_at) m.set(c.element_id, (m.get(c.element_id) || 0) + 1);
    return m;
  }, [comments]);
  const chunks = useMemo(() => {
    const out = [];
    let cur = { key: 'top', items: [] };
    for (const e of els) { if (e.type === 'scene' && cur.items.length) { out.push(cur); cur = { key: e.id, items: [] }; } else if (e.type === 'scene') cur.key = e.id; cur.items.push(e); }
    if (cur.items.length) out.push(cur);
    return out;
  }, [els]);
  const currentScene = useMemo(() => {
    const i = els.findIndex((e) => e.id === focusId);
    for (let k = i; k >= 0; k--) if (els[k].type === 'scene') return els[k].id;
    return null;
  }, [els, focusId]);

  // --- events on the page (delegated: one handler for every line) -------------------------------------------
  const handlers = useRef({});
  handlers.current = {
    keyDown(e) {
      const node = e.target.closest?.('.se-text');
      if (!node) return;
      const id = node.dataset.id;
      const i = indexOf(id);
      if (i < 0) return;
      const el = elsRef.current[i];
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const a = acRef.current;
      if (a && a.id === id && a.items.length) {
        if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); setAc({ ...a, index: (a.index + (k === 'ArrowDown' ? 1 : a.items.length - 1)) % a.items.length }); return; }
        if (k === 'Escape') { e.preventDefault(); setAc(null); return; }
        if (k === 'Tab' || (k === 'Enter' && !e.shiftKey)) { e.preventDefault(); acceptAc(a.items[a.index], k === 'Enter'); return; }
      }
      if (mod && k === 's') { e.preventDefault(); saveRef.current({ manual: true }); return; }
      if (readOnly) return;
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); restore(undoRef, redoRef); return; }
      if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); restore(redoRef, undoRef); return; }
      if ((e.ctrlKey || e.altKey) && /^[1-8]$/.test(k)) { e.preventDefault(); setType(id, SP.TYPES[Number(k) - 1]); return; }
      if (el.omitted) { if (!['ArrowUp', 'ArrowDown', 'Tab'].includes(k) && !mod) e.preventDefault(); }
      if (k === 'Enter') { e.preventDefault(); if (!el.omitted) enter(node, e.shiftKey); return; }
      if (k === 'Tab') { e.preventDefault(); setType(id, SP.tabType(el.type, e.shiftKey)); return; }
      const { start, end } = selOffsets(node);
      if (k === 'Backspace' && start === 0 && end === 0) { e.preventDefault(); mergeUp(i); return; }
      if (k === 'Delete' && start === end && start === node.textContent.length) { e.preventDefault(); mergeDown(i); return; }
      if ((k === 'ArrowUp' || k === 'ArrowDown') && !e.shiftKey && !mod) {
        const rows = caretRows(node);
        const to = elsRef.current[i + (k === 'ArrowUp' ? -1 : 1)];
        if (to && (k === 'ArrowUp' ? rows.first : rows.last)) { e.preventDefault(); setFocusReq({ id: to.id, offset: k === 'ArrowUp' ? 'end' : 0, n: Math.random() }); }
      }
    },
    input(e) {
      const node = e.target;
      if (!node.classList?.contains('se-text')) return;
      if (!PLAIN && /<[a-z]/i.test(node.innerHTML)) { const off = caretOffset(node); node.textContent = node.textContent; setCaret(node, off); }
      const i = indexOf(node.dataset.id);
      if (i < 0) return;
      const el = elsRef.current[i];
      typingCheckpoint();
      el.text = node.textContent.replace(/\n/g, ' ');
      touch(el);
      const t = SP.autoType(el.type, el.text);
      if (t !== el.type) setType(el.id, t, { caret: caretOffset(node), noUndo: true });
      else { markDirty(); scheduleTick(); }
      if (el.type === 'character' || t === 'character') updateAc(node, el, namesRef.current);
      else if (acRef.current) setAc(null);
    },
    paste(e) {
      const node = e.target.closest?.('.se-text');
      if (!node || readOnly) return;
      const text = e.clipboardData?.getData('text/plain');
      if (!text) return;
      e.preventDefault();
      if (!/\n/.test(text.trim())) { document.execCommand('insertText', false, text.replace(/\s+/g, ' ')); return; }
      const i = indexOf(node.dataset.id);
      if (i < 0) return;
      pushUndo();
      const el = elsRef.current[i];
      const { start, end } = selOffsets(node);
      const full = node.textContent;
      const parsed = SP.fromFountain(text, { titlePage: false }).elements.map(touch);
      const list = elsRef.current.slice();
      const before = full.slice(0, start), after = full.slice(end);
      const add = [...parsed];
      if (after.trim()) add.push(touch(SP.makeElement(el.type, after)));
      const repl = before.trim() ? [touch({ ...el, text: before }), ...add] : add;
      list.splice(i, 1, ...(repl.length ? repl : [el]));
      const last = parsed[parsed.length - 1];
      commit(list, last ? { id: last.id, offset: 'end' } : null);
      toast(`Pasted ${parsed.length} line${parsed.length === 1 ? '' : 's'}`);
    },
    focus(e) {
      const node = e.target.closest?.('.se-text');
      if (!node) return;
      focusIdRef.current = node.dataset.id;
      setFocusId(node.dataset.id);
    },
    blur() { setTimeout(() => { if (acRef.current && !pageRef.current?.contains(document.activeElement)) setAc(null); }, 150); },
    click(e) {
      const b = e.target.closest?.('[data-cmt]');
      if (b) { setPanel('comments'); setFocusReq({ id: b.dataset.cmt, offset: 0, n: Math.random() }); return; }
      if (e.target === pageRef.current && !readOnly) { const last = elsRef.current[elsRef.current.length - 1]; if (last) setFocusReq({ id: last.id, offset: 'end', n: Math.random() }); }
    },
  };
  const on = useMemo(() => Object.fromEntries(['keyDown', 'input', 'paste', 'focus', 'blur', 'click'].map((k) => [k, (e) => handlers.current[k](e)])), []);

  useLayoutEffect(() => {
    if (!focusReq) return;
    const node = nodeOf(focusReq.id);
    if (!node) return;
    node.focus({ preventScroll: true });
    setCaret(node, focusReq.offset === 'end' ? node.textContent.length : focusReq.offset || 0);
    const r = node.getBoundingClientRect();
    if (focusReq.center || r.top < 80 || r.bottom > window.innerHeight - 40) node.scrollIntoView({ block: focusReq.center ? 'center' : 'nearest' });
  }, [focusReq]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- presence heartbeat, leaving, unsaved warning ---------------------------------------------------------
  useEffect(() => {
    let stop = false;
    const beat = async () => {
      try {
        const r = await post(`/api/editor/${docId}/presence`, { editing: !readOnly && Date.now() - lastTypedRef.current < 60e3 });
        if (stop) return;
        setPresence(r.others || []);
        setMeta((m) => ({ ...m, scenesLocked: r.scenesLocked, revision: r.revision }));
        if (r.version > versionRef.current && !conflictRef.current) {
          if (!dirtyRef.current && !savingRef.current) await loadLatest(`${r.updatedByName || 'A teammate'} saved changes. You're looking at the latest.`);
          else setNewer({ name: r.updatedByName, at: r.updatedAt });
        }
      } catch { /* offline: try again on the next beat */ }
    };
    beat();
    const t = setInterval(beat, 20000);
    const warn = (e) => { if (dirtyRef.current || savingRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => {
      stop = true; clearInterval(t); window.removeEventListener('beforeunload', warn);
      clearTimeout(timer.current); clearTimeout(tickTimer.current);
      if (dirtyRef.current && !conflictRef.current) saveRef.current({ manual: true });
      post(`/api/editor/${docId}/presence`, { leaving: true }).catch(() => {});
    };
  }, [docId, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const list = elsRef.current;
    if (!readOnly && list.length === 1 && !list[0].text) setFocusReq({ id: list[0].id, offset: 0, n: 1 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // --- actions -------------------------------------------------------------------------------------------------
  const a = useAction();
  const resolve = (how) => a.run(async () => {
    const latest = conflictRef.current;
    if (!latest) return;
    const who = latest.updatedByName || 'your teammate';
    if (how === 'theirs') {
      if (!window.confirm(`Load ${who}'s version and drop the changes on your screen? Your unsaved changes will be lost.`)) return;
      conflictRef.current = null; setConflict(null); dirtyRef.current = false;
      adopt(latest); setStatus('saved');
      return;
    }
    if (how === 'mine' && !window.confirm(`Replace ${who}'s changes with yours? Their version is kept in History, so a producer can bring it back.`)) return;
    const mine = { titlePage: { ...tpRef.current }, elements: elsRef.current.map(cloneEl) };
    let doc = mine, conflicts = 0;
    if (how === 'merge') ({ doc, conflicts } = SP.mergeDocs(baseRef.current, mine, latest.content));
    conflictRef.current = null; setConflict(null);
    versionRef.current = latest.version;
    baseRef.current = cloneDoc(latest.content);
    const { content, ...m } = latest; // eslint-disable-line no-unused-vars
    setMeta(m);
    const d = cloneDoc(doc);
    tpRef.current = d.titlePage; setTp(d.titlePage);
    commit(d.elements, null);
    const ok = await saveRef.current({ manual: true, resolved: how === 'merge' ? 'merged' : 'kept_mine' });
    if (ok) toast(how === 'merge' ? (conflicts ? `Combined. ${conflicts} line${conflicts > 1 ? 's' : ''} you both changed kept your wording.` : 'Combined both sets of changes.') : 'Saved your version.');
  });

  const rename = () => {
    const t = titleDraft.trim();
    if (!t || t === meta.title || readOnly) { setTitleDraft(meta.title); return; }
    a.run(async () => { const r = await patch(`/api/editor/${docId}`, { title: t }); setMeta((m) => ({ ...m, title: r.title })); });
  };

  const goTo = (id) => setFocusReq({ id, offset: 0, center: true, n: Math.random() });
  const omitScene = (sceneId) => {
    if (!window.confirm('Omit this scene? Its lines are removed and an OMITTED heading keeps its number in the script.')) return;
    const i = indexOf(sceneId);
    if (i < 0) return;
    pushUndo();
    const list = elsRef.current;
    let j = i + 1;
    while (j < list.length && list[j].type !== 'scene') j++;
    commit([...list.slice(0, i), touch({ ...list[i], text: 'OMITTED', omitted: true }), ...list.slice(j)], null);
  };
  const setTitleField = (k, v) => {
    if (readOnly) return;
    if (!typingRef.current) pushUndo();
    const next = { ...tpRef.current, [k]: v };
    tpRef.current = next; setTp(next); markDirty();
  };
  const currentDoc = () => ({ titlePage: { ...tpRef.current }, elements: SP.numberScenes(elsRef.current.map(cloneEl), metaRef.current.scenesLocked) });

  const focused = els.find((e) => e.id === focusId);
  const rev = meta.revision?.active ? meta.revision.current : null;
  const typing = presence.filter((p) => p.editing);
  const STATUS = { saved: 'Saved', dirty: 'Unsaved changes', saving: 'Saving…', offline: 'Can\'t reach the server. Trying again…', error: 'Not saved', conflict: 'Needs your choice' };
  const tabs = [['scenes', 'Scenes'], ['comments', `Comments${openCount.size ? ` (${[...openCount.values()].reduce((x, y) => x + y, 0)})` : ''}`], ['history', 'History'], ['title', 'Title page'], ['export', 'Export'],
    ...(scriptOn && canEdit ? [['breakdown', 'Send to breakdown']] : []), ...(isProducer ? [['production', 'Production']] : []), ['keys', 'Keys']];

  return (
    <div className="se">
      <div className="se-bar">
        <a className="btn ghost sm" href={`#/project/${project.id}/editor`}>All scripts</a>
        <input className="se-title" type="text" value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} onBlur={rename}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} readOnly={readOnly} aria-label="Script title" />
        <span className={`se-status s-${status}`} role="status">{STATUS[status]}{status === 'saved' && meta.updatedAt ? <span className="muted"> · {when(meta.updatedAt)}</span> : null}</span>
        <span className="spacer" />
        {presence.length > 0 && (
          <span className="se-presence" title="Live cursors are coming later. For now the app saves every few seconds and helps you combine changes if two people save at once.">
            {presence.slice(0, 4).map((p) => <Avatar key={p.userId} name={p.name} size="sm" />)}
            <span className="muted">{typing.length ? `${typing.map((p) => p.name.split(' ')[0]).join(', ')} ${typing.length > 1 ? 'are' : 'is'} editing` : `${presence.map((p) => p.name.split(' ')[0]).join(', ')} ${presence.length > 1 ? 'are' : 'is'} reading`}</span>
          </span>
        )}
        {rev && <RevPill name={rev} label={`${rev} revisions`} />}
        {meta.scenesLocked && <Pill tone="info">Scene numbers locked</Pill>}
        {canEdit && (
          <select className="inp se-type" value={focused?.type || ''} disabled={!focused || focused.omitted} aria-label="Line type"
            onChange={(e) => focusIdRef.current && setType(focusIdRef.current, e.target.value)}>
            {!focused && <option value="">Line type</option>}
            {SP.TYPES.map((t, i) => <option key={t} value={t}>{SP.TYPE_LABELS[t]} ({TYPE_KEY}+{i + 1})</option>)}
          </select>
        )}
        {canEdit && <button className="btn sm" type="button" onClick={() => saveRef.current({ manual: true })} disabled={status === 'saving' || status === 'conflict'}>Save now</button>}
      </div>
      <nav className="se-tabs" aria-label="Script tools">{tabs.map(([t, l]) => (
        <button key={t} type="button" className={`btn sm${panel === t ? ' gold' : ' ghost'}${t === 'scenes' ? ' se-only-narrow' : ''}`} aria-pressed={panel === t} onClick={() => setPanel(panel === t ? null : t)}>{l}</button>
      ))}</nav>
      {canEdit && <p className="se-hints">Enter: next line · Tab: change line type · Shift+Tab: back · {TYPE_KEY}+1 to 8: pick a type · {MOD}+S: save · {MOD}+Z: undo</p>}
      {readOnly && <p className="note">You can read this script and its comments. A producer can make you an editor if you need to write in it.</p>}
      {note && <p className="note se-dismiss">{note} <button type="button" className="btn ghost sm" onClick={() => setNote(null)}>Got it</button></p>}
      {conflict && (
        <div className="se-conflict" role="alert">
          <div><b>{conflict.updatedByName || 'Someone else'} saved a newer version{conflict.updatedAt ? ` (${when(conflict.updatedAt)})` : ''}.</b>
            <p className="muted">Your changes are safe on this screen. Choose how to bring the two together.</p></div>
          <div className="row" style={{ marginTop: 0 }}>
            <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => resolve('merge')}>Combine both</button>
            <button className="btn sm" type="button" disabled={a.busy} onClick={() => resolve('mine')}>Keep mine</button>
            <button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => resolve('theirs')}>Use theirs</button>
          </div>
        </div>
      )}
      {newer && !conflict && <p className="note">{newer.name || 'A teammate'} saved changes while you were typing. When you save, you'll choose how to combine them. <button type="button" className="btn ghost sm" onClick={() => saveRef.current({ manual: true })}>Save and combine now</button></p>}
      {status === 'error' && <ErrorNote error={saveError} />}
      <ErrorNote error={a.error} />

      <div className={`se-grid${panel && panel !== 'scenes' ? ' with-panel' : ''}`}>
        <SceneNav info={info} current={currentScene} onGo={goTo} canOmit={canEdit && meta.scenesLocked} onOmit={omitScene} open={panel === 'scenes'} />
        <div className="se-paper-wrap">
          <div className="se-page" ref={pageRef} onKeyDown={on.keyDown} onInput={on.input} onPaste={on.paste} onFocus={on.focus} onBlur={on.blur} onClick={on.click}>
            {chunks.map((c) => (
              <div className="se-chunk" key={c.key}>
                {c.items.map((e) => (
                  <Fragment key={e.id}>
                    {info.pageStarts.has(e.id) && <div className="se-pb" aria-hidden="true">{info.pageStarts.get(e.id)}.</div>}
                    <Line el={e} label={e.type === 'scene' ? info.numbers.get(e.id) || '' : ''} rev={e.revision || ''} cmt={openCount.get(e.id) || 0} readOnly={readOnly || Boolean(e.omitted)} />
                  </Fragment>
                ))}
              </div>
            ))}
            {ac && (
              <ul className="se-ac" role="listbox" aria-label="Character names" style={{ top: ac.top, left: ac.left }}>
                {ac.items.map((n, i) => <li key={n} role="option" aria-selected={i === ac.index} onMouseDown={(e) => { e.preventDefault(); acceptAc(n, false); }}>{n}</li>)}
              </ul>
            )}
          </div>
          <p className="se-foot muted">{info.scenes.length} scene{info.scenes.length === 1 ? '' : 's'} · about {info.pageCount} page{info.pageCount === 1 ? '' : 's'}</p>
        </div>
        {panel && panel !== 'scenes' && (
          <aside className="se-side panel" aria-label="Script tools">
            <div className="panel-h"><h3>{tabs.find(([t]) => t === panel)?.[1]}</h3><button className="btn ghost sm" type="button" onClick={() => setPanel(null)}>Close</button></div>
            <div className="panel-b">
              {panel === 'comments' && <CommentsPanel docId={docId} comments={comments} setComments={setComments} els={els} focused={focused} canComment={canEdit} canModerate={isProducer} meId={me?.id} onGo={goTo} />}
              {panel === 'history' && <HistoryPanel docId={docId} canEdit={canEdit} isProducer={isProducer} flush={flush} onRestored={() => loadLatest('Restored. The script as it was just before is in History too.')} />}
              {panel === 'title' && <TitlePanel tp={tp} readOnly={readOnly} onChange={setTitleField} />}
              {panel === 'export' && <ExportPanel getDoc={currentDoc} meta={meta} comments={comments} />}
              {panel === 'breakdown' && <BreakdownPanel project={project} getDoc={currentDoc} meta={meta} pageCount={info.pageCount} flush={flush} />}
              {panel === 'production' && <ProductionPanel docId={docId} meta={meta} setMeta={setMeta} flush={flush} reload={loadLatest} />}
              {panel === 'keys' && <KeysPanel />}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function RevPill({ name, label }) {
  return <span className="pill se-rev-pill"><span className="se-swatch" style={{ background: SP.revisionTint(name), borderColor: SP.revisionInk(name) }} />{label || name}</span>;
}

// --- scene navigator -------------------------------------------------------------------------------------------

function SceneNav({ info, current, onGo, canOmit, onOmit, open }) {
  return (
    <nav className={`se-nav panel${open ? ' open' : ''}`} aria-label="Scenes">
      <div className="panel-h"><h3>Scenes</h3><span className="muted mono">{info.scenes.length} · {info.pageCount} pp</span></div>
      <div className="se-nav-list">
        {info.scenes.map((s) => (
          <div key={s.id} className="se-nav-row" aria-current={s.id === current ? 'true' : undefined}>
            <button type="button" className="se-nav-go" onClick={() => onGo(s.id)}>
              <span className="no">{s.number}</span>
              <span className="slug">{s.omitted ? 'OMITTED' : s.heading || 'New scene'}</span>
              <span className="pg">p{s.page}{s.omitted ? '' : ` · ${eighthsLabel(s.eighths)}`}</span>
            </button>
            {canOmit && !s.omitted && s.id === current && <button type="button" className="btn ghost sm se-omit" onClick={() => onOmit(s.id)}>Omit</button>}
          </div>
        ))}
        {!info.scenes.length && <p className="panel-b muted">Scenes show up here as you write headings like INT. KITCHEN - NIGHT.</p>}
      </div>
    </nav>
  );
}

// --- comments --------------------------------------------------------------------------------------------------

function CommentsPanel({ docId, comments, setComments, els, focused, canComment, canModerate, meId, onGo }) {
  const [show, setShow] = useState('open');
  const [body, setBody] = useState('');
  const [replying, setReplying] = useState(null);
  const [reply, setReply] = useState('');
  const a = useAction();
  const byId = useMemo(() => new Map(els.map((e) => [e.id, e])), [els]);
  const reload = async () => { const r = await get(`/api/editor/${docId}/comments`); setComments(r.comments); };
  const roots = comments.filter((c) => !c.parent_id && (show === 'all' || !c.resolved_at)).reverse();
  const replies = (id) => comments.filter((c) => c.parent_id === id);
  const add = () => a.run(async () => {
    const r = await post(`/api/editor/${docId}/comments`, { elementId: focused.id, body, quote: SP.displayText(focused).slice(0, 160) });
    setComments([...comments, r.comment]); setBody('');
  });
  const sendReply = (root) => a.run(async () => { const r = await post(`/api/editor/${docId}/comments`, { parentId: root.id, body: reply }); setComments([...comments, r.comment]); setReply(''); setReplying(null); });
  return (
    <div className="stack se-comments">
      {canComment && (
        <form onSubmit={(e) => { e.preventDefault(); if (focused && body.trim()) add(); }}>
          <label className="eyebrow" htmlFor="se-cmt-new">Comment on the current line</label>
          {focused ? <p className="se-quote">{SP.displayText(focused) || <span className="muted">(empty line)</span>}</p> : <p className="muted">Click a line in the script first.</p>}
          <textarea id="se-cmt-new" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What should change here?" disabled={!focused} />
          <div className="row"><button className="btn sm gold" disabled={a.busy || !focused || !body.trim()}>Add comment</button></div>
        </form>
      )}
      <div className="row" style={{ marginTop: 0 }}>
        <button type="button" className={`btn sm${show === 'open' ? '' : ' ghost'}`} aria-pressed={show === 'open'} onClick={() => setShow('open')}>Open</button>
        <button type="button" className={`btn sm${show === 'all' ? '' : ' ghost'}`} aria-pressed={show === 'all'} onClick={() => setShow('all')}>All</button>
      </div>
      {roots.map((c) => {
        const line = byId.get(c.element_id);
        return (
          <div key={c.id} className={`se-thread${c.resolved_at ? ' resolved' : ''}`}>
            <button type="button" className="se-quote as-link" onClick={() => line && onGo(c.element_id)} disabled={!line}>{line ? SP.displayText(line) || c.quote : `${c.quote || 'A line'} (this line was removed)`}</button>
            {[c, ...replies(c.id)].map((r) => (
              <div key={r.id} className="se-cmt-item">
                <div className="se-cmt-who"><Avatar name={r.author_name} size="sm" /><b>{r.author_name}</b><span className="muted">{when(r.created_at)}</span></div>
                <p>{r.body}</p>
                {(r.author_id === meId || canModerate) && canComment && <button type="button" className="btn ghost sm" onClick={() => { if (window.confirm('Delete this comment?')) a.run(async () => { await del(`/api/editor/comments/${r.id}`); await reload(); }); }}>Delete</button>}
              </div>
            ))}
            {c.resolved_at && <p className="muted">Resolved by {c.resolved_by_name} · {when(c.resolved_at)}</p>}
            {canComment && (
              <div className="row" style={{ marginTop: 6 }}>
                {replying === c.id ? (
                  <form className="se-reply" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) sendReply(c); }}>
                    <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Reply" />
                    <div className="row"><button className="btn sm gold" disabled={a.busy || !reply.trim()}>Reply</button><button type="button" className="btn ghost sm" onClick={() => setReplying(null)}>Cancel</button></div>
                  </form>
                ) : <button type="button" className="btn ghost sm" onClick={() => { setReplying(c.id); setReply(''); }}>Reply</button>}
                <button type="button" className="btn ghost sm" disabled={a.busy} onClick={() => a.run(async () => { await patch(`/api/editor/comments/${c.id}`, { resolved: !c.resolved_at }); await reload(); })}>{c.resolved_at ? 'Reopen' : 'Resolve'}</button>
              </div>
            )}
          </div>
        );
      })}
      {!roots.length && <p className="muted">{show === 'open' ? 'No open comments.' : 'No comments yet.'}</p>}
      <ErrorNote error={a.error} />
    </div>
  );
}

// --- version history -------------------------------------------------------------------------------------------

function HistoryPanel({ docId, canEdit, isProducer, flush, onRestored }) {
  const v = useLoad(() => get(`/api/editor/${docId}/versions`), [docId]);
  const [label, setLabel] = useState('');
  const [preview, setPreview] = useState(null);
  const a = useAction();
  const toast = useToast();
  const saveVersion = () => a.run(async () => {
    if (!(await flush())) throw new Error('Save your changes first (choose how to combine them above), then save the version.');
    await post(`/api/editor/${docId}/versions`, { label }); setLabel(''); toast('Version saved'); v.reload();
  });
  const show = (row) => a.run(async () => { const r = await get(`/api/editor/versions/${row.id}`); setPreview({ title: row.label || KIND[row.kind], html: SP.toHtml(r.version.content) }); });
  const restoreIt = (row) => {
    if (!window.confirm(`Restore "${row.label || KIND[row.kind]}"? The script as it is now is saved in History first, so nothing is lost.`)) return;
    a.run(async () => {
      if (!(await flush())) throw new Error('Save your changes first (choose how to combine them above), then restore.');
      await post(`/api/editor/versions/${row.id}/restore`, {}); await onRestored(); v.reload();
    });
  };
  return (
    <div className="stack">
      {canEdit && (
        <form onSubmit={(e) => { e.preventDefault(); saveVersion(); }}>
          <label className="eyebrow" htmlFor="se-ver">Save a named version</label>
          <div className="row" style={{ marginTop: 6 }}>
            <input id="se-ver" type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Table read draft" style={{ flex: 1, minWidth: 140 }} />
            <button className="btn sm gold" disabled={a.busy}>Save</button>
          </div>
        </form>
      )}
      <p className="muted" style={{ fontSize: 12.5 }}>The app also keeps a copy every few saves, and before any restore, lock or new revision. {isProducer ? 'Restoring brings a copy back as a new version.' : 'Producers can bring a copy back.'}</p>
      {v.loading && <Loading />}
      <ErrorNote error={v.error || a.error} />
      <ul className="se-versions">{v.data?.versions.map((row) => (
        <li key={row.id}>
          <div><b>{row.label || KIND[row.kind]}</b><span className="muted">{KIND[row.kind]} · {when(row.created_at)}{row.created_by_name ? ` · ${row.created_by_name}` : ''}</span></div>
          <div className="row" style={{ marginTop: 4 }}>
            <button type="button" className="btn ghost sm" onClick={() => show(row)}>Look</button>
            {isProducer && <button type="button" className="btn ghost sm" disabled={a.busy} onClick={() => restoreIt(row)}>Restore</button>}
          </div>
        </li>
      ))}</ul>
      {preview && (
        <>
          <div className="scrim" onClick={() => setPreview(null)} />
          <div className="se-modal" role="dialog" aria-label={`Version: ${preview.title}`}>
            <div className="panel-h"><h3>{preview.title}</h3><button className="btn ghost sm" type="button" onClick={() => setPreview(null)}>Close</button></div>
            <iframe title="Version preview" srcDoc={preview.html} sandbox="" />
          </div>
        </>
      )}
    </div>
  );
}

// --- title page, export, breakdown, production, keys ------------------------------------------------------------

function TitlePanel({ tp, readOnly, onChange }) {
  return (
    <div>
      <p className="muted" style={{ fontSize: 12.5 }}>Shows on the first page of PDF, Final Draft, Word and the other exports.</p>
      {SP.TITLE_KEYS.map((k) => (
        <div className="field" key={k}>
          <label htmlFor={`se-tp-${k}`}>{SP.TITLE_LABELS[k]}</label>
          {k === 'contact'
            ? <textarea id={`se-tp-${k}`} rows={4} value={tp[k]} readOnly={readOnly} onChange={(e) => onChange(k, e.target.value)} placeholder={'Name\nPhone\nEmail'} />
            : <input id={`se-tp-${k}`} type="text" value={tp[k]} readOnly={readOnly} onChange={(e) => onChange(k, e.target.value)} placeholder={k === 'credit' ? 'Written by' : k === 'draftDate' ? 'First draft, December 2026' : ''} />}
        </div>
      ))}
    </div>
  );
}

function download(data, filename, mime) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function printHtml(html) {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  f.onload = () => {
    const win = f.contentWindow;
    win.addEventListener('afterprint', () => setTimeout(() => f.remove(), 500));
    setTimeout(() => { win.focus(); win.print(); }, 150);
    setTimeout(() => f.remove(), 10 * 60e3);
  };
  f.srcdoc = html;
  document.body.appendChild(f);
}

function ExportPanel({ getDoc, meta, comments }) {
  const [colorPages, setColorPages] = useState(false);
  const [sceneNumbers, setSceneNumbers] = useState(true);
  const a = useAction();
  const run = (id) => a.run(async () => {
    const out = SP.exportDoc(id, getDoc(), { title: meta.title, revisionSets: meta.revision?.sets || [], scenesLocked: meta.scenesLocked, comments, colorPages, sceneNumbers });
    if (id === 'pdf') printHtml(out.data); else download(out.data, out.filename, out.mime);
  });
  return (
    <div className="stack">
      <p className="muted" style={{ fontSize: 12.5 }}>Exports include changes you haven't saved yet.</p>
      <div className="sw-list">
        <div className="sw"><div className="t"><b>Scene numbers on the PDF</b><span>Both sides of each heading</span></div><Toggle label="Scene numbers" on={sceneNumbers} onChange={setSceneNumbers} /></div>
        <div className="sw"><div className="t"><b>Colored revision pages</b><span>Tints pages that carry revisions. Turn on background graphics when you print.</span></div><Toggle label="Colored pages" on={colorPages} onChange={setColorPages} /></div>
      </div>
      <ul className="se-exports">{SP.EXPORTS.map((f) => (
        <li key={f.id}>
          <button type="button" className="btn sm" onClick={() => run(f.id)}>{f.id === 'pdf' ? 'Print or save PDF' : `Download ${f.label}`}</button>
          <span className="muted">{f.note}</span>
        </li>
      ))}</ul>
      <p className="note">WriterDuet's own .wdz format is private, so it isn't offered. WriterDuet opens the Final Draft and Fountain files fine.</p>
      <ErrorNote error={a.error} />
    </div>
  );
}

function BreakdownPanel({ project, getDoc, meta, pageCount, flush }) {
  const a = useAction();
  const toast = useToast();
  const [done, setDone] = useState(null);
  const send = () => a.run(async () => {
    await flush();
    const scenes = SP.toBreakdownScenes(getDoc(), meta.scenesLocked);
    if (!scenes.length) throw new Error('Add at least one scene heading first, like INT. KITCHEN - NIGHT.');
    if (!window.confirm(`Send ${scenes.length} scenes to Script & Breakdown? This replaces the scenes there with this script's.`)) return;
    const r = await post(`/api/projects/${project.id}/script`, { filename: `${meta.title} (Script Editor)`, format: 'script editor', pageCount, warnings: [], scenes });
    setDone(r.scenes); toast(`Sent ${r.scenes} scenes to Script & Breakdown`);
  });
  return (
    <div className="stack">
      <p>Send this script's scenes to Script & Breakdown, where your shot list and call sheets pick them up.</p>
      <ul className="se-points">
        <li>It replaces the scenes there with this script's scenes.</li>
        <li>Breakdown tags (props, wardrobe, cast and the rest) carry over to scenes with the same number.</li>
        <li>{meta.scenesLocked ? 'Scene numbers are locked, so tags stay with their scenes even as you add or cut scenes.' : 'Scene numbers aren\'t locked yet. If you add or cut a scene, the ones after it renumber and their tags move with the number. A producer can lock scene numbers in Production.'}</li>
      </ul>
      <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={send}>{a.busy ? 'Sending…' : 'Send to Script & Breakdown'}</button></div>
      {done != null && <p className="note">Sent {done} scenes. <a href={`#/project/${project.id}/script`}>Open Script & Breakdown</a></p>}
      <ErrorNote error={a.error} />
    </div>
  );
}

function ProductionPanel({ docId, meta, setMeta, flush, reload }) {
  const sets = meta.revision?.sets || [];
  const [name, setName] = useState(() => SP.nextRevisionName(sets));
  const [clear, setClear] = useState(false);
  const a = useAction();
  const toast = useToast();
  const ready = async () => { if (!(await flush())) throw new Error('Save your changes first (choose how to combine them above).'); };
  const lock = (locked) => a.run(async () => {
    if (!locked && !window.confirm('Unlock scene numbers? Scenes renumber 1, 2, 3 and OMITTED headings are removed.')) return;
    await ready(); await put(`/api/editor/${docId}/lock`, { locked }); await reload(locked ? 'Scene numbers locked.' : 'Scene numbers unlocked and renumbered.');
  });
  const start = () => a.run(async () => {
    await ready();
    const r = await post(`/api/editor/${docId}/revisions`, { name, clearMarks: clear });
    if (clear) await reload(null); else setMeta((m) => ({ ...m, revision: r.revision }));
    toast(`${r.name} revisions started. Changed lines get a mark.`);
    setName(SP.nextRevisionName(r.revision.sets));
  });
  const stop = () => a.run(async () => { await del(`/api/editor/${docId}/revisions`); setMeta((m) => ({ ...m, revision: { ...m.revision, active: false, current: null } })); toast('Revision marking stopped'); });
  return (
    <div className="stack">
      <div className="sw-list">
        <div className="sw"><div className="t"><b>Lock scene numbers</b><span>Once you're in production, scenes keep their numbers. New scenes get numbers like 12A, cut scenes leave OMITTED.</span></div>
          <Toggle label="Lock scene numbers" on={meta.scenesLocked} disabled={a.busy} onChange={lock} /></div>
      </div>
      <div>
        <h3>Revisions</h3>
        {meta.revision?.active
          ? <p style={{ marginTop: 6 }}><RevPill name={meta.revision.current} label={`${meta.revision.current} revisions are on`} /> Every line that changes gets an asterisk and this color.</p>
          : <p className="muted" style={{ marginTop: 6 }}>Start a revision set to mark changed lines with a color, in the usual order: White, Blue, Pink, Yellow, Green, Goldenrod, Buff, Salmon, Cherry, then Double White.</p>}
        <div className="field"><label htmlFor="se-rev">Color</label>
          <select id="se-rev" className="inp" value={name} onChange={(e) => setName(e.target.value)}>{SP.REVISION_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
        <label className="se-check"><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} /> Clear the old marks first</label>
        <div className="row">
          <button className="btn gold sm" type="button" disabled={a.busy} onClick={start}>Start {name} revisions</button>
          {meta.revision?.active && <button className="btn sm" type="button" disabled={a.busy} onClick={stop}>Stop marking</button>}
        </div>
        {sets.length > 0 && <ul className="se-versions" style={{ marginTop: 12 }}>{sets.slice().reverse().map((s, i) => (
          <li key={`${s.name}-${i}`}><div><RevPill name={s.name} /><span className="muted">{when(s.startedAt)}{s.startedBy ? ` · ${s.startedBy}` : ''}</span></div></li>
        ))}</ul>}
      </div>
      <ErrorNote error={a.error} />
    </div>
  );
}

function KeysPanel() {
  const rows = [['Enter', 'New line. After a heading: action. After a character: dialogue. After dialogue: the next character.'],
    ['Enter on an empty line', 'Changes it: empty dialogue becomes action, empty action becomes a scene heading.'],
    ['Tab', 'Change the line: action, character, transition, scene heading. Dialogue and parenthetical swap.'],
    ['Shift+Tab', 'Change the line back the other way.'], ['Shift+Enter', 'New line of the same kind.'],
    [`${TYPE_KEY}+1 to ${TYPE_KEY}+8`, SP.TYPES.map((t, i) => `${i + 1} ${SP.TYPE_LABELS[t].toLowerCase()}`).join(', ')],
    ['Type INT. or EXT.', 'An action line becomes a scene heading.'], ['Character names', 'Names you\'ve used pop up as you type. Enter or Tab picks one.'],
    [`${MOD}+S`, 'Save now (the app also saves every few seconds).'], [`${MOD}+Z / ${MOD}+Shift+Z`, 'Undo / redo.'],
    ['Backspace at the start', 'Joins the line with the one above.'], ['Paste', 'Pasting several lines of a screenplay sorts them into headings, characters and dialogue.']];
  return (
    <div className="stack">
      <dl className="se-keys">{rows.map(([k, v]) => <Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></Fragment>)}</dl>
      <p className="note">Writing together: you'll see who else has the script open and who is typing. Live cursors are coming later; for now the app saves every few seconds and, if two people save at once, helps you combine both.</p>
    </div>
  );
}
