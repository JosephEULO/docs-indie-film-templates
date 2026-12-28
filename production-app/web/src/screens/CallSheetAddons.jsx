// The call sheet add-ons' screens. Each one shows only while its module switch is on:
// confirmations and resend, call times by text (and the person's own consent), the production report,
// weather from the location, and studio templates.
import { useState, useEffect, useRef } from 'react';
import { get, post, put, patch, del } from '../api.js';
import { ErrorNote, Loading, Pill, useAction, useLoad, useToast, fmtTime, toInput, fromInput, eighthsLabel } from '../ui.jsx';
import { go } from '../App.jsx';
import './CallSheetAddons.css';

const isOff = (e) => e?.status === 403 && e?.data?.code === 'module_off';
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const copy = (text, toast) => { navigator.clipboard?.writeText?.(text)?.catch?.(() => {}); toast('Copied'); };

/** Loads from the API and treats "this module is switched off" as nothing to show. */
function useAddon(path, deps) {
  const r = useLoad(async () => {
    if (!path) return { skip: true };
    try { return await get(path); } catch (e) { if (isOff(e)) return { off: true }; throw e; }
  }, deps);
  return { ...r, off: Boolean(r.data?.off) };
}

// --- Call times by text: the person's own yes, on their own page -------------------------------------------------

export function MyTextConsent({ personId, person }) {
  const r = useAddon(`/api/me/work/${personId}/text-consent`, [personId]);
  const a = useAction();
  const toast = useToast();
  const [phone, setPhone] = useState(null);
  const [editing, setEditing] = useState(false);
  if (r.loading || r.off || r.error) return null; // switched off, or not loading: never get in the way of the rest of the page
  const c = r.data;
  const value = phone ?? (c.phone || person?.phone || '');
  const save = (optIn) => a.run(async () => {
    await put(`/api/me/work/${personId}/text-consent`, optIn ? { optIn: true, phone: value } : { optIn: false });
    toast(optIn ? 'You\'ll get your call times by text' : 'Texts are off');
    setEditing(false); setPhone(null); r.reload();
  });
  return (
    <section className="panel panel-b cs-addon" style={{ marginTop: 16 }}>
      <h3>Call times by text</h3>
      {c.optedIn && !editing ? (
        <>
          <p style={{ marginTop: 6 }}>You said yes on {when(c.consentedAt)}. When a call sheet goes out, you'll get a short text at <b className="mono">{c.phone}</b> with your call time and a link to the sheet.</p>
          <div className="row">
            <button className="btn sm" type="button" onClick={() => setEditing(true)}>Change number</button>
            <button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => save(false)}>Stop texting me</button>
          </div>
          <p className="note">You can also reply STOP to any of these texts.</p>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save(true); }}>
          <p className="muted" style={{ marginTop: 6 }}>Get a short text with your call time and a link to the call sheet whenever one goes out. Only you can turn this on, and you can turn it off any time.</p>
          <div className="field"><label htmlFor="cs-sms-phone">Mobile number</label>
            <input id="cs-sms-phone" type="tel" inputMode="tel" autoComplete="tel" value={value} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 555 0123" /></div>
          <label className="row" style={{ alignItems: 'center' }}>
            <input className="chk" type="checkbox" required defaultChecked={editing} /> OK to text me my call times for this production
          </label>
          <div className="row">
            <button className="btn gold sm" type="submit" disabled={a.busy}>{editing ? 'Save number' : 'Turn on texts'}</button>
            {editing && <button className="btn ghost sm" type="button" onClick={() => { setEditing(false); setPhone(null); }}>Cancel</button>}
          </div>
          <p className="note">Message and data rates may apply. Reply STOP to any text to stop them.{c.withdrawnAt ? ` You turned texts off on ${when(c.withdrawnAt)}.` : ''}</p>
        </form>
      )}
      <ErrorNote error={a.error} />
    </section>
  );
}

// --- Confirmations and resend ---------------------------------------------------------------------------------------

const SEND_LABEL = { publish: 'Sent', resend_unopened: 'Sent again (not opened)', resend_unconfirmed: 'Sent again (not confirmed)', text: 'Texted' };
const CHANNEL_LABEL = { email: 'by email', link: 'as a link to copy', text: 'by text' };

