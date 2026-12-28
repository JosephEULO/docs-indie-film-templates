// One card from What You Got, in the panel beside the list: a person with the gear they bring, a place, or a thing.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GEAR_TYPES, mergeRoles, ROLES, SOURCES } from '../../../web/src/lib/studioList.js';
import { patch, post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { ADD, callTo, draftOf, fromThem, mapOf, sourceLine } from '../lib/youGot';
import { c } from '../theme';
import { Pick } from './forms';
import { Avatar, Btn, Choice, ErrorNote, Fact, Field, T } from './ui';

const TYPES = GEAR_TYPES.map((t) => [t, t]);
const Lines = ({ of }) => <View>{of.map(([k, v]) => <Fact key={k} k={k} v={v} />)}</View>;
const Go = ({ to, children, name }) => <Btn small accessibilityRole="link" accessibilityLabel={name} onPress={() => Linking.openURL(to)}>{children}</Btn>;
export const count = (g) => `${g.name}${g.count > 1 ? ` × ${g.count}` : ''}`;

/** Several roles, each a tap. Anything not in the list can be typed. */
export function RolePick({ value, onChange }) {
  const [other, setOther] = useState(''); const add = () => { if (other.trim()) onChange(mergeRoles(value, [other])); setOther(''); };
  return (
    <View style={{ marginTop: 14, gap: 8 }}>
      <View><T kind="strong">Roles</T><T kind="small">Pick every one that fits.</T></View>
      <View role="group" aria-label="Roles" style={s.chips}>
        {mergeRoles(ROLES, value).map((x) => { const on = value.includes(x); return (
          <Pressable key={x} accessibilityRole="checkbox" accessibilityLabel={x} aria-checked={on} accessibilityState={{ checked: on }} onPress={() => onChange(on ? value.filter((y) => y !== x) : [...value, x])} style={({ hovered }) => [s.chip, hovered && { borderColor: c.faint }, on && { backgroundColor: c.goldWash, borderColor: c.gold }]}><T kind={on ? 'strong' : 'body'} color={on ? c.gold : c.fg}>{x}</T></Pressable>); })}
      </View>
      <View style={s.beside}><Field label="Another role" maxLength={40} value={other} onChangeText={setOther} onSubmitEditing={add} submitBehavior="submit" style={{ flex: 1, marginTop: 0 }} /><Btn disabled={!other.trim()} onPress={add} style={{ alignSelf: 'flex-end' }}>Add</Btn></View>
    </View>
  );
}

/** One line of gear at a time: what it is and its type. The rest can wait. */
export function QuickGear({ onAdd, onDone }) {
  const [name, setName] = useState(''); const [type, setType] = useState('Camera'); const a = useAction();
  const add = () => name.trim() && a.run(async () => { await onAdd({ name, type }); setName(''); });
  return (
    <View style={{ gap: 10 }}>
      <View style={s.two}><Field label="What is it?" maxLength={120} value={name} onChangeText={setName} onSubmitEditing={add} submitBehavior="submit" style={s.wide} /><Pick label="Type" value={type} options={TYPES} onChange={setType} style={s.half} /></View>
      <View style={s.row}><Btn disabled={a.busy || !name.trim()} onPress={add}>Add gear</Btn>{onDone && <Btn quiet onPress={onDone}>Done</Btn>}</View>
      <ErrorNote error={a.error} />
    </View>
  );
}

function Source({ d, change }) {
  const who = d.source === 'rent' ? 'Rented from' : 'Borrowed from';
  return (
    <View style={{ marginTop: 14, gap: 6 }}>
      <T kind="small">Where does it come from?</T><Choice label="Where does it come from?" value={d.source} options={Object.entries(SOURCES)} onChange={(source) => change({ source, ...(source === 'own' ? { from: '' } : {}) })} />
      {d.source !== 'own' && <Field label={who} maxLength={120} value={d.from} onChangeText={(from) => change({ from })} />}
    </View>
  );
}

/** Words typed here are kept by the list (`x.kept`) until they're saved, so another tap, or unfolding the phone, never drops them. */
function ItemForm({ kind, card, x, onCancel }) {
  const { data, studioId, kept, done } = x; const key = card?.id ?? `new-${kind}`; const [was] = useState(kept[key]); const a = useAction();
  const [d, setD] = useState(was?.d ?? (() => draftOf(kind, card))); const [version, setVersion] = useState(was?.version ?? card?.version); const [late, setLate] = useState(Boolean(was));
  const change = (p) => { const n = { ...d, ...p }; kept[key] = { d: n, version }; setD(n); x.hush(); };
  const forget = () => { delete kept[key]; setLate(false); };
  const box = (k, label, p) => <Field label={label} value={d[k]} onChangeText={(v) => change({ [k]: v })} autoCorrect={false} {...p} placeholder={fromThem(card, k) ?? p?.placeholder} />;
  const save = () => a.run(async () => {
    const body = { ...d }; if (card?.kind === 'gear' && d.owner === card.owner) delete body.owner;
    let id = card?.id;
    try { if (card) await patch(`/api/list/${card.id}`, { ...body, baseVersion: version }); else id = (await post(`/api/studios/${studioId}/list`, { ...body, kind })).id; }
    catch (e) { if (e.data?.code === 'conflict') { forget(); setD(draftOf(kind, e.data.item)); setVersion(e.data.item.version); } throw e; }
    forget(); await done(card ? 'Saved' : 'Added', { kind, id });
  });
  const putAway = () => a.run(async () => { await patch(`/api/list/${card.id}`, { away: true }); forget(); await done('', null); });
  const mates = data.people.filter((p) => !p.team || (p.userId === data.me && !card));   // your own gear moves on and off your profile there, not here
  const owners = [['', data.studio.name], ...mates.map((p) => [p.id, p.team ? `${p.name} (you, on your profile)` : p.name])];
  if (card?.owner && !owners.some(([id]) => id === card.owner)) owners.push([card.owner, card.ownerName]);
  return (
    <View>
      <T kind="h2">{card ? card.name : ADD[kind]}</T>
      {late && <View style={[s.row, { marginTop: 6 }]}><T kind="small">You haven't saved this yet.</T><Btn small quiet onPress={() => { forget(); setD(draftOf(kind, card)); setVersion(card?.version); }}>Start over</Btn></View>}
      {kind === 'person' && <>
        {box('name', 'Name', { maxLength: 120, autoCapitalize: 'words' })}{box('email', 'Email', { keyboardType: 'email-address', autoCapitalize: 'none' })}{box('phone', 'Phone', { keyboardType: 'phone-pad' })}
        <RolePick value={d.roles} onChange={(roles) => change({ roles })} />
        {box('available', 'When they\'re free', { placeholder: 'Weekends, not in March' })}{box('imdb', 'IMDb link', { keyboardType: 'url', autoCapitalize: 'none', placeholder: 'https://www.imdb.com/name/' })}</>}
      {kind === 'place' && <>
        {box('name', 'What do you call it?', { maxLength: 120, placeholder: 'Moonlight Diner', autoCapitalize: 'words' })}{box('address', 'Address', { autoCapitalize: 'words' })}<Source d={d} change={change} />
        {box('parking', 'Parking', { placeholder: 'Where the crew and the truck go' })}{box('contact', 'Who to ask for', { autoCapitalize: 'words' })}{box('phone', 'Their phone', { keyboardType: 'phone-pad' })}</>}
      {kind === 'gear' && <>
        {box('name', 'What is it?', { maxLength: 120, placeholder: 'Blackmagic Pocket 6K' })}
        <View style={s.two}><Pick label="Type" value={d.type} options={TYPES} onChange={(type) => change({ type })} style={s.half} />{box('count', 'How many', { keyboardType: 'number-pad', maxLength: 4, style: { width: 96 } })}</View>
        {!card?.theirs && <Pick label="Whose is it?" value={d.owner} options={owners} onChange={(owner) => change({ owner })} />}<Source d={d} change={change} /></>}
      {box('notes', 'Notes', { multiline: true, maxLength: 1000, autoCorrect: true, placeholder: kind === 'place' ? 'Power, noise, hours, stairs' : undefined })}
      <ErrorNote error={a.error} />
      <View style={[s.row, { marginTop: 16 }]}><Btn main disabled={a.busy || !d.name.trim()} onPress={save}>{card ? 'Save' : ADD[kind]}</Btn>{onCancel && <Btn quiet onPress={() => { forget(); onCancel(); }}>Cancel</Btn>}{card && <Btn quiet disabled={a.busy} onPress={putAway}>Put away</Btn>}</View>
      {kind === 'place' && card?.address ? <View style={{ marginTop: 12 }}><Go to={mapOf(card.address)}>Open the map</Go></View> : null}
    </View>
  );
}

const Heading = ({ children }) => <T kind="strong" accessibilityRole="header" style={{ marginBottom: 4 }}>{children}</T>;
function PersonCard({ p, x }) {
  const { data, studioId, done } = x; const router = useRouter(); const [editing, setEditing] = useState(Boolean(x.kept[p.id])); const [adding, setAdding] = useState(false);
  const kit = data.gear.filter((g) => g.owner === p.id); const mine = p.userId === data.me;
  if (editing) return <ItemForm kind="person" card={p} x={x} onCancel={() => setEditing(false)} />;
  return (
    <View style={{ gap: 16 }}>
      <View style={s.beside}><Avatar name={p.name} size={52} /><View style={{ flex: 1 }}><T kind="h2">{p.name}</T><T kind="small">{p.roles.join(', ') || p.title || 'No roles yet'}</T></View></View>
      {p.phone || p.email || p.imdb ? <View style={s.row}>{p.phone ? <Go to={callTo(p.phone)}>Call</Go> : null}{p.email ? <Go to={`mailto:${p.email}`}>Email</Go> : null}{p.imdb ? <Go to={p.imdb}>IMDb</Go> : null}</View> : null}
      <Lines of={[['Phone', p.phone], ['Email', p.email], ['Free', p.available], ['Notes', p.notes]]} />
      <View>
        <Heading>Gear they bring</Heading>
        {kit.map((g) => <View key={g.id} style={s.line}><T>{count(g)}</T><T kind="small">{[g.type, sourceLine(g)].filter(Boolean).join(', ')}</T></View>)}{!kit.length && <T kind="small">Nothing yet.</T>}
        {!p.team && data.canEdit && <View style={{ marginTop: 10 }}>{adding ? <QuickGear onAdd={async (g) => { await post(`/api/studios/${studioId}/list`, { ...g, kind: 'gear', owner: p.id }); await done('', undefined); }} onDone={() => setAdding(false)} /> : <Btn small onPress={() => setAdding(true)}>Add gear</Btn>}</View>}
      </View>
      {p.films.length > 0 && <View><Heading>Projects with you</Heading>{p.films.map((m, i) => <Pressable key={i} accessibilityRole="link" onPress={() => router.push(`/project/${m.id}/cast`)} style={s.line}><T color={c.gold}>{m.title}</T><T kind="small">{m.role}</T></Pressable>)}</View>}
      {mine ? <Btn main onPress={() => router.push('/profile')}>Edit your profile</Btn> : p.team ? <T kind="small">{p.hasProfile ? `${p.name} keeps this card. It's their own profile.` : `${p.name} is on the team and hasn't filled in their profile yet.`}</T> : data.canEdit && <Btn main onPress={() => setEditing(true)}>Edit</Btn>}
    </View>
  );
}

function Details({ card }) {
  return (
    <View style={{ gap: 12 }}>
      <T kind="h2">{card.name}</T>
      <Lines of={[['Type', card.type], ['How many', card.count > 1 ? String(card.count) : ''], ['Belongs to', card.ownerName], ['Comes from', card.source && (sourceLine(card) || SOURCES.own)], ['Address', card.address], ['Parking', card.parking], ['Contact', [card.contact, card.phone].filter(Boolean).join(', ')], ['Notes', card.notes]]} />
      {card.address ? <Go to={mapOf(card.address)}>Open the map</Go> : null}{card.theirs && <T kind="small">{card.ownerName} keeps this on their own profile.</T>}
    </View>
  );
}

export default function Card({ kind, card, x }) {
  if (card?.kind === 'person') return <PersonCard p={card} x={x} />;
  // Gear on someone's own profile is theirs to change.
  const mine = card && x.data.people.some((p) => p.id === card.owner && p.userId === x.data.me);
  if (card && (!x.data.canEdit || (card.theirs && !mine))) return <Details card={card} />;
  return <ItemForm kind={kind} card={card} x={x} />;
}
const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: c.line, borderRadius: 5, backgroundColor: c.head },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }, beside: { flexDirection: 'row', gap: 12, alignItems: 'flex-end' },
  two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 130 }, wide: { flexGrow: 2, flexBasis: 170 },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.soft },
});
