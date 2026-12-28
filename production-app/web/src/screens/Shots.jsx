// Shot List, grouped by Camera Setup A to K. Within a setup: A/B/C cameras rolling together, then OTS, then
// close-ups (ICU), then singles.
import { useState } from 'react';
import { get, post, patch, del } from '../api.js';
import { ErrorNote, Loading, useAction, useLoad } from '../ui.jsx';

const LETTERS = 'ABCDEFGHIJK'.split('');
const GROUPS = [['abc', 'A/B/C cameras rolling together'], ['ots', 'Over the shoulder (OTS)'], ['icu', 'Close-ups (ICU)'], ['single', 'Singles']];
const SIZES = ['WS', 'MWS', 'MS', 'MCU', 'CU', 'ECU', 'Insert', 'OTS', 'POV', '2-shot'];

export default function Shots({ project, canEdit }) {
  const sheets = useLoad(() => get(`/api/projects/${project.id}/callsheets`), [project.id]);
  const [day, setDay] = useState('');
  const data = useLoad(() => get(`/api/projects/${project.id}/shots`), [project.id]);
  const a = useAction();
  if (data.loading || sheets.loading) return <Loading />;
  if (data.error) return <ErrorNote error={data.error} />;
  const setups = data.data.setups.filter((s) => (day ? s.day_id === day : !s.day_id));
  const used = setups.map((s) => s.letter);
  return (
    <div className="stack">
      <div className="row" style={{ marginTop: 0, alignItems: 'center' }}>
        <label className="select">Shoot day
          <select value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">Not on a day yet</option>
            {sheets.data?.sheets.map((s) => <option key={s.id} value={s.id}>Day {s.day_number}{s.shoot_date ? ` · ${s.shoot_date}` : ''}</option>)}
          </select>
        </label>
        <span className="spacer" />
        <div className="setup-bar" style={{ marginBottom: 0 }} aria-label="Setups used">{LETTERS.map((l) => <span key={l} className={`k${used.includes(l) ? ' used' : ''}`}>{l}</span>)}</div>
        {canEdit && <button className="btn gold sm" type="button" disabled={a.busy || used.length >= 11} onClick={() => a.run(async () => { await post(`/api/projects/${project.id}/setups`, { dayId: day || null }); data.reload(); })}>+ New setup</button>}
      </div>
      {!sheets.data?.sheets.length && <p className="note">Make a call sheet for each shoot day and you can file setups under that day.</p>}
      <div className="legend">{GROUPS.map(([k, l]) => <span key={k}><b className="mono">{k.toUpperCase()}</b> {l}</span>)}</div>
      <ErrorNote error={a.error} />
      {setups.map((s) => <Setup key={s.id} setup={s} canEdit={canEdit} onChange={data.reload} />)}
      {!setups.length && <p className="muted">No setups {day ? 'on this day' : 'yet'}. Each setup is one camera position, lettered A to K.</p>}
    </div>
  );
}

