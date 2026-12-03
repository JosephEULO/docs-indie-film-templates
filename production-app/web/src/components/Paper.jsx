// The call sheet itself, as printed paper. Used by the builder's live preview and the recipient's page.
import { fmtTime } from '../ui.jsx';

export const SECTION_LABELS = { header: 'Header and call time', banner: 'Banner', locations: 'Locations, hospital, weather', schedule: 'Schedule', cast: 'Cast', crew: 'Crew by department', notes: 'Department notes', advance: 'Advance schedule', walkie: 'Walkie channels' };

export function crewCall(p, data) { return data.general - (data.precalls?.[p.department] || 0) + (p.offset || 0); }

export default function Paper({ payload, highlight }) {
  const { sheet, project, data, cast, crew, team, setups, waiting = [] } = payload;
  const hidden = new Set(data.hidden || []);
  const depts = [...new Set(crew.map((c) => c.department))];
  const prod = team.slice(0, 3);
  const dateLabel = sheet.date ? new Date(sheet.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : 'Date to be set';
  const blocks = {
    header: (
      <div className="ps-head" key="header">
        <div className="ps-col">
          <div className="ps-label">Production</div>
          {prod.map((t) => <div key={t.id}><b>{t.name}</b> <span className="ps-small">{t.title}</span></div>)}
        </div>
        <div className="ps-col ps-center">
          <div className="ps-title">{project.title}</div>
          <div className="ps-label" style={{ marginTop: 8 }}>General crew call</div>
          <div className="ps-call">{fmtTime(data.general)}</div>
          <div className="ps-times"><span>Shooting <b>{fmtTime(data.shooting)}</b></span><span>Est. wrap <b>{fmtTime(data.wrap)}</b></span></div>
          <div className="ps-day">Day {sheet.dayNumber} of {sheet.totalDays}</div>
        </div>
        <div className="ps-col">
          <div className="ps-label">{dateLabel}</div>
          <dl className="ps-kv">
            {data.weather && <><dt>Weather</dt><dd>{data.weather}</dd></>}
            {data.sunrise && <><dt>Sunrise</dt><dd>{data.sunrise}</dd></>}
            {data.sunset && <><dt>Sunset</dt><dd>{data.sunset}</dd></>}
            {sheet.version > 0 && <><dt>Version</dt><dd>{sheet.version}{sheet.status === 'published' ? '' : ' (draft changes)'}</dd></>}
          </dl>
        </div>
      </div>
    ),
    banner: data.banner ? <div className="ps-banner" key="banner">{data.banner}</div> : null,
    locations: (
      <div className="ps-sec" key="locations"><div className="ps-h">Locations</div>
        <div className="ps-grid3">
          <div><div className="ps-label">Set</div>{data.location || '—'}
            {payload.weatherOn && data.location && data.geo?.mapUrl && data.geo.forLocation === data.location && <div><a className="ps-map" href={data.geo.mapUrl} target="_blank" rel="noreferrer">Open the map</a></div>}</div>
          <div><div className="ps-label">Parking</div>{data.parking || '—'}</div>
          <div><div className="ps-label">Nearest hospital</div>{data.hospital || '—'}{data.medic ? <div className="ps-small">Set medic: {data.medic}</div> : null}</div>
        </div>
      </div>
    ),
    schedule: (
      <div className="ps-sec" key="schedule"><div className="ps-h">Schedule</div>
        <div className="tscroll"><table className="ps-t"><thead><tr><th>Time</th><th>Scene</th><th>Description</th><th>Setups</th></tr></thead><tbody>
          {data.schedule.map((r, i) => <tr key={i} className={r.meal ? 'ps-meal' : ''}><td className="mono">{fmtTime(r.time)}</td><td>{r.scene}</td><td>{r.text}</td><td className="mono">{r.setups}</td></tr>)}
          {!data.schedule.length && setups.map((s) => <tr key={s.letter}><td /><td>{s.scene_number}</td><td>{s.description}</td><td className="mono">{s.letter}</td></tr>)}
          {!data.schedule.length && !setups.length && <tr><td colSpan={4} className="ps-small">No schedule yet.</td></tr>}
        </tbody></table></div>
      </div>
    ),
    cast: (
      <div className="ps-sec" key="cast"><div className="ps-h">Cast</div>
        <div className="tscroll"><table className="ps-t"><thead><tr><th>#</th><th>Cast</th><th>Character</th><th>Call</th></tr></thead><tbody>
          {cast.map((c) => <tr key={c.id} style={highlight === c.id ? { background: '#f7e7a8' } : undefined}><td>{c.no}</td><td><b>{c.name}</b></td><td>{c.character}</td><td className="mono">{fmtTime(data.general + (c.offset || 0))}</td></tr>)}
          {waiting.filter((w) => w.kind === 'actor').map((w, i) => <tr key={`w${i}`} className="ps-pending"><td /><td>{w.name}</td><td>{w.role}</td><td>Not on the sheet until signed</td></tr>)}
          {!cast.length && !waiting.some((w) => w.kind === 'actor') && <tr><td colSpan={4} className="ps-small">No signed cast yet.</td></tr>}
        </tbody></table></div>
      </div>
    ),
    crew: (
      <div className="ps-sec" key="crew"><div className="ps-h">Crew</div>
        <div className="ps-depts">
          {depts.map((d) => (
            <div key={d}><div className="ps-dh">{d} {data.precalls?.[d] ? <span className="ps-pre">{data.precalls[d]} min precall</span> : null}</div>
              {crew.filter((c) => c.department === d).map((c) => <div key={c.id} className="ps-crew" style={highlight === c.id ? { background: '#f7e7a8' } : undefined}><span><b>{c.name}</b> <span className="ps-small">{c.role}</span></span><span className="mono">{fmtTime(crewCall(c, data))}</span></div>)}
            </div>
          ))}
          {waiting.filter((w) => w.kind === 'crew').map((w, i) => <div key={`w${i}`} className="ps-crew ps-pending"><span>{w.name} · {w.role}</span><span>Waiting to sign</span></div>)}
          {!crew.length && <div className="ps-small">No signed crew yet.</div>}
        </div>
      </div>
    ),
    notes: Object.values(data.notes || {}).some(Boolean) ? (
      <div className="ps-sec" key="notes"><div className="ps-h">Department notes</div>
        <div className="ps-grid2">{Object.entries(data.notes).filter(([, v]) => v).map(([k, v]) => <div key={k}><div className="ps-label">{k}</div>{v}</div>)}</div>
      </div>
    ) : null,
    advance: data.advance ? <div className="ps-sec ps-adv" key="advance"><div className="ps-h">Advance schedule</div><div style={{ whiteSpace: 'pre-wrap' }}>{data.advance}</div></div> : null,
    walkie: data.walkie ? <div className="ps-sec" key="walkie"><div className="ps-h">Walkie channels</div><div style={{ whiteSpace: 'pre-wrap' }}>{data.walkie}</div></div> : null,
  };
  return <article className="paper">{(data.layout || Object.keys(blocks)).filter((k) => !hidden.has(k)).map((k) => blocks[k])}</article>;
}
