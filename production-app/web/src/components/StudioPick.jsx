// Pulling people and places from What You Got (module 'studio_list') into a project. The person's card stays the one
// place their details live; a project only takes who they are and what they're doing on it.
import { useState } from 'react';
import './StudioPick.css';
import { get } from '../api.js';
import { Avatar, useLoad } from '../ui.jsx';
import { matches, kitLine, splitRoles, placeLine } from '../lib/studioList.js';

/** The studio's list as a project sees it, or nothing while the module is off. */
export function useStudioList(projectId, modules) {
  const on = modules.find((m) => m.id === 'studio_list')?.on;
  return useLoad(() => (on ? get(`/api/projects/${projectId}/list`) : Promise.resolve(null)), [projectId, on]);
}

/** Pick someone the studio already has. `roles` is the role line in the form; a person with several roles offers each one. */
export function PickPerson({ list, kind, projectId, picked, roles, onPick }) {
  const [q, setQ] = useState('');
  if (picked) {
    const kit = list.gear.filter((g) => g.owner === picked.id);
    const own = picked.roles.filter((r) => r !== 'Actor');
    const chosen = splitRoles(roles);
    const flip = (r) => onPick(picked, chosen.includes(r) ? chosen.filter((x) => x !== r) : [...chosen, r]);
    return (
      <section className="picked" aria-label="From What You Got">
        <div className="who"><Avatar name={picked.name} /><div><b>{picked.name}</b><span>{own.join(', ') || 'No roles yet'}</span></div></div>
        {kind === 'crew' && own.length > 1 && <div><p>What are they doing on this one?</p><div className="chips">{own.map((r) => <button key={r} type="button" className="choice" aria-pressed={chosen.includes(r)} onClick={() => flip(r)}>{r}</button>)}</div></div>}
        {kind === 'crew' && kit.length > 0 && <p><b>Brings</b> {kitLine(kit, 5)}</p>}
        {picked.available && <p><b>Free</b> {picked.available}</p>}
      </section>
    );
  }
  const fits = (p) => (kind === 'actor' ? p.roles.includes('Actor') : p.roles.some((r) => r !== 'Actor'));
  const found = list.people.filter((p) => matches(p, q)).sort((a, b) => fits(b) - fits(a));
  const shown = found.slice(0, 6);
  if (!list.people.length) return null;
  return (
    <section className="pick" aria-label="From What You Got">
      <div className="field"><label htmlFor="pick-q">Someone you already have</label><input id="pick-q" type="text" placeholder="Name, role or gear" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <ul>{shown.map((p) => {
        const here = p.films.find((f) => f.id === projectId);
        const own = p.roles.filter((r) => r !== 'Actor');
        return <li key={p.id}><button type="button" onClick={() => onPick(p, own.slice(0, 1))}><Avatar name={p.name} size="sm" /><span><b>{p.name}</b>{p.roles.join(', ') || 'No roles yet'}</span>{here && <small>On this project</small>}</button></li>;
      })}</ul>
      {!found.length && <p className="muted">No one matches. Add them below.</p>}
      {found.length > shown.length && <p className="muted">{found.length - shown.length} more. Type to narrow it down.</p>}
      <p className="or">or someone new</p>
    </section>
  );
}

/** Fill a call sheet's location and parking from a place the studio has. */
export function PickPlace({ list, onPick }) {
  if (!list?.places.length) return null;
  return (
    <div className="field"><label htmlFor="pick-place">Fill in from What You Got</label>
      <select id="pick-place" className="inp" value="" onChange={(e) => { const p = list.places.find((x) => x.id === e.target.value); if (p) onPick({ location: placeLine(p), ...(p.parking ? { parking: p.parking } : {}) }); }}>
        <option value="">Pick one of your places</option>{list.places.map((p) => <option key={p.id} value={p.id}>{placeLine(p)}</option>)}</select></div>
  );
}