export function ConfirmationsPanel({ id, version, isProducer }) {
  const r = useAddon(`/api/callsheets/${id}/confirmations`, [id, version]);
  const a = useAction();
  const toast = useToast();
  const [ask, setAsk] = useState(null);
  const [links, setLinks] = useState([]);
  const [open, setOpen] = useState(null);
  if (r.off) return null;
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const c = r.data;
  if (!c.published) return <div className="cs-addon track"><b>Confirmations</b><p className="muted">Once you publish, you'll see who opened the call sheet and who confirmed it.</p></div>;
  const unopened = c.recipients.filter((x) => !x.firstViewedAt);
  const unconfirmed = c.recipients.filter((x) => !x.confirmedAt);
  const resend = (who) => a.run(async () => {
    const o = await post(`/api/callsheets/${id}/resend`, { who });
    setAsk(null); setLinks(o.links || []);
    toast(o.resent === 0 ? 'No one to send it to' : o.emailed ? `Sent again to ${o.resent}` : `Copy the ${o.resent} new links below`);
    r.reload();
  });
  return (
    <div className="cs-addon track">
      <div className="row" style={{ marginTop: 0, alignItems: 'baseline' }}>
        <b style={{ flex: 1 }}>Confirmations, version {c.version}</b>
        <span className="muted" style={{ fontSize: 12.5 }}>{c.counts.opened} of {c.counts.total} opened · {c.counts.confirmed} confirmed</span>
      </div>
      <div className="rec">
        {c.recipients.map((x) => (
          <div key={x.personId}>
            <div className="rec-row">
              <button type="button" className="linkish" style={{ flex: 1 }} aria-expanded={open === x.personId} onClick={() => setOpen(open === x.personId ? null : x.personId)}><b>{x.name}</b></button>
              <span className="muted" style={{ fontSize: 12 }}>
                {x.confirmedAt ? `Confirmed ${when(x.confirmedAt)}` : x.firstViewedAt ? `Opened ${when(x.firstViewedAt)}${x.viewCount > 1 ? ` · ${x.viewCount} times` : ''}` : 'Not opened yet'}
              </span>
              <Pill tone={x.confirmedAt ? 'ok' : x.firstViewedAt ? 'info' : ''}>{x.confirmedAt ? 'Confirmed' : x.firstViewedAt ? 'Opened' : 'Waiting'}</Pill>
            </div>
            {open === x.personId && (
              <ul className="cs-sendlog">
                {x.sends.length ? x.sends.map((s, i) => <li key={i}>{SEND_LABEL[s.kind]} {CHANNEL_LABEL[s.channel]} · version {s.version} · {when(s.at)}</li>) : <li>No sends recorded yet.</li>}
              </ul>
            )}
          </div>
        ))}
      </div>
      {isProducer && !ask && (
        <div className="row">
          <button className="btn sm" type="button" disabled={!unopened.length || a.busy} onClick={() => setAsk('unopened')}>Resend to people who haven't opened it ({unopened.length})</button>
          <button className="btn sm" type="button" disabled={!unconfirmed.length || a.busy} onClick={() => setAsk('unconfirmed')}>Resend to people who haven't confirmed ({unconfirmed.length})</button>
        </div>
      )}
      {ask && (
        <div className="ready">
          <b>Send it again?</b>
          <span>{(ask === 'unopened' ? unopened : unconfirmed).map((x) => x.name).join(', ')} get{(ask === 'unopened' ? unopened : unconfirmed).length === 1 ? 's' : ''} a fresh link to version {c.version}. {c.emailReady ? 'It goes by email.' : 'Email is off, so you\'ll get the links to send yourself.'} Links they already have keep working.</span>
          <div className="row" style={{ marginTop: 4 }}>
            <button className="btn gold" type="button" disabled={a.busy} onClick={() => resend(ask)}>{a.busy ? 'Sending…' : 'Send again'}</button>
            <button className="btn ghost" type="button" onClick={() => setAsk(null)}>Not now</button>
          </div>
        </div>
      )}
      {links.length > 0 && <div className="track"><b>New links to send</b>{links.map((l) => <div key={l.link} className="rec-row"><span style={{ flex: 1 }}>{l.name}</span><button className="ic" type="button" onClick={() => copy(l.link, toast)}>Copy link</button></div>)}</div>}
      <ErrorNote error={a.error} />
    </div>
  );
}

// --- Call times by text: the producer's side ----------------------------------------------------------------------

const TEXT_STATUS = { queued: ['Ready', 'info'], sent: ['Sent', 'ok'], failed: ['Didn\'t go', 'bad'], skipped: ['Skipped', ''] };

