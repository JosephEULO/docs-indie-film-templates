// Story Department (module 'story_dept'): one per studio. Napkin ideas ask for nothing, imported scripts are kept
// apart, and either can become a project at any time. The guide's place (module 'story_guide') sits beside an idea.
import { useCallback, useEffect, useRef, useState } from 'react';
import './Story.css';
import { get, post, patch } from '../api.js';
import { ErrorNote, Loading, useAction, useLoad, useToast } from '../ui.jsx';
import { go } from '../App.jsx';
import PageBar from '../components/PageBar.jsx';
import { studioPages } from '../lib/pages.js';
import { parseScriptFile } from '../lib/scriptParse.js';

const TYPES = ['Feature', 'Short', 'Series', 'Documentary', 'Music video', 'Other'];
const ACCEPT = '.fdx,.fountain,.spmd,.txt,.md,.highland,.fadein,.celtx,.docx,.rtf,.pdf';
const HAND = 'https://fonts.googleapis.com/css2?family=Caveat:wght@600&display=swap';
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
const nameOf = (i) => i.title || i.body.split('\n').find((l) => l.trim())?.slice(0, 60) || (i.kind === 'script' ? 'Imported script' : 'Untitled idea');

/** The handwriting on the napkins loads only here, so no other screen waits for it. */
function useHandwriting() {
  useEffect(() => {
    if (document.getElementById('hand-font')) return;
    const l = document.createElement('link');
    l.id = 'hand-font'; l.rel = 'stylesheet'; l.href = HAND;
    document.head.appendChild(l);
  }, []);
}

/** Talk instead of typing, with the speech recognition built into the browser. No button where the browser has none. */
function Mic({ onText, disabled }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  const rec = useRef(null);
  const send = useRef(onText);
  send.current = onText;
  useEffect(() => () => rec.current?.abort(), []);
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) return null;
  const press = () => {
    if (on) { rec.current?.stop(); return; }
    const r = new Speech();
    r.continuous = true; r.interimResults = false; r.lang = navigator.language || 'en-US';
    r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) send.current(e.results[i][0].transcript.trim()); };
    r.onerror = (e) => { if (!['aborted', 'no-speech'].includes(e.error)) setError(e.error === 'not-allowed' ? 'Allow the microphone in your browser to talk.' : 'Talking isn\'t working in this browser. You can type instead.'); };
    r.onend = () => setOn(false);
    rec.current = r; setError('');
    try { r.start(); setOn(true); } catch { setError('Talking isn\'t working in this browser. You can type instead.'); }
  };
  return (
    <>
      <button type="button" className="mic" aria-pressed={on} disabled={disabled} onClick={press}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
        {on ? 'Stop' : 'Talk'}</button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}

const joinWords = (a, b) => (!a ? b : /\s$/.test(a) ? a + b : `${a} ${b}`);

export default function StoryDepartment({ studioId, itemId }) {
  useHandwriting();
  if (itemId) return <ItemPage key={itemId} studioId={studioId} itemId={itemId} />;
  return <Shelf studioId={studioId} />;
}

