// What You Got (module 'studio_list'): the studio's people, places and gear, entered once and used on every project, and
// each person's own profile. A teammate's card is their profile, so nobody types it twice.
import { useState } from 'react';
import './Story.css';
import './WhatYouGot.css';
import { get, post, patch, del, put } from '../api.js';
import { Avatar, ErrorNote, Loading, useAction, useLoad, useToast } from '../ui.jsx';
import { Drawer } from './Cast.jsx';
import PageBar from '../components/PageBar.jsx';
import { studioPages } from '../lib/pages.js';
import { ROLES, GEAR_TYPES, SOURCES, KINDS, mergeRoles, matches, byOwner, kitLine } from '../lib/studioList.js';

const map = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const out = { target: '_blank', rel: 'noreferrer' };
const ADD = { person: 'Add a person', place: 'Add a place', gear: 'Add gear' };
/** "Rented from Lens House". Nothing when it's their own, because that's the usual case and it costs nothing. */
const sourceLine = (x) => (x.source === 'own' ? '' : `${SOURCES[x.source]}${x.from ? ` from ${x.from}` : ''}`);

export default function WhatYouGot({ studioId }) {
  const r = useLoad(() => get(`/api/studios/${studioId}/list`), [studioId]);
  const [folder, setFolder] = useState('person');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);   // { kind, id } for a card, { kind } for a new one
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <main className="wrap"><Loading /></main>;
  if (r.error) return <main className="wrap"><nav className="crumbs"><a href={`#/studio/${studioId}`}>Studio</a><span>/</span><span>What You Got</span></nav><ErrorNote error={r.error} /></main>;
  const { studio, me, canEdit, canDelete, people, places, gear, away, canBring, pagesOn, storyOn } = r.data;
  const all = { person: people, place: places, gear, away };
  const folders = [['person', KINDS.person], ['place', KINDS.place], ['gear', KINDS.gear], ...(away.length ? [['away', 'Put away']] : [])];
  const shown = folder === 'away' && !away.length ? 'person' : folder;
  const found = all[shown].filter((x) => matches(x, q));
  const kitOf = (id) => gear.filter((g) => g.owner === id);
  const card = open?.id && [...people, ...places, ...gear].find((x) => x.id === open.id);
  const bring = () => a.run(async () => { const n = (await post(`/api/studios/${studioId}/list/bring`)).added; toast(`${n} ${n === 1 ? 'person' : 'people'} added from your projects`); await r.reload(); });
  const back = (x) => a.run(async () => { await patch(`/api/list/${x.id}`, { away: false }); toast('Brought back'); await r.reload(); });
  const gone = (x) => { if (window.confirm(`Delete ${x.name} for good? This can't be undone.`)) a.run(async () => { await del(`/api/list/${x.id}`); toast('Deleted'); await r.reload(); }); };
  return (
    <>
      <main className="wrap">
        <nav className="crumbs"><a href={`#/studio/${studioId}`}>{studio.name}</a><span>/</span><span>What You Got</span></nav>
        <div className="phead"><h1>What You Got</h1><nav aria-label="You"><a href="#/profile">Your profile</a></nav></div>
        <ErrorNote error={a.error || r.error} />
        <div className="sd">
          <nav className="sd-folders" aria-label="Folders">{folders.map(([k, l]) => <button key={k} type="button" aria-current={k === shown} onClick={() => { setFolder(k); setQ(''); }}>{l}<i>{all[k].length}</i></button>)}</nav>
          <section>
            <div className="gfind">
              {all[shown].length > 4 && <input type="text" className="inp" aria-label={`Find in ${folders.find(([k]) => k === shown)[1]}`} placeholder={shown === 'person' ? 'Find a name, role or email' : 'Find a name'} value={q} onChange={(e) => setQ(e.target.value)} />}
              {canEdit && shown !== 'away' && <button type="button" className="btn gold" onClick={() => setOpen({ kind: shown })}>{ADD[shown]}</button>}
            </div>
            <div aria-live="polite">
              {shown === 'person' && <People people={found} me={me} kitOf={kitOf} onOpen={(id) => setOpen({ kind: 'person', id })} />}
              {shown === 'person' && canEdit && canBring > 0 && !q && <p className="gbring"><span>{canBring} more {canBring === 1 ? 'person is' : 'people are'} on your projects but not here yet.</span><button type="button" className="btn" disabled={a.busy} onClick={bring}>Add them</button></p>}
              {shown === 'place' && (found.length ? <ul className="gplaces">{found.map((p) => (
                <li key={p.id}><button type="button" onClick={() => setOpen({ kind: 'place', id: p.id })}><b>{p.name}</b><span>{p.address || 'No address yet'}</span>{sourceLine(p) && <small className={p.source}>{sourceLine(p)}</small>}</button>
                  {p.address && <a href={map(p.address)} {...out} aria-label={`Map to ${p.name}`}>Map</a>}</li>))}</ul>
                : !q && <Empty title="No places yet" text="Your apartment, a friend's diner, the park with the easy permit. Call sheets can fill in the address and parking from here." />)}
              {shown === 'gear' && (found.length ? <div className="kits">{byOwner(found, studio.name).map((g) => (
                <section key={g.owner}><h2 className="tape">{g.name}</h2>
                  <ul>{g.items.map((x) => <li key={x.id}><button type="button" onClick={() => setOpen({ kind: 'gear', id: x.id })}><b>{x.name}{x.count > 1 && <i> × {x.count}</i>}</b><span>{x.type}</span>{sourceLine(x) && <small className={x.source}>{sourceLine(x)}</small>}</button></li>)}</ul></section>))}</div>
                : !q && <Empty title="No gear yet" text="Cameras, lights, props, a van. Put each thing under the person who owns it, and it comes along when you add them to a project." />)}
              {shown === 'away' && <div className="sw-list">{found.map((x) => <div className="sw" key={x.id}><div className="t"><b>{x.name}</b><span>{KINDS[x.kind]}</span></div>
                <div className="row" style={{ margin: 0 }}>{canEdit && <button type="button" className="btn" disabled={a.busy} onClick={() => back(x)}>Bring back</button>}{canDelete && <button type="button" className="btn ghost" disabled={a.busy} onClick={() => gone(x)}>Delete</button>}</div></div>)}</div>}
              {q && !found.length && <p className="muted">Nothing here matches "{q}".</p>}
            </div>
            {shown === 'person' && <p className="note">Only {studio.name}'s team sees this list. Each project still asks for a role and an agreement.</p>}
          </section>
        </div>
      </main>
      {pagesOn && <PageBar current="prep" href={studioPages(studioId, { story: storyOn, list: true })} />}
      {open && (!open.id || card) && (
        <Drawer title={card ? card.name : ADD[open.kind]} onClose={() => setOpen(null)}>
          <Card key={open.id || 'new'} kind={open.kind} card={card} data={r.data} studioId={studioId} reload={r.reload} onClose={() => setOpen(null)} />
        </Drawer>
      )}
    </>
  );
}

