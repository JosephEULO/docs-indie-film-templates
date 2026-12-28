// A project: tabs for each module that's switched on, plus Modules and Activity.
import { get, put, patch } from '../api.js';
import { Toggle, ErrorNote, Loading, useAction, useLoad, useToast, fmtDate } from '../ui.jsx';
import Cast from './Cast.jsx';
import Script from './Script.jsx';
import Shots from './Shots.jsx';
import CallSheets from './CallSheets.jsx';
import ChainOfTitle from './ChainOfTitle.jsx';
import ScriptEditor from './ScriptEditor.jsx';
import { RatesTimecards, Expenses, BudgetReport } from './Money.jsx';
import { useEffect, useRef, useState } from 'react';
import { ProjectStory } from './Story.jsx';
import Business from './Business.jsx';
import PageBar from '../components/PageBar.jsx';
import { PAGES, placeFor, roomsOf } from '../lib/pages.js';

// [tab, label, module or modules that show it]. Phase 2 tabs appear only when their module is on.
const TABS = [['cast', 'Cast & Crew', 'cast'], ['editor', 'Script Editor', 'editor'], ['script', 'Script & Breakdown', 'script'], ['shots', 'Shot List', 'shots'], ['calls', 'Call Sheets', 'calls'],
  ['cot', 'Chain of Title', 'cot'], ['pay', 'Rates & Timecards', ['rates', 'timecards']], ['expenses', 'Expenses', 'expenses'], ['budget', 'Budget Report', 'budget_report'], ['idea', 'Idea', 'story_dept'], ['business', 'Business setup', 'biz_setup']];

export default function Project({ id, tab, sub, me }) {
  const p = useLoad(() => get(`/api/projects/${id}`), [id]);
  if (p.loading) return <main className="wrap"><Loading /></main>;
  if (p.error) return <main className="wrap"><ErrorNote error={p.error} /></main>;
  const { project, studio, role, asAdmin, modules } = p.data;
  const on = (m) => modules.find((x) => x.id === m)?.on;
  const isProducer = asAdmin || ['owner', 'producer'].includes(role);
  const canEdit = isProducer || role === 'editor';
  const tabs = [...TABS.filter(([, , m]) => (Array.isArray(m) ? m.some(on) : on(m))), ['modules', 'Modules'], ...(isProducer ? [['settings', 'Settings & activity']] : [])];
  const ctx = { project, role, asAdmin, isProducer, canEdit, modules, me, reload: p.reload, sub };
  if (on('pages')) return <PagedProject ctx={ctx} studio={studio} tabs={tabs} tab={tab} />;
  const active = tabs.some(([t]) => t === tab) ? tab : tabs[0][0];

  return (
    <main className="wrap">
      <nav className="crumbs"><a href={`#/studio/${studio.id}`}>{studio.name}</a><span>/</span><span>{project.title}</span></nav>
      <div className="head">
        <div>
          <p className="eyebrow">{project.type} · {project.status}</p>
          <h1>{project.title}</h1>
          <div className="meta">
            {project.dates.shootStart && <span>Shoot {fmtDate(project.dates.shootStart)}{project.dates.shootEnd ? ` to ${fmtDate(project.dates.shootEnd)}` : ''}</span>}
            <span>Signing: {project.settings.signing === 'docusign' ? 'DocuSign' : 'in the app'}</span>
            {asAdmin && <span className="tag">Super Admin view</span>}
          </div>
        </div>
      </div>
      <nav className="tabs">{tabs.map(([t, l]) => <a key={t} href={`#/project/${id}/${t}`} aria-current={t === active ? 'page' : undefined}>{l}</a>)}</nav>
      <Screen active={active} ctx={ctx} />
    </main>
  );
}