function Shelf({ studioId }) {
  const s = useLoad(() => get(`/api/studios/${studioId}/story`), [studioId]);
  const [folder, setFolder] = useState('napkins');
  const a = useAction();
  const toast = useToast();
  const file = useRef(null);
  if (s.loading) return <main className="wrap"><Loading /></main>;
  if (s.error) return <main className="wrap"><nav className="crumbs"><a href={`#/studio/${studioId}`}>Studio</a><span>/</span><span>Story Department</span></nav><ErrorNote error={s.error} /></main>;
  const { studio, canEdit, napkins, scripts, away, pagesOn, listOn } = s.data;
  const at = (id) => `/studio/${studioId}/story/${id}`;
  // An idea nobody has written on yet is opened again, so pressing the button twice doesn't leave blanks behind.
  const blank = napkins.find((i) => !i.title && !i.body && !i.project);
  const newIdea = () => a.run(async () => go(at(blank?.id ?? (await post(`/api/studios/${studioId}/story`, { kind: 'napkin' })).id)));
  const bring = (f) => a.run(async () => {
    const r = await parseScriptFile(f);
    if (!r.scenes.length) throw new Error('No scenes were found in that file. Check that it has scene headings like INT. KITCHEN - NIGHT.');
    go(at((await post(`/api/studios/${studioId}/story`, { kind: 'script', filename: f.name, format: r.format, pageCount: r.pageCount, warnings: r.warnings, scenes: r.scenes })).id));
  });
  const back = (i) => a.run(async () => { await patch(`/api/story/${i.id}`, { away: false }); toast('Brought back'); await s.reload(); });
  const folders = [['napkins', 'Napkin Ideas', napkins.length], ['scripts', 'Imported scripts', scripts.length], ...(away.length ? [['away', 'Put away', away.length]] : [])];
  const shown = folders.some(([k]) => k === folder) ? folder : 'napkins';
  return (
    <>
      <main className="wrap">
        <nav className="crumbs"><a href={`#/studio/${studioId}`}>{studio.name}</a><span>/</span><span>Story Department</span></nav>
        <div className="phead"><h1>Story Department</h1></div>
        <ErrorNote error={a.error} />
        <div className="sd">
          <nav className="sd-folders" aria-label="Folders">{folders.map(([k, l, n]) => <button key={k} type="button" aria-current={k === shown} onClick={() => setFolder(k)}>{l}<i>{n}</i></button>)}</nav>
          <section aria-live="polite">
            {shown === 'napkins' && <>
              <ul className="naps">
                {canEdit && <li><button type="button" className="nap new" disabled={a.busy} onClick={newIdea}>New idea<br />Say it or type it</button></li>}
                {napkins.filter((i) => i !== blank).map((i) => <li key={i.id}><a className="nap" href={`#${at(i.id)}`}><p>{i.title || i.body || 'Nothing on this one yet'}</p><small>{i.project ? <b>Now a project</b> : day(i.updatedAt)}</small></a></li>)}
              </ul>
              {!napkins.length && !canEdit && <p className="muted">No ideas here yet.</p>}
            </>}
            {shown === 'scripts' && <>
              {canEdit && <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) bring(f); }}>
                <div><h3>Bring in a script you already wrote</h3><p className="muted" style={{ marginTop: 4 }}>Final Draft, Fountain, Highland, Fade In, Celtx, Word, RTF, PDF or plain text. It's read on your device, and its scenes are saved here.</p></div>
                <div><input ref={file} type="file" hidden accept={ACCEPT} onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) bring(f); }} />
                  <button type="button" className="btn gold" disabled={a.busy} onClick={() => file.current.click()}>{a.busy ? 'Reading…' : 'Choose a file'}</button></div>
              </div>}
              {scripts.length ? <ul className="scripts">{scripts.map((i) => <li key={i.id}><a href={`#${at(i.id)}`}><b>{nameOf(i)}</b><span>{i.sceneCount} scenes{i.pageCount ? `, ${i.pageCount} pages` : ''}</span><span>{i.project ? 'Now a project' : `Brought in ${day(i.createdAt)}`}</span></a></li>)}</ul>
                : !canEdit && <p className="muted">No scripts here yet.</p>}
            </>}
            {shown === 'away' && <div className="sw-list">{away.map((i) => <div className="sw" key={i.id}><div className="t"><b>{nameOf(i)}</b><span>{i.kind === 'script' ? 'Imported script' : 'Napkin idea'}</span></div>{canEdit && <button type="button" className="btn sm" disabled={a.busy} onClick={() => back(i)}>Bring back</button>}</div>)}</div>}
          </section>
        </div>
      </main>
      {pagesOn && <PageBar current="story" href={studioPages(studioId, { story: true, list: listOn })} />}
    </>
  );
}