const Empty = ({ title, text }) => <div className="gempty"><h2>{title}</h2><p>{text}</p></div>;

function People({ people, me, kitOf, onOpen }) {
  return (
    <ul className="gpeople">{people.map((p) => {
      const kit = kitOf(p.id);
      return (
        <li key={p.id}>
          <button type="button" onClick={() => onOpen(p.id)}><Avatar name={p.name} />
            <span className="gwho"><b>{p.name}{p.userId === me ? ' (you)' : ''}</b><span>{p.roles.join(', ') || p.title || 'No roles yet'}</span></span>
            {kit.length > 0 && <span className="gkit">{kitLine(kit, 2)}</span>}</button>
          <span className="greach">{p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${p.name}`}>Call</a>}{p.email && <a href={`mailto:${p.email}`} aria-label={`Email ${p.name}`}>Email</a>}</span>
        </li>
      );
    })}</ul>
  );
}

// --- One card ----------------------------------------------------------------------------------------------

const F = ({ id, label, children }) => <div className="field"><label htmlFor={id}>{label}</label>{children}</div>;

/** Several roles, each a tap. Anything not in the list can be typed. */
export function RolePick({ value, onChange }) {
  const [other, setOther] = useState('');
  const add = () => { if (other.trim()) onChange(mergeRoles(value, [other])); setOther(''); };
  return (
    <fieldset className="groles"><legend>Roles</legend>
      <p>Pick every one that fits.</p>
      <div className="chips">{mergeRoles(ROLES, value).map((x) => <button key={x} type="button" className="choice" aria-pressed={value.includes(x)} onClick={() => onChange(value.includes(x) ? value.filter((y) => y !== x) : [...value, x])}>{x}</button>)}</div>
      <div className="gother"><input type="text" className="inp" aria-label="Another role" placeholder="Another role" maxLength={40} value={other} onChange={(e) => setOther(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><button type="button" className="btn" onClick={add}>Add</button></div>
    </fieldset>
  );
}

function Card({ kind, card, data, studioId, reload, onClose }) {
  const { me, canEdit } = data;
  if (card?.kind === 'person') return <PersonCard card={card} data={data} studioId={studioId} reload={reload} onClose={onClose} />;
  if (kind === 'person') return <ItemForm kind="person" data={data} studioId={studioId} reload={reload} onClose={onClose} />;
  // Gear on someone's own profile is theirs to change.
  if (card && (!canEdit || (card.theirs && card.owner !== `user:${me}`))) return <Details card={card} />;
  return <ItemForm kind={kind} card={card} data={data} studioId={studioId} reload={reload} onClose={onClose} />;
}

function Details({ card }) {
  const rows = [['Type', card.type], ['How many', card.count > 1 && card.count], ['Belongs to', card.ownerName], ['Where it comes from', card.source && (sourceLine(card) || SOURCES.own)], ['Address', card.address], ['Parking', card.parking], ['Contact', [card.contact, card.phone].filter(Boolean).join(', ')], ['Notes', card.notes]].filter(([, v]) => v);
  return <><h2>{card.name}</h2><dl className="gdl">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{card.theirs && <p className="note">{card.ownerName} keeps this on their own profile.</p>}</>;
}

function PersonCard({ card: p, data, studioId, reload, onClose }) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const kit = data.gear.filter((g) => g.owner === p.id);
  const mine = p.userId === data.me;
  if (editing) return <ItemForm kind="person" card={p} data={data} studioId={studioId} reload={reload} onClose={() => setEditing(false)} onAway={onClose} />;
  return (
    <>
      <div className="who" style={{ marginTop: 6 }}><Avatar name={p.name} size="lg" /><div><h2>{p.name}</h2><span>{p.roles.join(', ') || p.title || 'No roles yet'}</span></div></div>
      <div className="row">{p.phone && <a className="btn" href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}>Call</a>}{p.email && <a className="btn" href={`mailto:${p.email}`}>Email</a>}{p.imdb && <a className="btn" href={p.imdb} {...out}>IMDb</a>}</div>
      <dl className="gdl">{[['Phone', p.phone], ['Email', p.email], ['When they\'re free', p.available], ['Notes', p.notes]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="dsec"><h3>Gear they bring</h3>
        {kit.length ? <ul className="gline">{kit.map((g) => <li key={g.id}><b>{g.name}{g.count > 1 && ` × ${g.count}`}</b><span>{[g.type, sourceLine(g)].filter(Boolean).join(', ')}</span></li>)}</ul> : <p className="muted">Nothing yet.</p>}
        {!p.team && data.canEdit && (adding ? <QuickGear onAdd={async (g) => { await post(`/api/studios/${studioId}/list`, { ...g, kind: 'gear', owner: p.id }); await reload(); }} onDone={() => setAdding(false)} /> : <div className="row"><button type="button" className="btn" onClick={() => setAdding(true)}>Add gear</button></div>)}
      </div>
      {p.films.length > 0 && <div className="dsec"><h3>Projects with you</h3><ul className="gline">{p.films.map((f, i) => <li key={i}><b><a href={`#/project/${f.id}/cast`}>{f.title}</a></b><span>{f.role}</span></li>)}</ul></div>}
      {mine ? <div className="row"><a className="btn gold" href="#/profile">Edit your profile</a></div>
        : p.team ? <p className="note">{p.hasProfile ? `${p.name} keeps this card. It's their own profile.` : `${p.name} is on the team and hasn't filled in their profile yet.`}</p>
          : data.canEdit && <div className="row"><button type="button" className="btn gold" onClick={() => setEditing(true)}>Edit</button></div>}
    </>
  );
}

/** One line of gear at a time: what it is and its type. The rest can wait. */
function QuickGear({ onAdd, onDone }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('Camera');
  const a = useAction();
  return (
    <form className="gquick" onSubmit={(e) => { e.preventDefault(); a.run(async () => { await onAdd({ name, type }); setName(''); }); }}>
      <input type="text" className="inp" required minLength={2} maxLength={120} aria-label="What is it?" placeholder="What is it?" value={name} onChange={(e) => setName(e.target.value)} />
      <select className="inp" aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>{GEAR_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
      <button className="btn gold" disabled={a.busy}>Add</button>{onDone && <button type="button" className="btn ghost" onClick={onDone}>Done</button>}
      <ErrorNote error={a.error} />
    </form>
  );
}

const BLANK = { person: { name: '', email: '', phone: '', roles: [], imdb: '', available: '', notes: '' }, place: { name: '', address: '', source: 'own', from: '', parking: '', contact: '', phone: '', notes: '' }, gear: { name: '', type: 'Camera', count: 1, owner: '', source: 'own', from: '', notes: '' } };
const pickFields = (kind, card) => Object.fromEntries(Object.keys(BLANK[kind]).map((k) => [k, (card.typed && k in card.typed ? card.typed[k] : card[k]) ?? BLANK[kind][k]]));

function ItemForm({ kind, card, data, studioId, reload, onClose, onAway }) {
  const [f, setF] = useState(() => (card ? pickFields(kind, card) : BLANK[kind]));
  const [version, setVersion] = useState(card?.version);
  const a = useAction();
  const toast = useToast();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const text = (k, label, props = {}) => <F id={`g-${k}`} label={label}><input id={`g-${k}`} type="text" className="inp" value={f[k]} onChange={set(k)} {...props} /></F>;
  // What they gave somewhere else shows as a hint, so it isn't mistaken for something typed here.
  const hint = (k) => (card?.typed && !card.typed[k] && card[k] ? { placeholder: `${card[k]} (from them)` } : {});
  const save = (e) => { e.preventDefault(); a.run(async () => {
    const body = { ...f };
    if (card?.kind === 'gear' && f.owner === card.owner) delete body.owner;
    try { if (card) await patch(`/api/list/${card.id}`, { ...body, baseVersion: version }); else await post(`/api/studios/${studioId}/list`, { ...body, kind }); }
    catch (err) { if (err.data?.code === 'conflict') { setF(pickFields(kind, err.data.item)); setVersion(err.data.item.version); } throw err; }
    toast(card ? 'Saved' : 'Added'); await reload(); onClose();
  }); };
  const putAway = () => a.run(async () => { await patch(`/api/list/${card.id}`, { away: true }); toast('Put away. You can bring it back.'); (onAway || onClose)(); await reload(); });
  const owners = data.people.filter((p) => !p.team || p.userId === data.me);
  return (
    <form onSubmit={save} className="gform">
      <h2>{card ? card.name : ADD[kind]}</h2>
      {kind === 'person' && <>
        {text('name', 'Name', { required: true, maxLength: 120, autoComplete: 'off' })}
        {text('email', 'Email', { type: 'email', autoComplete: 'off' })}
        {text('phone', 'Phone', { inputMode: 'tel', autoComplete: 'off', ...hint('phone') })}
        <RolePick value={f.roles} onChange={(roles) => setF({ ...f, roles })} />
        {text('available', 'When they\'re free', { placeholder: 'Weekends, not in March', ...hint('available') })}
        {text('imdb', 'IMDb link', { inputMode: 'url', placeholder: 'https://www.imdb.com/name/', ...hint('imdb') })}
      </>}
      {kind === 'place' && <>
        {text('name', 'What do you call it?', { required: true, maxLength: 120, placeholder: 'Moonlight Diner' })}
        {text('address', 'Address')}
        <Source f={f} setF={setF} />
        {text('parking', 'Parking', { placeholder: 'Where the crew and the truck go' })}
        {text('contact', 'Who to ask for')}{text('phone', 'Their phone', { inputMode: 'tel' })}
      </>}
      {kind === 'gear' && <>
        {text('name', 'What is it?', { required: true, maxLength: 120, placeholder: 'Blackmagic Pocket 6K' })}
        <div className="gtwo"><F id="g-type" label="Type"><select id="g-type" className="inp" value={f.type} onChange={set('type')}>{GEAR_TYPES.map((t) => <option key={t}>{t}</option>)}</select></F>{text('count', 'How many', { inputMode: 'numeric' })}</div>
        {!card?.theirs && <F id="g-owner" label="Whose is it?"><select id="g-owner" className="inp" value={f.owner} onChange={set('owner')}><option value="">{data.studio.name}</option>{owners.map((p) => (!card || !p.team ? <option key={p.id} value={p.id}>{p.team ? `${p.name} (you, on your profile)` : p.name}</option> : null))}{card?.owner && !owners.some((p) => p.id === card.owner && !p.team) && <option value={card.owner}>{card.ownerName}</option>}</select></F>}
        <Source f={f} setF={setF} />
      </>}
      <F id="g-notes" label="Notes"><textarea id="g-notes" className="inp" rows={3} maxLength={1000} placeholder={kind === 'place' ? 'Power, noise, hours, stairs' : ''} value={f.notes} onChange={set('notes')} /></F>
      <ErrorNote error={a.error} />
      <div className="row"><button className="btn gold" disabled={a.busy}>{card ? 'Save' : ADD[kind]}</button>{card && <button type="button" className="btn ghost" disabled={a.busy} onClick={putAway}>Put away</button>}</div>
    </form>
  );
}

function Source({ f, setF }) {
  return (
    <fieldset className="gsource"><legend>Where does it come from?</legend>
      <div className="seg">{Object.entries(SOURCES).map(([k, l]) => <button key={k} type="button" aria-pressed={f.source === k} aria-selected={f.source === k} onClick={() => setF({ ...f, source: k, ...(k === 'own' ? { from: '' } : {}) })}>{l}</button>)}</div>
      {f.source !== 'own' && <input type="text" className="inp" aria-label={f.source === 'rent' ? 'Rented from' : 'Borrowed from'} placeholder={f.source === 'rent' ? 'Rented from' : 'Borrowed from'} maxLength={120} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />}
    </fieldset>
  );
}

// --- Your own profile --------------------------------------------------------------------------------------

export function ProfileForm({ save = 'Save', onSaved, onSkip }) {
  const r = useLoad(() => get('/api/me/profile'), []);
  const [draft, setDraft] = useState(null);
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const f = draft || r.data.profile;
  const set = (k) => (e) => setDraft({ ...f, [k]: e.target.value });
  const submit = (e) => { e.preventDefault(); a.run(async () => {
    try { const d = await put('/api/me/profile', { name: f.name, roles: f.roles, phone: f.phone, imdb: f.imdb, available: f.available, baseVersion: f.version }); setDraft(d.profile); toast('Profile saved'); await onSaved?.(); }
    catch (err) { if (err.data?.code === 'conflict') setDraft(err.data.profile); throw err; }
  }); };
  return (
    <form onSubmit={submit} className="gform gme">
      <F id="p-name" label="Name, as you want it credited"><input id="p-name" type="text" className="inp" required maxLength={100} autoComplete="name" value={f.name} onChange={set('name')} /></F>
      <RolePick value={f.roles} onChange={(roles) => setDraft({ ...f, roles })} />
      <div className="gtwo">
        <F id="p-phone" label="Phone"><input id="p-phone" type="text" className="inp" inputMode="tel" autoComplete="tel" maxLength={40} value={f.phone} onChange={set('phone')} /></F>
        <F id="p-imdb" label="IMDb link"><input id="p-imdb" type="text" className="inp" inputMode="url" placeholder="https://www.imdb.com/name/" value={f.imdb} onChange={set('imdb')} /></F>
      </div>
      <F id="p-free" label="When you're free"><input id="p-free" type="text" className="inp" maxLength={200} placeholder="Weekends, not in March" value={f.available} onChange={set('available')} /></F>
      <p className="note">Teams of studios you're in, and productions whose invite you accept, can see this and your gear. They use {f.email} to reach you.</p>
      <ErrorNote error={a.error} />
      <div className="row"><button className="btn gold" disabled={a.busy}>{save}</button>{onSkip && <button type="button" className="btn ghost" onClick={onSkip}>Skip for now</button>}</div>
    </form>
  );
}

export function ProfilePage({ onSaved }) {
  const r = useLoad(() => get('/api/me/profile'), []);
  if (r.loading) return <main className="wrap"><Loading /></main>;
  if (r.error) return <main className="wrap"><ErrorNote error={r.error} /></main>;
  const { gear, studios } = r.data;
  const home = studios[0];
  return (
    <main className="wrap">
      <nav className="crumbs">{home ? <a href={`#/studio/${home.id}/list`}>What You Got</a> : <a href="#/">Studios</a>}<span>/</span><span>Your profile</span></nav>
      <div className="phead"><h1>Your profile</h1></div>
      <div className="gprofile">
        <ProfileForm save="Save profile" onSaved={onSaved} />
        <section className="kits" aria-label="Your gear"><section><h2 className="tape">Your gear</h2>
          {gear.length > 0 && <ul>{gear.map((x) => <MyGear key={x.id} x={x} reload={r.reload} />)}</ul>}
          {!gear.length && <p className="muted">Add what you'd bring to a shoot. When a project adds you, your gear comes with you.</p>}
          <QuickGear onAdd={async (g) => { await post('/api/me/gear', g); await r.reload(); }} /></section></section>
      </div>
    </main>
  );
}

function MyGear({ x, reload }) {
  const a = useAction();
  const toast = useToast();
  const drop = () => a.run(async () => { await patch(`/api/list/${x.id}`, { away: true }); toast(`${x.name} taken off your profile`); await reload(); });
  return <li className="gmine"><span><b>{x.name}{x.count > 1 && <i> × {x.count}</i>}</b><span>{x.type}</span>{sourceLine(x) && <small className={x.source}>{sourceLine(x)}</small>}</span><button type="button" className="ic" aria-label={`Take ${x.name} off`} disabled={a.busy} onClick={drop}>×</button></li>;
}
