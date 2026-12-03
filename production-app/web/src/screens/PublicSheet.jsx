// The page a cast or crew member opens from their call sheet link. Their own line is highlighted.
import { useState } from 'react';
import { get, post } from '../api.js';
import { ErrorNote, Loading, useAction, useLoad, fmtTime } from '../ui.jsx';
import Paper, { crewCall } from '../components/Paper.jsx';

export default function PublicSheet({ token }) {
  const r = useLoad(() => get(`/api/c/${token}`), [token]);
  const [confirmed, setConfirmed] = useState(false);
  const a = useAction();
  if (r.loading) return <main className="wrap"><Loading /></main>;
  if (r.error) return <main className="wrap"><ErrorNote error={r.error} /></main>;
  const p = r.data;
  const mine = p.cast.find((c) => c.id === p.you.personId) || p.crew.find((c) => c.id === p.you.personId);
  const myCall = mine ? (p.cast.includes(mine) ? p.data.general + (mine.offset || 0) : crewCall(mine, p.data)) : p.data.general;
  return (
    <main className="wrap" style={{ maxWidth: 900 }}>
      <div className="head">
        <div><p className="eyebrow">{p.project.title} · Day {p.sheet.dayNumber}</p><h1>{p.you.name}, your call is {fmtTime(myCall)}</h1></div>
        <div className="row" style={{ marginTop: 0 }}>
          {p.confirmOn && (p.you.confirmedAt || confirmed ? <span className="pill ok">Confirmed</span>
            : <button className="btn gold" type="button" disabled={a.busy} onClick={() => a.run(async () => { await post(`/api/c/${token}/confirm`); setConfirmed(true); })}>Confirm I got it</button>)}
          {p.weatherOn && p.data.location && p.data.geo?.mapUrl && p.data.geo.forLocation === p.data.location && <a className="btn" href={p.data.geo.mapUrl} target="_blank" rel="noreferrer">Map to set</a>}
          {!window.IFC_PREVIEW && <button className="btn" type="button" onClick={() => window.print()}>Print or save PDF</button>}
        </div>
      </div>
      <ErrorNote error={a.error} />
      <Paper payload={p} highlight={p.you.personId} />
    </main>
  );
}