export function TextsPanel({ id, version, isProducer }) {
  const [state, setState] = useState(null);
  const r = useAddon(isProducer ? `/api/callsheets/${id}/texts` : null, [id, version, isProducer]);
  const a = useAction();
  const toast = useToast();
  useEffect(() => { setState(null); }, [version]);
  if (!isProducer) return <div className="sw"><div className="t"><b>Text message</b><span>Producers can see and send call time texts.</span></div></div>;
  if (r.off) return null;
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const t = state || r.data;
  const current = t.texts.filter((x) => x.version === t.version);
  const failed = current.filter((x) => x.status === 'failed').length;
  const send = (retryFailed) => a.run(async () => {
    const o = await post(`/api/callsheets/${id}/texts`, retryFailed ? { retryFailed: true } : {});
    setState(o);
    toast(o.providerReady ? `${o.sent} text${o.sent === 1 ? '' : 's'} sent` : o.queued ? `${o.queued} text${o.queued === 1 ? '' : 's'} ready` : 'Everyone who said yes already has one');
  });
  return (
    <div className="cs-addon track">
      <div className="row" style={{ marginTop: 0, alignItems: 'baseline' }}><b style={{ flex: 1 }}>Call times by text</b><Pill tone={t.providerReady ? 'ok' : 'warn'}>{t.providerReady ? 'Ready to send' : 'No text provider yet'}</Pill></div>
      {!t.providerReady && <p className="note" style={{ display: 'block' }}>Texts are ready but not sent, because no text provider is set up yet. They wait here and can go out once one is connected.</p>}
      <p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>
        {t.optedIn.length ? `Said yes to texts: ${t.optedIn.join(', ')}.` : 'No one on this sheet has said yes to texts yet.'}
        {t.notOptedIn.length ? ` Not yet: ${t.notOptedIn.join(', ')}. People turn texts on from their own page in the app.` : ''}
      </p>
      {current.length > 0 && <div className="rec">{current.map((x) => (
        <div key={x.id} className="rec-row" title={x.body}>
          <span style={{ flex: 1 }}><b>{x.name}</b> <span className="muted mono" style={{ fontSize: 12 }}>{x.phone}</span></span>
          {x.error && x.status === 'failed' && <span className="muted" style={{ fontSize: 12 }}>{x.error}</span>}
          <Pill tone={TEXT_STATUS[x.status][1]}>{TEXT_STATUS[x.status][0]}</Pill>
        </div>
      ))}</div>}
      {current[0] && <p className="note" style={{ display: 'block' }}>Each text reads like: “{current[0].body.replace(/https:\/\/\S+/, '[their link]')}”</p>}
      <div className="row">
        <button className="btn sm" type="button" disabled={!t.published || a.busy} onClick={() => send(false)}>{a.busy ? 'Working…' : 'Text call times'}</button>
        {failed > 0 && <button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => send(true)}>Try the {failed} that didn't go again</button>}
        {!t.published && <span className="muted" style={{ fontSize: 12.5 }}>Publish first. Texts carry the link to the published sheet.</span>}
      </div>
      <ErrorNote error={a.error} />
    </div>
  );
}

// --- Weather, sunrise, sunset and map ------------------------------------------------------------------------------

export function WeatherButton({ id, data, date, disabled, onFilled }) {
  const a = useAction();
  const [res, setRes] = useState(null);
  const geoOk = data.geo?.mapUrl && data.geo.forLocation === data.location;
  return (
    <div className="cs-addon cs-weather">
      <div className="row" style={{ alignItems: 'center' }}>
        <button className="btn sm" type="button" disabled={disabled || a.busy || !data.location || !date}
          onClick={() => a.run(async () => { const o = await post(`/api/callsheets/${id}/weather`, {}); setRes(o); onFilled({ weather: o.weather, sunrise: o.sunrise, sunset: o.sunset, geo: o.geo }); })}>
          {a.busy ? 'Looking it up…' : 'Fill weather, sunrise and sunset'}
        </button>
        {geoOk && <a className="btn ghost sm" href={data.geo.mapUrl} target="_blank" rel="noreferrer">Open the map</a>}
      </div>
      <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
        {!data.location || !date ? 'Add the set location and the shoot date first.'
          : res ? `Looked up ${res.place}.${res.message ? ` ${res.message}` : ''}`
            : geoOk ? `Last looked up for ${data.geo.place}${data.geo.date ? ` on ${data.geo.date}` : ''}.` : 'Uses the set location and the shoot date. Free weather and map services, nothing to set up.'}
      </p>
      <ErrorNote error={a.error} />
    </div>
  );
}

