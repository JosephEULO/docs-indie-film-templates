// Call Sheets: one per shoot day. The builder edits on the left with the paper preview live on the right,
// then publishes to signed cast and crew plus the studio team, and tracks who opened it.
import { useState, useEffect, useRef } from 'react';
import { get, post, patch } from '../api.js';
import { ErrorNote, Loading, useAction, useLoad, useToast, fmtTime, toInput, fromInput } from '../ui.jsx';
import Paper, { SECTION_LABELS } from '../components/Paper.jsx';
import { PickPlace, useStudioList } from '../components/StudioPick.jsx';
import { go } from '../App.jsx';
import { ConfirmationsPanel, TextsPanel, WeatherButton, TemplatesPanel, NewDayFromTemplate, ReportView } from './CallSheetAddons.jsx';

const SECTIONS = ['header', 'banner', 'locations', 'schedule', 'cast', 'crew', 'notes', 'advance', 'walkie'];
const STEPS = ['Day details', 'Location & notes', 'Cast & crew', 'Layout', 'Publish'];
const NOTE_DEPTS = ['Camera', 'Art', 'Wardrobe', 'Hair & makeup', 'Sound', 'Grip & electric', 'Locations', 'Transport'];

export default function CallSheets({ project, canEdit, isProducer, sub, modules = [] }) {
  const list = useLoad(() => get(`/api/projects/${project.id}/callsheets`), [project.id]);
  const a = useAction();
  if (list.loading) return <Loading />;
  if (list.error) return <ErrorNote error={list.error} />;
  const sheets = list.data.sheets;
  if (sub) return <Builder key={sub} id={sub} project={project} canEdit={canEdit} isProducer={isProducer} sheets={sheets} modules={modules} />;
  return (
    <section className="panel">
      <div className="panel-h"><h3>Shoot days</h3>
        {canEdit && <div className="row" style={{ marginTop: 0, alignItems: 'center' }}>
          {modules.find((m) => m.id === 'cs_templates')?.on && <NewDayFromTemplate project={project} />}
          <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => a.run(async () => { const r = await post(`/api/projects/${project.id}/callsheets`, {}); go(`/project/${project.id}/calls/${r.id}`); })}>+ New call sheet</button>
        </div>}</div>
      <div className="tscroll"><table>
        <thead><tr><th>Day</th><th>Date</th><th>Status</th><th>Version</th></tr></thead>
        <tbody>
          {sheets.map((s) => (
            <tr key={s.id} className="click" onClick={() => go(`/project/${project.id}/calls/${s.id}`)}>
              <td><b>Day {s.day_number}</b> <span className="muted">of {s.total_days}</span></td><td>{s.shoot_date || '—'}</td>
              <td><span className={`pill ${s.status === 'published' ? 'ok' : ''}`}>{s.status === 'published' ? 'Published' : 'Draft'}</span></td><td className="mono">{s.version || '—'}</td>
            </tr>
          ))}
          {!sheets.length && <tr><td colSpan={4} className="muted">No call sheets yet. Make one for each shoot day.</td></tr>}
        </tbody>
      </table></div>
      <ErrorNote error={a.error} />
    </section>
  );
}

