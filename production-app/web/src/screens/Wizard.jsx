// "Set up your project": six steps, then the project opens on its Cast & Crew tab.
import { useState } from 'react';
import { get, post } from '../api.js';
import { Toggle, ErrorNote, useAction, useLoad } from '../ui.jsx';
import { go } from '../App.jsx';

const TYPES = [['Feature', '70+ minutes'], ['Short', 'Under 40 minutes'], ['Series', 'Episodes or a pilot'], ['Documentary', 'Non-fiction'], ['Music video', 'For an artist'], ['Other', 'Anything else']];
const PHASES = ['Development', 'Pre-production', 'Production', 'Post', 'Delivery'];
const STEPS = ['Basics', 'Phases', 'Key dates', 'Agreements', 'Modules', 'Review'];
// A line about each module where its name isn't enough. Which ones are on comes from the app's own switches.
const ABOUT = { cast: 'Invites, profiles, deal memos, signing and delivery clocks', script: 'Upload a script; scenes and cast tag themselves',
  shots: 'Grouped by camera setup A to K', calls: 'Build, preview, publish and track', editor: 'Write or import the script here', cot: 'Checks every agreement and outside right' };

export default function Wizard({ studioId }) {
  const studio = useLoad(() => get(`/api/studios/${studioId}`), [studioId]);
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ title: '', type: 'Feature', phases: [0, 1, 2, 3, 4], dates: {}, signing: 'in_app', actor: true, crew: true, modules: {} }); // modules: choices made here; anything untouched stays on
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const a = useAction();
  const mods = (studio.data?.modules ?? []).filter((m) => !['core', 'service'].includes(m.phase));
  const available = mods.filter((m) => m.appOn);
  const coming = mods.filter((m) => !m.appOn && m.phase === 'phase2');
  const docs = studio.data?.documents;
  const canNext = step !== 0 || f.title.trim().length > 0;

  const create = () => a.run(async () => {
    const r = await post(`/api/studios/${studioId}/projects`, { title: f.title, type: f.type, phases: f.phases, dates: f.dates,
      settings: { signing: f.signing, agreements: { actor: f.actor, crew: f.crew } }, modules: f.modules });
    go(`/project/${r.id}`);
  });

  return (
    <main className="wrap">
      <nav className="crumbs"><a href={`#/studio/${studioId}`}>{studio.data?.studio.name ?? 'Studio'}</a><span>/</span><span>New project</span></nav>
      <div className="head"><div><p className="eyebrow">Set up your project</p><h1>{f.title || 'New project'}</h1></div></div>
      <div className="wiz">
        <ol className="steps panel">
          {STEPS.map((s, i) => (
            <li key={s} className={i < step ? 'done' : ''}><button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => (i <= step || canNext) && setStep(i)} disabled={i > step && !canNext}><span className="num">{i + 1}</span>{s}</button></li>
          ))}
        </ol>
        <section className="panel panel-b">
          {step === 0 && <>
            <h2>What are you making?</h2>
            <div className="field"><label htmlFor="pt">Project title</label><input id="pt" type="text" maxLength={120} autoFocus value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Tráfico" /></div>
            <div className="choices">{TYPES.map(([t, d]) => <button key={t} type="button" className="choice" aria-pressed={f.type === t} onClick={() => set({ type: t })}><b>{t}</b><span>{d}</span></button>)}</div>
          </>}
          {step === 1 && <>
            <h2>Which phases will you run here?</h2>
            <p className="muted" style={{ marginTop: 6 }}>The project starts in the earliest phase you pick.</p>
            <div className="sw-list" style={{ marginTop: 10 }}>{PHASES.map((p, i) => (
              <div className="sw" key={p}><div className="t"><b>{p}</b></div><Toggle label={p} on={f.phases.includes(i)} onChange={(on) => set({ phases: on ? [...f.phases, i].sort() : f.phases.filter((x) => x !== i) })} /></div>
            ))}</div>
          </>}
          {step === 2 && <>
            <h2>Key dates</h2>
            <p className="muted" style={{ marginTop: 6 }}>All optional, and you can change them later. Actors' delivery dates count from the last shoot day, so it has to be in before their deal memos go out.</p>
            {[['prep', 'Prep starts'], ['shootStart', 'First shoot day'], ['shootEnd', 'Last shoot day'], ['lock', 'Picture lock (planned)'], ['release', 'Release (planned)']].map(([k, l]) => (
              <div className="field" key={k}><label htmlFor={k}>{l}</label><input id={k} type="date" value={f.dates[k] || ''} onChange={(e) => set({ dates: { ...f.dates, [k]: e.target.value } })} /></div>
            ))}
            <p className="note">Delivery clocks start from what actually happens (the shoot wraps, the first festival screening, the release), which you log on the Cast & Crew tab.</p>
          </>}
          {step === 3 && <>
            <h2>Agreements and signing</h2>
            <div className="sw-list" style={{ marginTop: 10 }}>
              <div className="sw"><div className="t"><b>{docs?.actor.name ?? 'Actor agreement'}</b><span>{docs && `${docs.actor.title}, used word for word`}</span></div><Toggle label="Actor agreement" on={f.actor} onChange={(v) => set({ actor: v })} /></div>
              <div className="sw"><div className="t"><b>{docs?.crew.name ?? 'Crew agreement'}</b><span>{docs && `${docs.crew.title}, used word for word`}</span></div><Toggle label="Crew agreement" on={f.crew} onChange={(v) => set({ crew: v })} /></div>
            </div>
            <h3 style={{ marginTop: 18 }}>How people sign</h3>
            <div className="choices">
              <button type="button" className="choice" aria-pressed={f.signing === 'in_app'} onClick={() => set({ signing: 'in_app' })}><b>In the app</b><span>Typed name, tick box, recorded with the exact file</span></button>
              <button type="button" className="choice" aria-pressed={f.signing === 'docusign'} onClick={() => set({ signing: 'docusign' })}><b>DocuSign</b><span>Needs the DocuSign switch, which is off for now</span></button>
            </div>
            <p className="note">Defaults: actors get their footage and scenes 90 days after the shoot ends or before the release, whichever comes first, and the final film 30 days after its release. Crew get theirs 60 days after the first festival screening or release. You can change it per person before they sign.</p>
          </>}
          {step === 4 && <>
            <h2>Modules</h2>
            <p className="muted" style={{ marginTop: 6 }}>Every feature is a switch. You can change these later on the project's Modules tab.</p>
            <div className="sw-list sw-group">{available.map((m) => (
              <div className="sw" key={m.id}><div className="t"><b>{m.label}</b>{ABOUT[m.id] && <span>{ABOUT[m.id]}</span>}</div><Toggle label={m.label} on={f.modules[m.id] !== false} onChange={(v) => set({ modules: { ...f.modules, [m.id]: v } })} /></div>
            ))}</div>
            {coming.length > 0 && <>
              <h3 style={{ marginTop: 18 }}>Coming next (off)</h3>
              <div className="sw-list sw-group">{coming.map((m) => <div className="sw" key={m.id}><div className="t"><b>{m.label}</b><span>A Super Admin turns these on when they're ready</span></div><Toggle label={m.label} on={false} disabled onChange={() => {}} /></div>)}</div>
            </>}
          </>}
          {step === 5 && <>
            <h2>Ready to create {f.title || 'your project'}?</h2>
            <dl className="kv">
              <dt>Type</dt><dd>{f.type}</dd>
              <dt>Phases</dt><dd>{f.phases.map((i) => PHASES[i]).join(', ') || 'None picked'}</dd>
              <dt>Dates</dt><dd>{Object.entries(f.dates).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'None yet'}</dd>
              <dt>Agreements</dt><dd>{[f.actor && 'Actors', f.crew && 'Crew'].filter(Boolean).join(' and ') || 'None'}</dd>
              <dt>Signing</dt><dd>{f.signing === 'in_app' ? 'In the app' : 'DocuSign (switch is off)'}</dd>
              <dt>Modules on</dt><dd>{available.filter((m) => f.modules[m.id] !== false).map((m) => m.label).join(', ')}</dd>
            </dl>
          </>}
          <ErrorNote error={a.error} />
          <div className="row" style={{ marginTop: 22 }}>
            {step > 0 && <button className="btn ghost" type="button" onClick={() => setStep(step - 1)}>Back</button>}
            {step < 5 ? <button className="btn gold" type="button" disabled={!canNext} onClick={() => setStep(step + 1)}>Next</button>
              : <button className="btn gold" type="button" disabled={a.busy || !f.title.trim()} onClick={create}>{a.busy ? 'Creating…' : 'Create project'}</button>}
          </div>
        </section>
      </div>
    </main>
  );
}