function Screen({ active, ctx }) {
  return (
    <>
      {active === 'cast' && <Cast {...ctx} />}
      {active === 'script' && <Script {...ctx} />}
      {active === 'shots' && <Shots {...ctx} />}
      {active === 'calls' && <CallSheets {...ctx} />}
      {active === 'editor' && <ScriptEditor {...ctx} />}
      {active === 'cot' && <ChainOfTitle {...ctx} />}
      {active === 'pay' && <RatesTimecards {...ctx} />}
      {active === 'expenses' && <Expenses {...ctx} />}
      {active === 'budget' && <BudgetReport {...ctx} />}
      {active === 'idea' && <ProjectStory {...ctx} />}
      {active === 'business' && <Business {...ctx} />}
      {active === 'modules' && <Modules {...ctx} />}
      {active === 'settings' && <Settings {...ctx} />}
    </>
  );
}

/** The same screens under five pages along the bottom (module 'pages'). */
function PagedProject({ ctx, studio, tabs, tab }) {
  const { project, asAdmin } = ctx;
  const key = `ifc_page_${project.id}`;
  const last = useRef(null);
  if (last.current === null) { try { last.current = sessionStorage.getItem(key) || ''; } catch { last.current = ''; } }
  const label = Object.fromEntries(tabs);
  const open = tabs.map(([t]) => t);
  const place = placeFor({ tab, last: last.current, open, status: project.status });
  useEffect(() => { if (place.page) { last.current = place.page; try { sessionStorage.setItem(key, place.page); } catch { /* private window */ } } }, [place.page, key]);
  const rooms = place.page ? roomsOf(place.page, open) : [];
  const page = PAGES.find((p) => p.id === place.page);
  return (
    <>
      <main className="wrap">
        <nav className="crumbs"><a href={`#/studio/${studio.id}`}>{studio.name}</a><span>/</span><span>{project.type} · {project.status}</span>{asAdmin && <span className="tag">Super Admin view</span>}</nav>
        <div className="phead">
          <h1>{project.title}</h1>
          <nav aria-label="Project">{['modules', 'settings'].filter((t) => open.includes(t)).map((t) => <a key={t} href={`#/project/${project.id}/${t}`} aria-current={place.tab === t ? 'page' : undefined}>{label[t]}</a>)}</nav>
        </div>
        {rooms.length > 0 && <nav className="rooms" aria-label={page.label}>{rooms.map((t) => <a key={t} href={`#/project/${project.id}/${t}`} aria-current={t === place.tab ? 'page' : undefined}>{label[t]}</a>)}</nav>}
        {place.tab ? <Screen active={place.tab} ctx={ctx} /> : <section className="pempty"><h2>Nothing is open on {page.label} yet</h2><p>{page.next}</p></section>}
      </main>
      <PageBar current={place.page} href={(id) => `#/project/${project.id}/${id}`} />
    </>
  );
}

function Modules({ project, modules, isProducer, reload }) {
  const a = useAction();
  const groups = [['mvp', 'In this version'], ['service', 'Services'], ['phase2', 'Phase 2 (coming)'], ['later', 'Later']];
  return (
    <section className="panel panel-b">
      <p className="muted">Every feature is a module with a switch. A module a Super Admin hasn't turned on for the app stays off here.</p>
      {groups.map(([g, l]) => (
        <div key={g} className="sw-group">
          <h3 style={{ marginTop: 18 }}>{l}</h3>
          <div className="sw-list">{modules.filter((m) => m.phase === g).map((m) => (
            <div className="sw" key={m.id}>
              <div className="t"><b>{m.label}</b><span>{m.appOn ? (m.on ? 'On for this project' : 'Off for this project') : 'Off for the whole app'}</span></div>
              <Toggle label={m.label} on={m.on} disabled={!isProducer || !m.appOn || a.busy} onChange={(v) => a.run(async () => { await put(`/api/projects/${project.id}/modules`, { module: m.id, enabled: v }); reload(); })} />
            </div>
          ))}</div>
        </div>
      ))}
      <ErrorNote error={a.error} />
    </section>
  );
}