function Builder({ id, project, canEdit, isProducer, sheets, modules }) {
  const list = useStudioList(project.id, modules);
  const r = useLoad(() => get(`/api/callsheets/${id}`), [id]);
  const [step, setStep] = useState(0);
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState({ date: '', totalDays: 1 });
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState('sheet');
  const save = useAction();
  const toast = useToast();
  const timer = useRef(null);

  useEffect(() => { if (r.data && !data) { setData(r.data.data); setMeta({ date: r.data.sheet.date || '', totalDays: r.data.sheet.totalDays }); } }, [r.data, data]);
  // Saves a second after the last change.
  useEffect(() => {
    if (!dirty || !canEdit) return undefined;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save.run(async () => { await patch(`/api/callsheets/${id}`, { data, date: meta.date, totalDays: meta.totalDays }); setDirty(false); }), 900);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, meta, dirty]);

  if (r.loading || !data) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const set = (patchObj) => { setData((d) => ({ ...d, ...patchObj })); setDirty(true); };
  const setM = (p) => { setMeta((m) => ({ ...m, ...p })); setDirty(true); };
  // The server already saved these (weather lookup, a template): take them without saving again.
  const take = (patchObj) => setData((d) => ({ ...d, ...patchObj }));
  const payload = { ...r.data, data, sheet: { ...r.data.sheet, date: meta.date, totalDays: meta.totalDays } };
  const depts = [...new Set(r.data.crew.map((c) => c.department))];

  return (
    <>
      <div className="row" style={{ marginTop: 0, marginBottom: 14, alignItems: 'center' }}>
        <a className="btn ghost sm" href={`#/project/${project.id}/calls`}>All days</a>
        <label className="select">Day
          <select value={id} onChange={(e) => go(`/project/${project.id}/calls/${e.target.value}`)}>{sheets.map((s) => <option key={s.id} value={s.id}>Day {s.day_number}</option>)}</select>
        </label>
        <span className="spacer" />
        {view === 'sheet' && <span className="muted" style={{ fontSize: 12.5 }}>{save.busy ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}</span>}
        {r.data.reportOn && <button className="btn sm" type="button" disabled={view === 'sheet' && (dirty || save.busy)} onClick={() => setView(view === 'report' ? 'sheet' : 'report')}>{view === 'report' ? 'Back to the call sheet' : 'Production report'}</button>}
        {!window.IFC_PREVIEW && <button className="btn sm" type="button" onClick={() => window.print()}>{view === 'report' ? 'Print the report or save PDF' : 'Print or save PDF'}</button>}
      </div>
      <ErrorNote error={save.error} />
      {view === 'report' && r.data.reportOn ? <ReportView id={id} canEdit={canEdit} isProducer={isProducer} /> : <div className="cs-build">
        <section className="panel cs-edit">
          <div className="cs-steps" role="tablist">{STEPS.map((s, i) => <button key={s} type="button" role="tab" aria-selected={step === i} onClick={() => setStep(i)}><span className="num">{i + 1}</span>{s}</button>)}</div>
          <fieldset disabled={!canEdit} className="panel-b" style={{ border: 0, margin: 0, minWidth: 0 }}>
            {step === 0 && <>
              <div className="field"><label>Shoot date</label><input type="date" value={meta.date} onChange={(e) => setM({ date: e.target.value })} /></div>
              <div className="field"><label>Total shoot days</label><input type="text" inputMode="numeric" value={meta.totalDays} onChange={(e) => setM({ totalDays: e.target.value })} /></div>
              <div className="field"><label>General crew call</label><input type="time" value={toInput(data.general)} onChange={(e) => e.target.value && set({ general: fromInput(e.target.value) })} /></div>
              <div className="field"><label>Shooting call</label><input type="time" value={toInput(data.shooting)} onChange={(e) => e.target.value && set({ shooting: fromInput(e.target.value, data.general) })} /></div>
              <div className="field"><label>Estimated wrap</label><input type="time" value={toInput(data.wrap)} onChange={(e) => e.target.value && set({ wrap: fromInput(e.target.value, data.general) })} /></div>
              <div className="field"><label>Banner (safety note, reminder)</label><input type="text" value={data.banner} onChange={(e) => set({ banner: e.target.value })} placeholder="Closed set. No guests." /></div>
              <h3 style={{ marginTop: 18 }}>Schedule</h3>
              {data.schedule.map((row, i) => (
                <div className="row" key={i} style={{ marginTop: 8 }}>
                  <input type="time" value={toInput(row.time)} onChange={(e) => { const s = [...data.schedule]; s[i] = { ...row, time: fromInput(e.target.value, data.general) }; set({ schedule: s }); }} style={{ width: 110 }} aria-label="Time" />
                  <input type="text" value={row.scene} placeholder="Sc." onChange={(e) => { const s = [...data.schedule]; s[i] = { ...row, scene: e.target.value }; set({ schedule: s }); }} style={{ width: 60 }} aria-label="Scene" />
                  <input type="text" value={row.text} placeholder={row.meal ? 'Lunch' : 'Description'} onChange={(e) => { const s = [...data.schedule]; s[i] = { ...row, text: e.target.value }; set({ schedule: s }); }} style={{ flex: 1, minWidth: 100 }} aria-label="Description" />
                  <button className="ic" type="button" aria-label="Remove row" onClick={() => set({ schedule: data.schedule.filter((_, j) => j !== i) })}>×</button>
                </div>
              ))}
              <div className="row">
                <button className="btn sm" type="button" onClick={() => set({ schedule: [...data.schedule, { time: data.schedule.at(-1)?.time ?? data.shooting, scene: '', text: '', setups: '', meal: false }] })}>+ Row</button>
                <button className="btn ghost sm" type="button" onClick={() => set({ schedule: [...data.schedule, { time: (data.schedule.at(-1)?.time ?? data.shooting) + 60, scene: '', text: 'Meal', setups: '', meal: true }] })}>+ Meal</button>
                {r.data.scenes.length > 0 && <select className="inp" style={{ width: 'auto' }} value="" aria-label="Add a scene" onChange={(e) => { const sc = r.data.scenes.find((x) => x.number === e.target.value); if (sc) set({ schedule: [...data.schedule, { time: data.schedule.at(-1)?.time ?? data.shooting, scene: sc.number, text: sc.heading, setups: '', meal: false }] }); }}>
                  <option value="">+ Scene from the script</option>{r.data.scenes.map((sc) => <option key={sc.number} value={sc.number}>{sc.number} {sc.heading}</option>)}</select>}
              </div>
            </>}
            {step === 1 && <>
              {canEdit && <PickPlace list={list.data} onPick={set} />}
              {[['location', 'Set location'], ['parking', 'Parking'], ['hospital', 'Nearest hospital'], ['medic', 'Set medic'], ['weather', 'Weather'], ['sunrise', 'Sunrise'], ['sunset', 'Sunset']].map(([k, l]) => (
                <div className="field" key={k}><label>{l}</label><input type="text" value={data[k]} onChange={(e) => set({ [k]: e.target.value })} /></div>
              ))}
              {r.data.weatherOn && <WeatherButton id={id} data={data} date={meta.date} disabled={dirty || save.busy} onFilled={take} />}
              <h3 style={{ marginTop: 18 }}>Department notes</h3>
              {NOTE_DEPTS.map((d) => <div className="field" key={d}><label>{d}</label><input type="text" value={data.notes?.[d] || ''} onChange={(e) => set({ notes: { ...data.notes, [d]: e.target.value } })} /></div>)}
              <div className="field"><label>Advance schedule (tomorrow)</label><textarea rows={3} value={data.advance} onChange={(e) => set({ advance: e.target.value })} /></div>
              <div className="field"><label>Walkie channels</label><textarea rows={2} value={data.walkie} onChange={(e) => set({ walkie: e.target.value })} /></div>
            </>}
            {step === 2 && <>
              <p className="muted">Only signed cast and crew go on the sheet. Call times cascade from the general call: cast by their offset, crew by department precall.</p>
              <h3 style={{ marginTop: 14 }}>Department precalls</h3>
              {depts.map((d) => <div className="field" key={d}><label>{d} (minutes before general call)</label><input type="text" inputMode="numeric" value={data.precalls?.[d] || ''} onChange={(e) => set({ precalls: { ...data.precalls, [d]: Number(e.target.value) || 0 } })} /></div>)}
              {!depts.length && <p className="muted">No signed crew yet.</p>}
              <h3 style={{ marginTop: 14 }}>Cast calls</h3>
              <ul style={{ paddingLeft: 18 }}>{r.data.cast.map((c) => <li key={c.id}>{c.name}: {fmtTime(data.general + (c.offset || 0))}</li>)}</ul>
              <p className="note">Change a person's offset in their Cast & Crew card.</p>
              {r.data.waiting.length > 0 && <><h3 style={{ marginTop: 14 }}>Waiting to sign ({r.data.waiting.length})</h3><ul style={{ paddingLeft: 18 }}>{r.data.waiting.map((w, i) => <li key={i}>{w.name} · {w.status}</li>)}</ul></>}
            </>}
            {step === 3 && <Layout data={data} set={set} />}
            {step === 3 && r.data.templatesOn && <TemplatesPanel id={id} projectId={project.id} canEdit={canEdit} isProducer={isProducer} dirty={dirty || save.busy} onApplied={(d) => take(d)} />}
            {step === 4 && <Publish id={id} r={r} isProducer={isProducer} dirty={dirty} toast={toast} onPublished={r.reload} />}
          </fieldset>
        </section>
        <div className="cs-preview"><Paper payload={payload} /></div>
      </div>}
    </>
  );
}