function ItemPage({ studioId, itemId }) {
  const r = useLoad(() => get(`/api/story/${itemId}`), [itemId]);
  const a = useAction();
  const toast = useToast();
  const saver = useRef(null);
  if (r.loading) return <main className="wrap"><Loading /></main>;
  const crumbs = (last) => <nav className="crumbs"><a href={`#/studio/${studioId}`}>{r.data?.studio.name ?? 'Studio'}</a><span>/</span><a href={`#/studio/${studioId}/story`}>Story Department</a><span>/</span><span>{last}</span></nav>;
  if (r.error) return <main className="wrap">{crumbs('Idea')}<ErrorNote error={r.error} /></main>;
  const { item, canEdit, guide, pagesOn, listOn } = r.data;
  const putAway = () => a.run(async () => { await saver.current?.(); await patch(`/api/story/${item.id}`, { away: true }); toast('Put away. You can bring it back.'); go(`/studio/${studioId}/story`); });
  return (
    <>
      <main className="wrap">
        {crumbs(item.kind === 'script' ? 'Imported script' : 'Napkin idea')}
        <ItemEditor item={item} canEdit={canEdit} guide={guide} saver={saver}>
          {item.project
            ? <p className="note">This is a project now. <a href={`#/project/${item.project.id}/idea`}>Open {item.project.title || 'the project'}</a></p>
            : canEdit && <ToProject item={item} saver={saver} />}
          {canEdit && !item.away && <div><button type="button" className="btn ghost" disabled={a.busy} onClick={putAway}>Put away</button></div>}
          <ErrorNote error={a.error} />
        </ItemEditor>
      </main>
      {pagesOn && <PageBar current="story" href={studioPages(studioId, { story: true, list: listOn })} />}
    </>
  );
}

/** One idea or imported script: the words, saved as they're written, with the guide beside them when its switch is on. */
function ItemEditor({ item, canEdit, guide, saver, noTitle, children }) {
  const [f, setF] = useState({ title: item.title, body: item.body });
  const [state, setState] = useState('saved');   // saved | waiting | saving | conflict | error
  const [theirs, setTheirs] = useState(null);
  const [why, setWhy] = useState('');
  const live = useRef({ f: { title: item.title, body: item.body }, saved: { title: item.title, body: item.body }, version: item.version, busy: null, stuck: false });
  const timer = useRef(null);
  const mounted = useRef(true);

  // One save at a time: whatever was typed while one was on its way goes with the next.
  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const L = live.current;
    while (L.busy) await L.busy;
    if (L.stuck || (L.f.title === L.saved.title && L.f.body === L.saved.body)) return;
    const sent = L.f;
    if (mounted.current) setState('saving');
    L.busy = patch(`/api/story/${item.id}`, { ...sent, baseVersion: L.version }).then((r) => {
      L.version = r.version; L.saved = sent;
      if (mounted.current) setState(L.f === sent ? 'saved' : 'waiting');
    }, (e) => {
      if (e.data?.code === 'conflict') { L.stuck = true; if (mounted.current) { setTheirs(e.data.item); setState('conflict'); } } else if (mounted.current) { setWhy(e.message); setState('error'); }
    }).finally(() => { L.busy = null; });
    await L.busy;
  }, [item.id]);
  if (saver) { saver.current = save; saver.title = () => live.current.f.title; }

  useEffect(() => {
    mounted.current = true;
    const leave = () => { save(); };
    const hidden = () => { if (document.visibilityState === 'hidden') save(); };
    window.addEventListener('pagehide', leave); document.addEventListener('visibilitychange', hidden);
    return () => { mounted.current = false; window.removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hidden); save(); };
  }, [save]);

  const change = (p) => {
    const next = { ...live.current.f, ...p };
    live.current.f = next; setF(next);
    if (live.current.stuck) return;
    setState('waiting'); clearTimeout(timer.current); timer.current = setTimeout(save, 900);
  };
  const settle = (mine) => {
    const L = live.current;
    L.version = theirs.version; L.saved = { title: theirs.title, body: theirs.body }; L.stuck = false; setTheirs(null);
    if (mine) save(); else { L.f = L.saved; setF(L.f); setState('saved'); }
  };
  const said = { saved: 'Saved', waiting: 'Saving…', saving: 'Saving…', conflict: 'Not saved yet', error: `Not saved. ${why}` }[state];
  const script = item.kind === 'script';
  const withGuide = guide?.on && canEdit;

  return (
    <div className={`idea ${withGuide ? 'with-guide' : ''}`}>
      <div className="stack">
        <div className={`napkin ${script ? 'plain' : ''}`}>
          {!noTitle && <input type="text" aria-label="Working title" maxLength={120} placeholder={canEdit ? 'Working title, if it has one' : 'No working title'} value={f.title} disabled={!canEdit} onChange={(e) => change({ title: e.target.value })} />}
          <textarea aria-label={script ? 'Your notes on this script' : 'Your idea'} maxLength={40000} placeholder={!canEdit ? 'Nothing here yet' : script ? 'Your notes on this script' : 'What do you want to make a story about?'} value={f.body} disabled={!canEdit} onChange={(e) => change({ body: e.target.value })} />
          {canEdit && <div className="state"><Mic onText={(t) => change({ body: joinWords(live.current.f.body, t) })} /><span role="status">{said}</span>{state === 'error' && <button type="button" className="mic" onClick={save}>Try again</button>}</div>}
        </div>
        {theirs && <div className="panel panel-b" role="alert"><h3>{theirs.updatedByName || 'Someone'} changed this while you were writing</h3><p style={{ whiteSpace: 'pre-wrap', margin: '10px 0' }}>{theirs.body || 'They left it empty.'}</p>
          <div className="row"><button type="button" className="btn gold" onClick={() => settle(true)}>Keep mine</button><button type="button" className="btn" onClick={() => settle(false)}>Use theirs</button></div></div>}
        {children}
        {script && item.scenes?.length > 0 && <Scenes item={item} />}
      </div>
      {withGuide && <Guide item={item} guide={guide} onKeep={(t) => change({ body: live.current.f.body ? `${live.current.f.body}\n\n${t}` : t })} />}
    </div>
  );
}