// --- Studio templates -----------------------------------------------------------------------------------------------

export function TemplatesPanel({ id, projectId, canEdit, isProducer, dirty, onApplied }) {
  const r = useAddon(`/api/projects/${projectId}/cs-templates`, [projectId]);
  const a = useAction();
  const toast = useToast();
  const [name, setName] = useState('');
  const [taken, setTaken] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [renaming, setRenaming] = useState(null);
  if (r.off) return null;
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const templates = r.data.templates;
  const save = (replace) => a.run(async () => {
    try {
      await post(`/api/callsheets/${id}/templates`, { name, replace });
      toast(replace ? 'Template updated' : 'Template saved for the studio'); setName(''); setTaken(false); r.reload();
    } catch (e) { if (e.data?.code === 'name_taken') { setTaken(true); return; } throw e; }
  });
  return (
    <div className="cs-addon" style={{ marginTop: 20 }}>
      <h3>Studio templates</h3>
      <p className="muted" style={{ fontSize: 12.5 }}>A template keeps the layout, department notes, precalls, banner, walkie channels, call times and the shape of the schedule. Never dates, locations or people. Every project in this studio can use it.</p>
      {canEdit && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); save(false); }}>
          <input className="inp" style={{ flex: 1, minWidth: 160 }} type="text" value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setTaken(false); }} placeholder="Name it, like Night exteriors" aria-label="Template name" />
          <button className="btn sm" type="submit" disabled={a.busy || dirty || name.trim().length < 2}>Save as template</button>
        </form>
      )}
      {taken && <div className="ready"><span>The studio already has a template called “{name.trim()}”. Replace it with this day's setup?</span>
        <div className="row" style={{ marginTop: 4 }}><button className="btn gold sm" type="button" disabled={a.busy} onClick={() => save(true)}>Replace it</button><button className="btn ghost sm" type="button" onClick={() => setTaken(false)}>Keep both, I'll rename</button></div></div>}
      <ul className="lay-list" style={{ marginTop: 10 }}>
        {templates.map((t) => (
          <li key={t.id} className="lay">
            <div className="t">
              {renaming?.id === t.id
                ? <input className="inp" type="text" value={renaming.name} maxLength={60} aria-label="New name" onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} />
                : <><b>{t.name}</b><span>{t.general != null ? `General call ${fmtTime(t.general)} · ` : ''}{t.scheduleRows} schedule row{t.scheduleRows === 1 ? '' : 's'}{t.notes ? ` · ${t.notes} note${t.notes === 1 ? '' : 's'}` : ''}</span></>}
            </div>
            <div className="lay-btns">
              {renaming?.id === t.id ? <>
                <button className="ic" type="button" disabled={a.busy} onClick={() => a.run(async () => { await patch(`/api/cs-templates/${t.id}`, { name: renaming.name }); setRenaming(null); r.reload(); })}>Save</button>
                <button className="ic" type="button" onClick={() => setRenaming(null)}>Cancel</button>
              </> : <>
                {canEdit && <button className="ic" type="button" disabled={dirty || a.busy} onClick={() => setConfirm(t)}>Apply</button>}
                {isProducer && <button className="ic" type="button" onClick={() => setRenaming({ id: t.id, name: t.name })}>Rename</button>}
                {isProducer && <button className="ic" type="button" disabled={a.busy} onClick={() => a.run(async () => { if (!window.confirm(`Delete the template “${t.name}”? Call sheets made from it stay as they are.`)) return; await del(`/api/cs-templates/${t.id}`); toast('Template deleted'); r.reload(); })}>Delete</button>}
              </>}
            </div>
          </li>
        ))}
        {!templates.length && <li className="muted" style={{ fontSize: 12.5 }}>No templates in this studio yet.</li>}
      </ul>
      {confirm && (
        <div className="ready">
          <b>Use “{confirm.name}” on this day?</b>
          <span>It replaces the layout, department notes, precalls, banner, walkie channels, call times and schedule here. The date, location and people stay as they are.</span>
          <div className="row" style={{ marginTop: 4 }}>
            <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => a.run(async () => { const o = await post(`/api/callsheets/${id}/apply-template`, { templateId: confirm.id }); setConfirm(null); onApplied(o.data); toast(`Applied “${confirm.name}”`); })}>Apply it</button>
            <button className="btn ghost sm" type="button" onClick={() => setConfirm(null)}>Not now</button>
          </div>
        </div>
      )}
      {dirty && <p className="note">Saving your changes first…</p>}
      <ErrorNote error={a.error} />
    </div>
  );
}