function Layout({ data, set }) {
  const layout = data.layout;
  const hidden = data.hidden || [];
  const move = (i, d) => { const l = [...layout]; [l[i], l[i + d]] = [l[i + d], l[i]]; set({ layout: l }); };
  return (
    <>
      <p className="muted">Order the sheet and hide what you don't need. The header stays on top.</p>
      <ul className="lay-list" style={{ marginTop: 10 }}>
        {layout.map((k, i) => (
          <li key={k} className={`lay${hidden.includes(k) ? ' off' : ''}`}>
            <span className="grip" aria-hidden="true">⋮⋮</span>
            <div className="t"><b>{SECTION_LABELS[k]}</b><span>{hidden.includes(k) ? 'Hidden' : 'Shown'}</span></div>
            {k !== 'header' && <div className="lay-btns">
              <button className="ic" type="button" disabled={i <= 1} aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
              <button className="ic" type="button" disabled={i === layout.length - 1} aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
              <button className="ic" type="button" onClick={() => set({ hidden: hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k] })}>{hidden.includes(k) ? 'Show' : 'Hide'}</button>
            </div>}
          </li>
        ))}
      </ul>
      <div className="row"><button className="btn ghost sm" type="button" onClick={() => set({ layout: SECTIONS, hidden: ['walkie'] })}>Reset layout</button></div>
    </>
  );
}