function Scenes({ item }) {
  return (
    <details className="panel panel-b"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>{item.sceneCount} scenes from {item.filename}</summary>
      {item.warnings?.length > 0 && <p className="note">{item.warnings.join(' ')}</p>}
      <div style={{ marginTop: 10 }}>{item.scenes.map((s, i) => <div key={i} className="scene" style={{ cursor: 'auto', paddingInline: 0 }}><span className="no">{s.number}</span><span><span className="slug">{s.heading}</span><span className="sub" style={{ display: 'block' }}>{s.summary || s.characters.join(', ')}</span></span></div>)}</div>
    </details>
  );
}

/** Nothing here is required: a project can start with no title and no format, and both can be picked later. */
function ToProject({ item, saver }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('');
  const a = useAction();
  if (!open) return <div><button type="button" className="btn gold" onClick={() => { setTitle(saver.title?.() ?? item.title); setOpen(true); }}>Turn this {item.kind === 'script' ? 'script' : 'idea'} into a project</button></div>;
  const make = (e) => { e.preventDefault(); a.run(async () => {
    await saver.current?.();
    const r = await post(`/api/story/${item.id}/project`, { title, ...(type ? { type } : {}) }).catch((x) => { if (x.data?.code === 'already_project') return x.data; throw x; });
    go(`/project/${r.id}/idea`);
  }); };
  return (
    <form className="panel panel-b make" onSubmit={make}>
      <h3>Turn it into a project</h3>
      <p className="muted">You don't have to fill in either one.</p>
      <div className="field"><label htmlFor="wt">Working title</label><input id="wt" type="text" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="field"><label htmlFor="wk">What it could be</label><select id="wk" className="inp" value={type} onChange={(e) => setType(e.target.value)}><option value="">Decide later</option>{TYPES.filter((t) => t !== 'Other').map((t) => <option key={t}>{t}</option>)}</select></div>
      <div className="row"><button className="btn gold" disabled={a.busy}>{a.busy ? 'Starting…' : 'Start the project'}</button><button type="button" className="btn ghost" onClick={() => setOpen(false)}>Not yet</button></div>
      <ErrorNote error={a.error} />
    </form>
  );
}

/**
 * The guide's place. A reply can carry `source` (the method and who wrote it), `explain`, `question` and `keep` (words it suggests):
 * the source comes first and nothing goes on the page unless the writer presses Keep it.
 */