function Setup({ setup, canEdit, onChange }) {
  const [f, setF] = useState({ sceneNumber: setup.scene_number || '', description: setup.description || '', rig: setup.rig || '', estMinutes: setup.est_minutes || '' });
  const [shot, setShot] = useState({ groupKind: 'single', size: 'MS', lens: '', description: '', cameras: ['A'], movement: '' });
  const a = useAction();
  const save = () => a.run(async () => { await patch(`/api/setups/${setup.id}`, f); onChange(); });
  return (
    <section className="panel setup">
      <div className="panel-h">
        <div className="setup-id"><span className="letter">{setup.letter}</span>
          <div style={{ display: 'grid', gap: 6 }}>
            <div className="row" style={{ marginTop: 0 }}>
              <input type="text" aria-label="Scene" placeholder="Scene" value={f.sceneNumber} disabled={!canEdit} onChange={(e) => setF({ ...f, sceneNumber: e.target.value })} onBlur={save} style={{ width: 80 }} />
              <input type="text" aria-label="Camera position" placeholder="Camera position, e.g. booth, facing door" value={f.description} disabled={!canEdit} onChange={(e) => setF({ ...f, description: e.target.value })} onBlur={save} style={{ flex: 1, minWidth: 180 }} />
            </div>
            <div className="row" style={{ marginTop: 0 }}>
              <input type="text" aria-label="Rig" placeholder="Rig (sticks, dolly, gimbal)" value={f.rig} disabled={!canEdit} onChange={(e) => setF({ ...f, rig: e.target.value })} onBlur={save} style={{ flex: 1, minWidth: 140 }} />
              <input type="text" inputMode="numeric" aria-label="Minutes" placeholder="Min" value={f.estMinutes} disabled={!canEdit} onChange={(e) => setF({ ...f, estMinutes: e.target.value })} onBlur={save} style={{ width: 70 }} />
            </div>
          </div>
        </div>
        {canEdit && <button className="btn ghost sm" type="button" onClick={() => { if (window.confirm(`Delete setup ${setup.letter} and its shots?`)) a.run(async () => { await del(`/api/setups/${setup.id}`); onChange(); }); }}>Delete setup</button>}
      </div>
      {GROUPS.map(([k, l]) => {
        const shots = setup.shots.filter((x) => x.group_kind === k);
        if (!shots.length) return null;
        return (
          <div key={k}>
            <div className="group-h">{l}<span className="rule" /></div>
            <div className="tscroll"><table><tbody>{shots.map((x) => (
              <tr key={x.id}>
                <td style={{ width: 30 }}><input className="chk" type="checkbox" checked={x.done} disabled={!canEdit} aria-label={`${x.code} done`} onChange={(e) => a.run(async () => { await patch(`/api/shots/${x.id}`, { done: e.target.checked }); onChange(); })} /></td>
                <td className="shot-id">{x.code}</td>
                <td><b>{x.size}</b> {x.lens && <span className="muted mono">{x.lens}</span>}<div className="muted" style={{ fontSize: 12.5 }}>{x.description}{x.movement ? ` · ${x.movement}` : ''}</div></td>
                <td><span className="cams">{['A', 'B', 'C'].map((c) => <button key={c} type="button" className={`cam${x.cameras.includes(c) ? ' on' : ''}`} disabled={!canEdit} aria-pressed={x.cameras.includes(c)} aria-label={`Camera ${c}`}
                  onClick={() => a.run(async () => { const cams = x.cameras.includes(c) ? x.cameras.filter((y) => y !== c) : [...x.cameras, c]; await patch(`/api/shots/${x.id}`, { cameras: cams.length ? cams : ['A'], groupKind: cams.length > 1 ? 'abc' : x.group_kind === 'abc' ? 'single' : x.group_kind }); onChange(); })}>{c}</button>)}</span></td>
                <td style={{ width: 30 }}>{canEdit && <button type="button" className="ic" aria-label={`Delete ${x.code}`} onClick={() => a.run(async () => { await del(`/api/shots/${x.id}`); onChange(); })}>×</button>}</td>
              </tr>
            ))}</tbody></table></div>
          </div>
        );
      })}
      {canEdit && (
        <form className="panel-b row" style={{ marginTop: 0, borderTop: '1px solid var(--line-soft)' }} onSubmit={(e) => { e.preventDefault(); a.run(async () => { await post(`/api/setups/${setup.id}/shots`, shot); setShot({ ...shot, description: '' }); onChange(); }); }}>
          <select className="inp" value={shot.groupKind} onChange={(e) => setShot({ ...shot, groupKind: e.target.value, cameras: e.target.value === 'abc' ? ['A', 'B'] : ['A'] })} style={{ width: 'auto' }} aria-label="Group">{GROUPS.map(([k]) => <option key={k} value={k}>{k.toUpperCase()}</option>)}</select>
          <select className="inp" value={shot.size} onChange={(e) => setShot({ ...shot, size: e.target.value })} style={{ width: 'auto' }} aria-label="Size">{SIZES.map((x) => <option key={x}>{x}</option>)}</select>
          <input type="text" placeholder="Lens" value={shot.lens} onChange={(e) => setShot({ ...shot, lens: e.target.value })} style={{ width: 80 }} />
          <input type="text" placeholder="What's in the shot" value={shot.description} onChange={(e) => setShot({ ...shot, description: e.target.value })} style={{ flex: 1, minWidth: 160 }} />
          <button className="btn sm" disabled={a.busy}>+ Shot</button>
        </form>
      )}
      <ErrorNote error={a.error} />
    </section>
  );
}