function Publish({ id, r, isProducer, dirty, toast, onPublished }) {
  const a = useAction();
  const [tab, setTab] = useState('crew');
  const [ready, setReady] = useState(false);
  const [links, setLinks] = useState([]);
  const { cast, crew, team, recipients, emailReady, smsOn, confirmOn, sheet } = r.data;
  const groups = { crew: [...crew, ...team.map((t) => ({ id: `team:${t.id}`, name: t.name, role: t.title }))], talent: cast.map((c) => ({ ...c, role: c.character })), clients: [] };
  const rec = (pid) => recipients.find((x) => x.person_id === pid);
  return (
    <>
      <div className="seg">{[['crew', 'Crew'], ['talent', 'Talent'], ['clients', 'Clients']].map(([k, l]) => <button key={k} type="button" aria-selected={tab === k} onClick={() => setTab(k)}>{l} ({groups[k].length})</button>)}</div>
      <div className="rec">
        {groups[tab].map((p) => { const x = rec(p.id); return (
          <div className="rec-row" key={p.id}><b style={{ flex: 1 }}>{p.name}</b><span className="muted" style={{ fontSize: 12 }}>{p.role}</span>
            {x && <span className={`pill ${x.confirmed_at ? 'ok' : x.first_viewed_at ? 'info' : ''}`}>{x.confirmed_at ? 'Confirmed' : x.first_viewed_at ? `Opened ${x.view_count}×` : `Sent v${x.version}`}</span>}</div>
        ); })}
        {!groups[tab].length && <p className="muted">{tab === 'clients' ? 'Client recipients come with a later update.' : 'No one here yet.'}</p>}
      </div>
      <div className="sw"><div className="t"><b>Email</b><span>{emailReady ? 'Each person gets their own link' : 'Email is off: you\'ll get links to send yourself'}</span></div><span className={`pill ${emailReady ? 'ok' : ''}`}>{emailReady ? 'On' : 'Off'}</span></div>
      {smsOn && <TextsPanel id={id} version={sheet.version} isProducer={isProducer} />}
      {isProducer && !ready && <div className="row"><button className="btn gold" type="button" disabled={dirty} onClick={() => setReady(true)}>{sheet.version ? 'Send a revised version' : 'Publish'}</button>{dirty && <span className="muted">Saving first…</span>}</div>}
      {ready && (
        <div className="ready">
          <b>Ready to send?</b>
          <span>Version {sheet.version + 1} goes to {cast.length + crew.length} signed cast and crew and {team.length} on the studio team.{r.data.waiting.length ? ` ${r.data.waiting.length} not yet signed are left off.` : ''}{smsOn ? ' Anyone who said yes to texts also gets their call time by text.' : ''}</span>
          <div className="row" style={{ marginTop: 4 }}>
            <button className="btn gold" type="button" disabled={a.busy} onClick={() => a.run(async () => { const o = await post(`/api/callsheets/${id}/publish`); setLinks(o.links); setReady(false); toast(`${o.emailed ? `Sent to ${o.sent}` : `Published. Copy the ${o.sent} links below.`}${o.texts?.queued ? ` ${o.texts.providerReady ? `${o.texts.sent} texted.` : `${o.texts.queued} texts ready.`}` : ''}`); onPublished(); })}>{a.busy ? 'Sending…' : 'Send it'}</button>
            <button className="btn ghost" type="button" onClick={() => setReady(false)}>Not yet</button>
          </div>
        </div>
      )}
      {confirmOn && <ConfirmationsPanel id={id} version={sheet.version} isProducer={isProducer} />}
      {links.length > 0 && <div className="track"><b>Links to send</b>{links.map((l) => <div key={l.link} className="rec-row"><span style={{ flex: 1 }}>{l.name}</span><button className="ic" type="button" onClick={() => { navigator.clipboard?.writeText?.(l.link)?.catch?.(() => {}); toast('Copied'); }}>Copy link</button></div>)}</div>}
      <ErrorNote error={a.error} />
    </>
  );
}