function Guide({ item, guide, onKeep }) {
  const [talk, setTalk] = useState([]);
  const [text, setText] = useState('');
  const a = useAction();
  const end = useRef(null);
  const line = useRef(null);
  useEffect(() => { const box = end.current; if (box) box.scrollTop = box.scrollHeight; if (talk.length) line.current?.scrollIntoView({ block: 'nearest' }); }, [talk]);
  const ready = Boolean(guide.sample);   // it answers in the React Native app, where people add their own key
  const send = (e) => { e.preventDefault(); const t = text.trim(); if (!t) return; a.run(async () => {
    const mine = [...talk, { me: true, text: t }];
    setTalk(mine); setText('');
    try { const r = await post(`/api/story/${item.id}/guide`, { text: t, turn: talk.filter((x) => x.me).length }); setTalk([...mine, r.reply]); } catch (x) { setTalk(talk); setText(t); throw x; }
  }); };
  const decide = (n, kept) => { if (kept) onKeep(talk[n].keep); setTalk(talk.map((x, i) => (i === n ? { ...x, decided: kept ? 'On your page' : 'Left out' } : x))); };
  return (
    <section className="panel" aria-label="Your guide">
      <div className="panel-h"><h3>Your guide</h3>{guide.sample && <span className="tag">Sample conversation</span>}</div>
      <div className="talk" ref={end} aria-live="polite">
        <div className="say"><p>{item.kind === 'script' ? 'What would you like to look at in this script first?' : 'What do you want to make a story about?'}</p><p>Tell me any way you like. The {item.kind === 'script' ? 'story' : 'idea'} is yours. I explain, I suggest, and you decide what goes on the page.</p></div>
        {talk.map((m, n) => (m.me ? <div key={n} className="say me">{m.text}</div> : (
          <div key={n} className="say">
            {m.source && <span className="src">{m.source}</span>}
            {m.explain && <p>{m.explain}</p>}{m.question && <p>{m.question}</p>}
            {m.keep && <><q>{m.keep}</q>{m.decided ? <p className="muted">{m.decided}</p> : <div className="row"><button type="button" className="btn sm gold" onClick={() => decide(n, true)}>Keep it</button><button type="button" className="btn sm" onClick={() => decide(n, false)}>Not this one</button></div>}</>}
          </div>)))}
      </div>
      {!ready && <p className="note" style={{ margin: '0 16px 14px' }}>The guide doesn't answer in this version. Nothing is sent anywhere.</p>}
      <form className="ask" ref={line} onSubmit={send}>
        <textarea rows={1} aria-label="Talk to your guide" placeholder="Type, or press Talk" maxLength={4000} value={text} disabled={!ready} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }} />
        <Mic disabled={!ready} onText={(t) => setText((x) => joinWords(x, t))} />
        <button className="btn gold" disabled={!ready || a.busy || !text.trim()}>Send</button>
      </form>
      {a.error && <div style={{ padding: '0 16px 14px' }}><ErrorNote error={a.error} /></div>}
    </section>
  );
}

/** On a project: the idea it grew from, and its working title. */
export function ProjectStory({ project, isProducer, reload }) {
  useHandwriting();
  const r = useLoad(() => get(`/api/projects/${project.id}/story`), [project.id]);
  const [title, setTitle] = useState(project.title);
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const { items, canEdit, guide } = r.data;
  const rename = (e) => { e.preventDefault(); a.run(async () => { await patch(`/api/projects/${project.id}`, { title }); toast('Title changed'); reload(); }); };
  return (
    <div className="stack">
      {items.map((i) => <ItemEditor key={i.id} item={i} canEdit={canEdit} guide={guide} noTitle />)}
      {!items.length && <section className="pempty"><h2>This project didn't start from an idea here</h2><p>Ideas and imported scripts live in your studio's Story Department. Turn one into a project and it shows up on this page.</p></section>}
      {isProducer && <form className="panel panel-b" style={{ maxWidth: 560 }} onSubmit={rename}><div className="field" style={{ marginTop: 0 }}><label htmlFor="pwt">Project's working title</label><input id="pwt" type="text" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="row"><button className="btn sm" disabled={a.busy || !title.trim() || title.trim() === project.title}>Change title</button></div><ErrorNote error={a.error} /></form>}
      <p><a href={`#/studio/${project.studio_id}/story`}>Open the Story Department</a></p>
    </div>
  );
}