/** On the list of shoot days: start the next day from a studio template. */
export function NewDayFromTemplate({ project }) {
  const r = useAddon(`/api/projects/${project.id}/cs-templates`, [project.id]);
  const a = useAction();
  const [pick, setPick] = useState('');
  if (r.off || r.loading || r.error || !r.data.templates.length) return null;
  return (
    <span className="row cs-addon" style={{ marginTop: 0, alignItems: 'center' }}>
      <select className="inp" style={{ width: 'auto' }} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Template for the new day">
        <option value="">From a template…</option>{r.data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <button className="btn sm" type="button" disabled={!pick || a.busy} onClick={() => a.run(async () => { const o = await post(`/api/projects/${project.id}/callsheets/from-template`, { templateId: pick }); go(`/project/${project.id}/calls/${o.id}`); })}>New day from template</button>
      {a.error && <span className="muted" role="alert" style={{ fontSize: 12.5 }}>{a.error.message}</span>}
    </span>
  );
}

// --- Production report -----------------------------------------------------------------------------------------------

const SCENE_OPTS = [['', 'Not marked'], ['complete', 'Complete'], ['partial', 'Partial'], ['not_shot', 'Not shot']];
const PEOPLE_OPTS = [['present', 'Present'], ['late', 'Late'], ['absent', 'Absent']];
const label = (opts, v) => opts.find(([k]) => k === v)?.[1] || '';

function TimeIn({ value, onChange, base, ...rest }) {
  return <input type="time" value={value == null ? '' : toInput(value)} onChange={(e) => onChange(e.target.value ? fromInput(e.target.value, base) : null)} {...rest} />;
}

export function ReportView({ id, canEdit, isProducer }) {
  const r = useAddon(`/api/callsheets/${id}/report`, [id]);
  const [state, setState] = useState(null);
  const [actuals, setActuals] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [reason, setReason] = useState('');
  const [asking, setAsking] = useState(null);
  const save = useAction();
  const a = useAction();
  const toast = useToast();
  const timer = useRef(null);
  useEffect(() => { if (r.data && !r.off && !state) { setState(r.data); setActuals(r.data.report.actuals); } }, [r.data, r.off, state]);
  const locked = state?.report.status === 'locked';
  useEffect(() => {
    if (!dirty || locked || !canEdit) return undefined;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save.run(async () => { const o = await put(`/api/callsheets/${id}/report`, { actuals }); setState((s) => ({ ...o, report: { ...o.report, actuals: s.report.actuals } })); setDirty(false); }), 900);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actuals, dirty]);
  if (r.off) return <p className="muted">The production report is switched off for this project.</p>;
  if (r.error) return <ErrorNote error={r.error} />;
  if (r.loading || !state || !actuals) return <Loading />;
  const { planned, events } = state;
  const set = (p) => { setActuals((x) => ({ ...x, ...p })); setDirty(true); };
  const setRow = (key, i, p) => set({ [key]: actuals[key].map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const replace = (o) => { setState(o); setActuals(o.report.actuals); setDirty(false); };
  const base = planned.general;
  const pages = actuals.pagesShot ?? null;
  return (
    <div className="cs-build">
      <section className="panel cs-edit">
        <div className="panel-h"><h3>Production report</h3><Pill tone={locked ? 'ok' : ''}>{locked ? 'Locked' : 'Draft'}</Pill></div>
        <fieldset disabled={!canEdit || locked} className="panel-b" style={{ border: 0, margin: 0, minWidth: 0 }}>
          <p className="muted" style={{ fontSize: 12.5 }}>The plan comes from the call sheet and the shot list. Fill in what actually happened; it saves as you go.</p>
          <h3 style={{ marginTop: 14 }}>Times</h3>
          <div className="field"><label>First shot (planned shooting call {fmtTime(planned.shooting)})</label><TimeIn value={actuals.firstShot} base={base} onChange={(v) => set({ firstShot: v })} /></div>
          {actuals.meals.map((m, i) => (
            <div className="field" key={i}><label>Meal {actuals.meals.length > 1 ? i + 1 : ''} start and end</label>
              <div className="row" style={{ marginTop: 0 }}>
                <TimeIn value={m.start} base={base} aria-label="Meal start" style={{ flex: 1 }} onChange={(v) => setRow('meals', i, { start: v })} />
                <TimeIn value={m.end} base={base} aria-label="Meal end" style={{ flex: 1 }} onChange={(v) => setRow('meals', i, { end: v })} />
                <button className="ic" type="button" aria-label="Remove meal" onClick={() => set({ meals: actuals.meals.filter((_, j) => j !== i) })}>×</button>
              </div></div>
          ))}
          {actuals.meals.length < 3 && <div className="row"><button className="btn ghost sm" type="button" onClick={() => set({ meals: [...actuals.meals, { start: null, end: null }] })}>+ Meal</button></div>}
          <div className="field"><label>Camera wrap (planned {fmtTime(planned.wrap)})</label><TimeIn value={actuals.cameraWrap} base={base} onChange={(v) => set({ cameraWrap: v })} /></div>
          <div className="field"><label>Last person out</label><TimeIn value={actuals.lastOut} base={base} onChange={(v) => set({ lastOut: v })} /></div>

          <h3 style={{ marginTop: 18 }}>Scenes</h3>
          {actuals.scenes.map((s, i) => (
            <div key={s.number} className="field"><label>Scene {s.number}{planned.scenes.find((x) => x.number === s.number)?.heading ? `: ${planned.scenes.find((x) => x.number === s.number).heading}` : ''}</label>
              <div className="row" style={{ marginTop: 0 }}>
                <select className="inp" style={{ width: 'auto' }} value={s.status} onChange={(e) => setRow('scenes', i, { status: e.target.value })} aria-label={`Scene ${s.number} status`}>{SCENE_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <input className="inp" style={{ flex: 1, minWidth: 100 }} type="text" value={s.note} placeholder="Note" onChange={(e) => setRow('scenes', i, { note: e.target.value })} aria-label={`Scene ${s.number} note`} />
              </div></div>
          ))}
          {!actuals.scenes.length && <p className="muted" style={{ fontSize: 12.5 }}>No scenes on the call sheet's schedule or shot list for this day.</p>}
          <div className="field"><label>Pages shot (planned {eighthsLabel(planned.plannedEighths)})</label>
            <div className="row" style={{ marginTop: 0, alignItems: 'center' }}>
              <input className="inp" style={{ width: 80 }} type="text" inputMode="numeric" aria-label="Whole pages" value={pages == null ? '' : Math.floor(pages / 8)} onChange={(e) => set({ pagesShot: e.target.value === '' && !(pages % 8) ? null : (Number(e.target.value) || 0) * 8 + ((pages ?? 0) % 8) })} />
              <span className="muted">and</span>
              <select className="inp" style={{ width: 'auto' }} aria-label="Eighths" value={pages == null ? 0 : pages % 8} onChange={(e) => set({ pagesShot: Math.floor((pages ?? 0) / 8) * 8 + Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}/8</option>)}</select>
            </div></div>
          <div className="field"><label>Setups completed (planned {planned.setups.length}, shots ticked done {planned.shotsDone} of {planned.shotsPlanned})</label>
            <input className="inp" type="text" inputMode="numeric" value={actuals.setupsCompleted ?? ''} onChange={(e) => set({ setupsCompleted: e.target.value === '' ? null : Number(e.target.value) || 0 })} /></div>

          <h3 style={{ marginTop: 18 }}>Cast and crew</h3>
          {actuals.people.map((p, i) => (
            <div key={p.id || i} className="field"><label>{p.name}</label>
              <div className="row" style={{ marginTop: 0 }}>
                <select className="inp" style={{ width: 'auto' }} value={p.status} onChange={(e) => setRow('people', i, { status: e.target.value })} aria-label={`${p.name} attendance`}>{PEOPLE_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <input className="inp" style={{ flex: 1, minWidth: 100 }} type="text" value={p.note} placeholder="Note" onChange={(e) => setRow('people', i, { note: e.target.value })} aria-label={`${p.name} note`} />
              </div></div>
          ))}
          {!actuals.people.length && <p className="muted" style={{ fontSize: 12.5 }}>No signed cast or crew on the call sheet.</p>}

          <h3 style={{ marginTop: 18 }}>Incidents and notes</h3>
          <label className="row" style={{ alignItems: 'center' }}><input className="chk" type="checkbox" checked={actuals.injury} onChange={(e) => set({ injury: e.target.checked })} /> Someone was hurt today</label>
          <div className="field"><label>Incidents and injuries</label><textarea rows={3} value={actuals.incidents} onChange={(e) => set({ incidents: e.target.value })} placeholder="What happened, who was involved, what was done" /></div>
          <div className="field"><label>Notes</label><textarea rows={3} value={actuals.notes} onChange={(e) => set({ notes: e.target.value })} /></div>
        </fieldset>
        <div className="panel-b" style={{ paddingTop: 0 }}>
          <p className="muted" style={{ fontSize: 12.5 }}>{save.busy ? 'Saving…' : dirty ? 'Unsaved changes' : state.report.updatedAt ? `Saved ${when(state.report.updatedAt)}` : 'Nothing saved yet'}</p>
          <ErrorNote error={save.error} />
          {isProducer && !locked && !asking && <div className="row"><button className="btn gold sm" type="button" disabled={dirty || save.busy} onClick={() => setAsking('lock')}>Lock the report</button></div>}
          {asking === 'lock' && <div className="ready"><b>Lock this report?</b><span>Once locked it can't be changed. A producer can unlock it, with a reason that's kept with the report.</span>
            <div className="row" style={{ marginTop: 4 }}><button className="btn gold sm" type="button" disabled={a.busy} onClick={() => a.run(async () => { replace(await post(`/api/callsheets/${id}/report/lock`)); setAsking(null); toast('Report locked'); })}>Lock it</button><button className="btn ghost sm" type="button" onClick={() => setAsking(null)}>Not yet</button></div></div>}
          {isProducer && locked && (
            <form className="field" onSubmit={(e) => { e.preventDefault(); a.run(async () => { replace(await post(`/api/callsheets/${id}/report/unlock`, { reason })); setReason(''); toast('Report unlocked'); }); }}>
              <label htmlFor="pr-reason">To change it, unlock it and say why</label>
              <input id="pr-reason" className="inp" type="text" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Meal times were wrong" />
              <div className="row" style={{ marginTop: 6 }}><button className="btn sm" type="submit" disabled={a.busy || reason.trim().length < 3}>Unlock</button></div>
            </form>
          )}
          <ErrorNote error={a.error} />
        </div>
      </section>
      <div className="cs-preview"><ReportPaper planned={planned} actuals={actuals} report={state.report} events={events} /></div>
    </div>
  );
}

function ReportPaper({ planned, actuals, report, events }) {
  const t = (m) => (m == null ? '—' : fmtTime(m));
  const dateLabel = planned.date ? new Date(planned.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : 'Date to be set';
  const people = [...planned.cast.map((p) => ({ ...p, kind: 'Cast' })), ...planned.crew.map((p) => ({ ...p, kind: p.department || 'Crew' }))];
  const extra = actuals.people.filter((x) => !people.some((p) => p.id === x.id));
  const sceneOf = (n) => planned.scenes.find((s) => s.number === n);
  return (
    <article className="paper pr-paper">
      <div className="ps-head">
        <div className="ps-col"><div className="ps-label">Production report</div><div className="ps-title" style={{ fontSize: 18, marginTop: 4 }}>{planned.title}</div></div>
        <div className="ps-col ps-center"><div className="ps-label">{dateLabel}</div><div className="ps-day">Day {planned.dayNumber} of {planned.totalDays}</div></div>
        <div className="ps-col"><dl className="ps-kv">
          <dt>Status</dt><dd>{report.status === 'locked' ? `Locked ${when(report.lockedAt)}` : 'Draft'}</dd>
          {planned.location && <><dt>Location</dt><dd>{planned.location}</dd></>}
          {planned.version > 0 && <><dt>Call sheet</dt><dd>Version {planned.version}</dd></>}
        </dl></div>
      </div>
      {actuals.injury && <div className="ps-banner">Injury reported. See incidents below.</div>}
      <div className="ps-sec"><div className="ps-h">Times</div>
        <div className="tscroll"><table className="ps-t"><thead><tr><th /><th>Planned</th><th>Actual</th></tr></thead><tbody>
          <tr><td>General crew call</td><td className="mono">{fmtTime(planned.general)}</td><td /></tr>
          <tr><td>First shot</td><td className="mono">{fmtTime(planned.shooting)}</td><td className="mono">{t(actuals.firstShot)}</td></tr>
          {actuals.meals.map((m, i) => <tr key={i}><td>Meal {actuals.meals.length > 1 ? i + 1 : ''}</td><td /><td className="mono">{t(m.start)} to {t(m.end)}</td></tr>)}
          <tr><td>Camera wrap</td><td className="mono">{fmtTime(planned.wrap)}</td><td className="mono">{t(actuals.cameraWrap)}</td></tr>
          <tr><td>Last person out</td><td /><td className="mono">{t(actuals.lastOut)}</td></tr>
        </tbody></table></div>
      </div>
      <div className="ps-sec"><div className="ps-h">Scenes</div>
        <div className="tscroll"><table className="ps-t"><thead><tr><th>Scene</th><th>Description</th><th>Pages</th><th>Result</th><th>Note</th></tr></thead><tbody>
          {actuals.scenes.map((s) => <tr key={s.number}><td>{s.number}</td><td>{sceneOf(s.number)?.heading || ''}</td><td className="mono">{sceneOf(s.number)?.eighths ? eighthsLabel(sceneOf(s.number).eighths) : ''}</td><td>{label(SCENE_OPTS, s.status) === 'Not marked' ? '—' : label(SCENE_OPTS, s.status)}</td><td>{s.note}</td></tr>)}
          {!actuals.scenes.length && <tr><td colSpan={5} className="ps-small">No scenes planned.</td></tr>}
        </tbody></table></div>
        <div className="pr-totals">
          <span>Pages: planned <b>{eighthsLabel(planned.plannedEighths)}</b>, shot <b>{actuals.pagesShot == null ? '—' : eighthsLabel(actuals.pagesShot)}</b></span>
          <span>Setups: planned <b>{planned.setups.length}</b>, completed <b>{actuals.setupsCompleted ?? '—'}</b></span>
          <span>Shots ticked done: <b>{planned.shotsDone} of {planned.shotsPlanned}</b></span>
        </div>
      </div>
      {planned.setups.length > 0 && <div className="ps-sec"><div className="ps-h">Setups planned</div>
        <div className="tscroll"><table className="ps-t"><thead><tr><th>Setup</th><th>Scene</th><th>Description</th><th>Shots done</th></tr></thead><tbody>
          {planned.setups.map((s) => <tr key={s.letter}><td className="mono">{s.letter}</td><td>{s.scene}</td><td>{s.description}</td><td className="mono">{s.done} of {s.shots}</td></tr>)}
        </tbody></table></div></div>}
      <div className="ps-sec"><div className="ps-h">Cast and crew</div>
        <div className="tscroll"><table className="ps-t"><thead><tr><th>Name</th><th>Role</th><th>Call</th><th>Attendance</th><th>Note</th></tr></thead><tbody>
          {people.map((p) => { const x = actuals.people.find((y) => y.id === p.id) || {}; return <tr key={p.id} className={x.status === 'absent' ? 'ps-pending' : ''}><td><b>{p.name}</b> <span className="ps-small">{p.kind}</span></td><td>{p.role}</td><td className="mono">{fmtTime(p.call)}</td><td>{label(PEOPLE_OPTS, x.status) || 'Present'}</td><td>{x.note}</td></tr>; })}
          {extra.map((x) => <tr key={x.id || x.name}><td><b>{x.name}</b> <span className="ps-small">No longer on the sheet</span></td><td /><td /><td>{label(PEOPLE_OPTS, x.status)}</td><td>{x.note}</td></tr>)}
          {!people.length && !extra.length && <tr><td colSpan={5} className="ps-small">No signed cast or crew on the call sheet.</td></tr>}
        </tbody></table></div>
      </div>
      <div className="ps-sec"><div className="ps-h">Incidents and injuries</div><div style={{ whiteSpace: 'pre-wrap' }}>{actuals.incidents || 'None reported.'}</div></div>
      {actuals.notes && <div className="ps-sec"><div className="ps-h">Notes</div><div style={{ whiteSpace: 'pre-wrap' }}>{actuals.notes}</div></div>}
      {events.length > 0 && <div className="ps-sec"><div className="ps-h">History</div>
        <ul className="pr-history">{events.map((e, i) => <li key={i}>{e.action === 'locked' ? 'Locked' : 'Unlocked'} by {e.by_name || 'a producer'}, {when(e.at)}{e.reason ? `: “${e.reason}”` : ''}</li>)}</ul></div>}
    </article>
  );
}