const TRIGGERS = [['scene_cut', 'their scenes are cut'], ['picture_lock', 'picture lock'], ['festival', 'first festival screening'], ['release', 'public release'], ['festival_or_release', 'festival or release, whichever is first'], ['fixed_date', 'a fixed date']];
export function DeliveryFields({ value, onChange, kind }) {
  const v = value || {};
  const set = (k, x) => onChange({ ...v, [k]: x });
  return (
    <>
      <div className="sw"><div className="t"><b>Scenes before the full copy</b><span>{kind === 'actor' ? 'Actors usually get these sooner' : 'Usually off for crew'}</span></div><Toggle label="Scenes first" on={v.scenesOn} onChange={(x) => set('scenesOn', x)} /></div>
      {v.scenesOn && <div className="field"><label>Days after their scenes are cut</label><input type="text" inputMode="numeric" value={v.scenesDays ?? ''} onChange={(e) => set('scenesDays', e.target.value)} /></div>}
      <div className="field"><label>Full copy is due after</label>
        <select className="inp" value={v.fullTrigger || 'picture_lock'} onChange={(e) => set('fullTrigger', e.target.value)}>{TRIGGERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      {v.fullTrigger === 'fixed_date'
        ? <div className="field"><label>Date</label><input type="date" value={v.fixedDate || ''} onChange={(e) => set('fixedDate', e.target.value)} /></div>
        : <div className="field"><label>Days after that</label><input type="text" inputMode="numeric" value={v.fullDays ?? ''} onChange={(e) => set('fullDays', e.target.value)} /></div>}
      <div className="field"><label>One extension of (days)</label><input type="text" inputMode="numeric" value={v.extensionDays ?? ''} onChange={(e) => set('extensionDays', e.target.value)} /></div>
      <div className="field"><label>Backstop date (optional: due by this date at the latest)</label><input type="date" value={v.backstop || ''} onChange={(e) => set('backstop', e.target.value)} /></div>
    </>
  );
}

function Settings({ project, reload }) {
  const [delivery, setDelivery] = useState(project.settings.delivery || {});
  const [dates, setDates] = useState(project.dates || {});
  const a = useAction();
  const toast = useToast();
  const log = useLoad(() => get(`/api/projects/${project.id}/activity`), [project.id]);
  const save = () => a.run(async () => { await patch(`/api/projects/${project.id}`, { settings: { delivery }, dates }); toast('Saved'); reload(); });
  return (
    <div className="studio-grid">
      <section className="panel panel-b">
        <h2>Delivery defaults</h2>
        <p className="muted" style={{ marginTop: 6 }}>New cast and crew start with these. You can change them per person before they sign.</p>
        <div className="row" style={{ alignItems: 'flex-start', gap: 24 }}>
          {['actor', 'crew'].map((k) => (
            <div key={k} style={{ flex: '1 1 260px' }} className="sw-list"><h3>{k === 'actor' ? 'Actors' : 'Crew'}</h3>
              <DeliveryFields kind={k} value={delivery[k]} onChange={(v) => setDelivery({ ...delivery, [k]: v })} /></div>
          ))}
        </div>
        <h2 style={{ marginTop: 24 }}>Key dates</h2>
        {[['prep', 'Prep starts'], ['shootStart', 'First shoot day'], ['shootEnd', 'Last shoot day'], ['lock', 'Picture lock (planned)'], ['release', 'Release (planned)']].map(([k, l]) => (
          <div className="field" key={k}><label>{l}</label><input type="date" value={dates[k] || ''} onChange={(e) => setDates({ ...dates, [k]: e.target.value })} /></div>
        ))}
        <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={save}>Save</button></div>
        <ErrorNote error={a.error} />
      </section>
      <section className="panel">
        <div className="panel-h"><h3>Activity</h3></div>
        <div className="panel-b" style={{ display: 'grid', gap: 8, maxHeight: 560, overflowY: 'auto' }}>
          {log.data?.activity.map((r, i) => <div key={i} style={{ fontSize: 12.5 }}><b>{r.actor_name || 'Guardian'}</b> <span className="muted">{r.action.replace(/_/g, ' ')}{r.detail?.person ? `: ${r.detail.person}` : ''}</span><div className="muted mono" style={{ fontSize: 11 }}>{r.at?.replace('T', ' ').slice(0, 16)}</div></div>)}
          {log.data?.activity.length === 0 && <p className="muted">Nothing yet.</p>}
        </div>
      </section>
    </div>
  );
}
