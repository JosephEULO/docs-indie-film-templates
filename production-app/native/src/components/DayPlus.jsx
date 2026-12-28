// The fuller parts of a shoot day (module 'cs_plus'), one group for each step beside the call sheet: more banners, everyone's own times,
// background, visitors, safety, files, a hospital somebody checked, and places from the information page. Each one is optional.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as C from '../../../web/src/lib/callPlus.js';
import { kindName, lineFor, readPin } from '../../../web/src/lib/infoPage.js';
import { post } from '../lib/api';
import { castCall, clock, crewCall, dayIs, many, mapFor, ownTimes, when } from '../lib/calls';
import { useAction } from '../lib/hooks';
import { c, f } from '../theme';
import { Fold } from './CastParts';
import { useAddon } from './DayExtras';
import { Check, Pick, TimeField } from './forms';
import { Icon } from './icons';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, ErrorNote, Field, T, Toggle } from './ui';

export const TONE = { amber: '#f2b66a', red: c.bad, green: c.ok, blue: '#7fb4e6' };
const H = ({ children }) => <T kind="h2" accessibilityRole="header" style={s.part}>{children}</T>;
export const infoOn = (x) => x.has('info');
const usePlaces = (x) => useAddon(infoOn(x) ? `/api/projects/${x.project.id}/info` : null, [x.project.id, infoOn(x)]).data?.info.places ?? [];
/** `more` as it stands, and how to change part of it. */
const of = ({ data, set }) => ({ more: { ...C.MORE, ...data.more }, put: (p) => set({ more: { ...C.MORE, ...data.more, ...p } }) });
const X = ({ label, onPress }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ hovered }) => [s.x, hovered && { backgroundColor: c.raised }]}><Icon name="close" size={16} color={c.muted} /></Pressable>;
const Box = ({ label, style, ...q }) => <Field label={label} {...q} style={[{ marginTop: 0 }, style]} />;
/** A list of small forms: add one, change one, take one off. */
function Rows({ q, k, add, off, children }) {
  const { more, put } = of(q); const list = more[k]; const type = (id, p) => put({ [k]: list.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  return (
    <>
      {list.map((r, i) => <View key={r.id} style={s.block}><View style={{ flex: 1, gap: 10, minWidth: 0 }}>{children(r, (p) => type(r.id, p))}</View><X label={`${off} ${i + 1}`} onPress={() => put({ [k]: list.filter((y) => y.id !== r.id) })} /></View>)}
      {list.length < C.LIMITS[k] && <Btn small style={{ marginTop: 10 }} onPress={() => put({ [k]: [...list, C.blankRow(k)] })}>{add}</Btn>}
    </>
  );
}

/** Step 1: which unit, the words at the top, and moving the whole day at once. */
export function DetailsPlus(q) {
  const { data, set } = q; const { more, put } = of(q); const move = (by) => set(C.shiftDay(data, by));
  return (
    <>
      <View style={s.shift}><T style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150 }}>Move the whole day</T>{[[-60, '1 h earlier'], [-15, '15 min earlier'], [15, '15 min later'], [60, '1 h later']].map(([by, say]) => <Pressable key={by} accessibilityRole="button" accessibilityLabel={`Everything ${say}`} onPress={() => move(by)} style={({ hovered }) => [s.by, hovered && { backgroundColor: c.raised }]}><Text style={s.byText}>{by > 0 ? '+' : '−'}{Math.abs(by) === 60 ? '1 h' : '15 m'}</Text></Pressable>)}</View>
      <H>More banners</H>
      <Rows q={q} k="banners" add="Add a banner" off="Take off banner">{(b, type) => <><Box label="What it says" value={b.text} maxLength={C.LIMITS.text} multiline onChangeText={(text) => type({ text })} /><Chips>{C.TONES.map(([k, l]) => <Chip key={k} on={b.tone === k} onPress={() => type({ tone: k })}>{l}</Chip>)}</Chips></>}</Rows>
      <Fold title="Unit and a line to start the day" lead={[more.unit, more.quote.text].filter(Boolean).join('. ') || 'For a second unit, or a few words from you'}>
        <View style={{ gap: 12 }}><Box label="Unit, if there's more than one" value={more.unit} maxLength={40} placeholder="Second unit" onChangeText={(unit) => put({ unit })} /><Box label="A quote or a few words" value={more.quote.text} maxLength={C.LIMITS.text} multiline onChangeText={(text) => put({ quote: { ...more.quote, text } })} /><Box label="Who said it" value={more.quote.by} maxLength={C.LIMITS.name} onChangeText={(by) => put({ quote: { ...more.quote, by } })} /></View></Fold>
    </>
  );
}
/** What one schedule row can also say. */
export function RowPlus({ r, i, onChange }) {
  const [open, set] = useState(false); const says = [r.len && many(r.len, 'minute'), r.heads && `${r.heads} eating`, r.place, r.tone && C.ROW_TONES.find(([k]) => k === r.tone)?.[1]].filter(Boolean).join(', ');
  if (!open) return <Btn small quiet style={{ marginLeft: -6, minHeight: 32 }} accessibilityLabel={`More about row ${i + 1}`} onPress={() => set(true)}>{says || 'Length, place, kind'}</Btn>;
  const n = (v) => Number(v.replace(/\D/g, '')) || 0;
  return (
    <View style={{ gap: 10, paddingTop: 4 }}>
      <View style={s.two}><Box label="Minutes" value={r.len ? String(r.len) : ''} keyboardType="number-pad" maxLength={4} onChangeText={(v) => onChange({ len: n(v) })} style={{ flex: 1 }} />{r.meal ? <Box label="How many eat" value={r.heads ? String(r.heads) : ''} keyboardType="number-pad" maxLength={4} onChangeText={(v) => onChange({ heads: n(v) })} style={{ flex: 1 }} /> : null}</View>
      <Box label="Where, if it's not the main set" value={r.place ?? ''} maxLength={C.LIMITS.line} onChangeText={(place) => onChange({ place })} />
      <Chips>{C.ROW_TONES.map(([k, l]) => <Chip key={k} on={(r.tone ?? '') === k} onPress={() => onChange({ tone: k })}>{l}</Chip>)}</Chips>
      <Btn small quiet style={{ marginLeft: -6 }} onPress={() => set(false)}>Done</Btn>
    </View>
  );
}

/** Step 2, right under the set location: fill it in from the information page, and pin the exact spot. */
export function LocationPlus(q) {
  const { x, data, set } = q; const { more, put } = of(q); const places = usePlaces(x); const [spot, setSpot] = useState(''); const pin = C.pinFor(data); const got = readPin(spot); const sets = places.filter((p) => p.kind === 'set' && lineFor(p)); const parks = places.filter((p) => p.kind === 'parking' && lineFor(p));
  const use = (id) => { const p = places.find((y) => y.id === id); const at = lineFor(p); set({ location: at, more: { ...more, pin: p.pin ? { ...p.pin, for: at } : null } }); };
  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      {sets.length > 0 && <Pick label="Set, from the information page" empty="Pick a place" value={sets.find((p) => lineFor(p) === data.location)?.id ?? ''} options={sets.map((p) => [p.id, p.name || lineFor(p)])} onChange={use} style={{ marginTop: 0 }} />}
      {parks.length > 0 && <Pick label="Parking, from the information page" empty="Pick where to park" value={parks.find((p) => lineFor(p) === data.parking)?.id ?? ''} options={parks.map((p) => [p.id, p.name || lineFor(p)])} onChange={(id) => set({ parking: lineFor(places.find((y) => y.id === id)) })} style={{ marginTop: 0 }} />}
      {infoOn(x) && !sets.length && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.go('info')}>Add places on the information page</Btn>}
      {data.location ? (pin ? <View style={s.line}><T kind="small" style={{ flexShrink: 1 }}>The map opens at the exact spot you pinned.</T><Btn small quiet onPress={() => put({ pin: null })}>Take the pin off</Btn></View>
        : <Fold title="Pin the exact spot" lead="For a gate, a field or a back door the address gets wrong"><View style={{ gap: 10 }}><Box label="Map link or coordinates" value={spot} autoCapitalize="none" autoCorrect={false} placeholder="40.7128, -74.0060" hint={spot.trim() && !got ? 'There\'s no spot in that. Open the map, press and hold the place, and copy the numbers.' : undefined} onChangeText={setSpot} /><Btn small disabled={!got} onPress={() => { put({ pin: { ...got, for: data.location } }); setSpot(''); }}>Pin it</Btn></View></Fold>) : null}
    </View>
  );
}
/** Step 2, under the hospital: find the closest ones, then a person says they checked. */
export function HospitalPlus(q) {
  const { id, d, data, set, take } = q; const a = useAction(); const [found, setFound] = useState(null); const { more } = of(q); const ok = C.hospitalOk(data); const save = async () => { await d.save(); if (d.get().saveError) throw d.get().saveError; };
  const look = () => a.run(async () => { setFound(null); await save(); setFound(await post(`/api/callsheets/${id}/hospitals`)); });
  const check = () => a.run(async () => { await save(); const r = await post(`/api/callsheets/${id}/hospital-ok`, { text: data.hospital }); take({ hospital: r.data.hospital, more: { ...more, er: r.data.more.er } }); setFound(null); });
  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      <Btn small disabled={!data.location || a.busy} onPress={look}>{a.busy && !data.hospital ? 'Looking' : 'Find the closest hospitals'}</Btn>{!data.location && <T kind="small">Add the set location first.</T>}
      {found && <View style={s.found}><T kind="small">{found.exact ? `Measured from ${found.near}, in a straight line.` : `Measured from around ${found.near}, because it couldn't find the exact address.`}</T>{found.hospitals.map((h) => { const text = [h.name, h.address, h.phone].filter(Boolean).join(', '); return <View key={text} style={s.pick}><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{h.name}</T><T kind="small">{[`${h.miles} mi`, h.address, h.phone].filter(Boolean).join(', ')}</T></View><Btn small accessibilityLabel={`Use ${h.name}`} onPress={() => { set({ hospital: text }); setFound(null); }}>Use it</Btn></View>; })}</View>}
      <ErrorNote error={a.error} />
      {data.hospital ? (ok ? <View style={s.line}><Icon name="done" size={18} color={c.ok} /><T color={c.ok} style={{ flexShrink: 1 }}>{more.er.ok.by ? `${more.er.ok.by} checked it ${when(more.er.ok.at)}` : `Checked ${when(more.er.ok.at)}`}</T></View>
        : <View style={s.er}><T>Call or look it up before you rely on it. Is the emergency room open while you shoot, and is this the closest one by road?</T><View style={s.line}><Btn small accessibilityRole="link" onPress={() => Linking.openURL(mapFor(data.hospital))}>See it on the map</Btn><Btn small main disabled={!data.location || a.busy} onPress={check}>I checked it</Btn></View></View>) : null}
    </View>
  );
}
/** Step 2, at the end: other places, who to call, safety and files. */
export function WherePlus(q) {
  const { x } = q; const { more, put } = of(q); const places = usePlaces(x); const [own, setOwn] = useState(''); const flip = (t) => put({ safety: more.safety.includes(t) ? more.safety.filter((y) => y !== t) : [...more.safety, t] }); const mineOnly = more.safety.filter((t) => !C.SAFETY.includes(t)); const addOwn = () => { if (own.trim()) { put({ safety: [...new Set([...more.safety, own.trim()])] }); setOwn(''); } };
  return (
    <>
      {places.length > 0 && <><H>Other places on the sheet</H><T kind="small" style={{ marginBottom: 4 }}>Basecamp, holding, a second set. The address, the map and the contact come along.</T>{places.map((p) => <Check key={p.id} label={`${p.name || lineFor(p)}, ${kindName(p.kind).toLowerCase()}`} on={more.spots.includes(p.id)} onChange={(on) => put({ spots: on ? [...more.spots, p.id] : more.spots.filter((y) => y !== p.id) })} />)}</>}
      <H>Who to call for help on the day</H>
      <Rows q={q} k="help" add="Add someone to call" off="Take off person">{(h, type) => <><Box label="Name" value={h.name} maxLength={C.LIMITS.name} onChangeText={(name) => type({ name })} /><View style={s.two}><Box label="Job" value={h.as} maxLength={C.LIMITS.name} placeholder="1st AD" onChangeText={(as) => type({ as })} style={{ flex: 1 }} /><Box label="Phone" value={h.phone} maxLength={40} keyboardType="phone-pad" onChangeText={(phone) => type({ phone })} style={{ flex: 1 }} /></View></>}</Rows>
      <H>Safety reminders</H>
      {C.SAFETY.map((t) => <Check key={t} label={t} on={more.safety.includes(t)} onChange={() => flip(t)} />)}{mineOnly.map((t) => <Check key={t} label={t} on onChange={() => flip(t)} />)}
      <View style={[s.two, { alignItems: 'flex-end', marginTop: 8 }]}><Box label="One of your own" value={own} maxLength={C.LIMITS.text} onChangeText={setOwn} onSubmitEditing={addOwn} style={{ flex: 1 }} /><Btn small disabled={!own.trim()} onPress={addOwn} style={{ alignSelf: 'flex-end', marginBottom: 3 }}>Add</Btn></View>
      <H>Files</H><T kind="small">Links to maps, storyboards or releases. Set who can see each one.</T>
      <Rows q={q} k="files" add="Add a file" off="Take off file">{(z, type) => <><Box label="What it is" value={z.name} maxLength={C.LIMITS.name} placeholder="Parking map" onChangeText={(name) => type({ name })} /><Box label="Link" value={z.link} maxLength={C.LIMITS.link} autoCapitalize="none" autoCorrect={false} keyboardType="url" hint={z.link.trim() && !/^https:\/\/\S+$/i.test(z.link.trim()) ? 'A link has to start with https:// for people to open it.' : undefined} onChangeText={(link) => type({ link })} /><Choice label="Who sees it" options={C.WHO} value={z.who} onChange={(who) => type({ who })} /></>}</Rows>
    </>
  );
}

/** Step 3: everyone's own day, background and visitors. */
export function PeoplePlus(q) {
  const { data, all } = q; const { more, put } = of(q); const [open, setOpen] = useState(null); const was = (id) => more.people[id] ?? { status: 'work', call: null, pickup: null, makeup: null, rehearse: null, onset: null, note: '' }; const type = (id, p) => put({ people: { ...more.people, [id]: { ...was(id), ...p } } });
  // Someone put on "Not today" is off the sheet the server sends, so both lists make up everyone who could be on it.
  const known = new Map(); for (const p of [...all.cast.map((y) => ({ ...y, kind: 'actor' })), ...all.crew.map((y) => ({ ...y, kind: 'crew' })), ...(all.idle ?? [])]) known.set(p.id, p); const people = [...known.values()].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'actor' ? -1 : 1));
  const one = (p) => {
    const m = was(p.id); const on = open === p.id; const off = m.status === 'off'; const usual = p.kind === 'actor' ? castCall({ ...p, id: '' }, data) : crewCall({ ...p, id: '' }, data); const says = [dayIs(data, p.id), ...ownTimes(data, p.id).map((t) => `${t.label} ${clock(t.at)}`), m.note].filter(Boolean).join(', ');
    return (
      <View key={p.id} style={s.person}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} aria-expanded={on} onPress={() => setOpen(on ? null : p.id)} style={({ hovered }) => [s.who, hovered && { backgroundColor: c.head }]}><Text style={[s.at, (off || m.call === null) && { color: c.muted }, off && { textDecorationLine: 'line-through' }]}>{clock(m.call ?? usual)}</Text><View style={{ flex: 1, minWidth: 0 }}><T kind="strong" color={off ? c.muted : undefined}>{p.name}</T><T kind="small">{says || p.character || p.role}</T></View><View style={{ transform: [{ rotate: on ? '90deg' : '-90deg' }] }}><Icon name="back" size={15} color={c.muted} /></View></Pressable>
        {on && <View style={{ gap: 12, paddingBottom: 16 }}>
          <Chips>{C.STATUS.map(([k, l]) => <Chip key={k} on={m.status === k} onPress={() => type(p.id, { status: k })}>{l}</Chip>)}</Chips>
          {!off && <><View style={s.grid}><View style={s.half}><TimeField label="Their call" value={m.call} near={data.general} clearable onChange={(call) => type(p.id, { call })} style={{ marginTop: 0 }} /></View>{C.TIMES.map(([k, l]) => <View key={k} style={s.half}><TimeField label={l === 'Hair, makeup and wardrobe' ? 'Makeup' : l} value={m[k]} near={data.general} clearable onChange={(v) => type(p.id, { [k]: v })} style={{ marginTop: 0 }} /></View>)}</View>
            {m.call === null && <T kind="small">Without a time of their own, they're called at {clock(usual)} with the rest.</T>}<Box label="A note only for them" value={m.note} maxLength={C.LIMITS.note} multiline onChangeText={(note) => type(p.id, { note })} /></>}
          {(says || m.call !== null || off) && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { const { [p.id]: gone, ...rest } = more.people; put({ people: rest }); }}>Back to the usual</Btn>}
        </View>}
      </View>
    );
  };
  return (
    <>
      <H>Everyone's day</H>{people.length ? <T kind="small" style={{ marginBottom: 4 }}>Tap someone to give them their own times, put them on call, or take them off this day.</T> : <T kind="small">No one has signed yet.</T>}{people.map(one)}
      <H>Background</H>
      <Rows q={q} k="extras" add="Add background" off="Take off background">{(e, type) => <><Box label="Who they are" value={e.what} maxLength={C.LIMITS.line} placeholder="Diner customers" onChangeText={(what) => type({ what })} /><View style={s.two}><Box label="How many" value={e.count ? String(e.count) : ''} keyboardType="number-pad" maxLength={4} onChangeText={(v) => type({ count: Number(v.replace(/\D/g, '')) || 0 })} style={{ flex: 0.8 }} /><TimeField label="Call" value={e.at} near={data.general} clearable onChange={(at) => type({ at })} style={{ flex: 1, marginTop: 0 }} /></View><Box label="Where they wait" value={e.where} maxLength={C.LIMITS.line} onChangeText={(where) => type({ where })} /><Box label="What to wear or bring" value={e.note} maxLength={C.LIMITS.note} onChangeText={(note) => type({ note })} /></>}</Rows>
      <H>Visitors</H>
      <Rows q={q} k="guests" add="Add a visitor" off="Take off visitor">{(g, type) => <><Box label="Name" value={g.name} maxLength={C.LIMITS.name} onChangeText={(name) => type({ name })} /><View style={s.two}><Box label="Why they're here" value={g.as} maxLength={C.LIMITS.name} placeholder="Location owner" onChangeText={(as) => type({ as })} style={{ flex: 1.2 }} /><TimeField label="When" value={g.at} near={data.general} clearable onChange={(at) => type({ at })} style={{ flex: 1, marginTop: 0 }} /></View></>}</Rows>
    </>
  );
}
/** Step 4: the script pages for the day. */
export function LayoutPlus(q) {
  const { more, put } = of(q);
  return <View style={[s.line, { marginTop: 22, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line, flexWrap: 'nowrap' }]}><View style={{ flex: 1 }}><T kind="strong">Script pages for the day</T><T kind="small">Everyone on the sheet can read the scenes on the schedule. Leave it off to keep the script to yourself.</T></View><Toggle label="Script pages for the day" on={more.sides} onChange={(sides) => put({ sides })} /></View>;
}

const s = StyleSheet.create({
  part: { marginTop: 26, marginBottom: 6 }, two: { flexDirection: 'row', gap: 10 }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, x: { width: 36, height: 40, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  block: { flexDirection: 'row', gap: 4, padding: 12, paddingRight: 4, marginTop: 8, borderWidth: 1, borderColor: c.line, borderRadius: 6 }, shift: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 14 }, by: { minHeight: 40, minWidth: 52, paddingHorizontal: 8, borderRadius: 5, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }, byText: { fontFamily: f.mid, fontSize: 13.5, color: c.fg },
  found: { gap: 4, padding: 12, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head }, pick: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.soft }, er: { gap: 10, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: '#f2b66a', backgroundColor: c.head },
  person: { borderBottomWidth: 1, borderBottomColor: c.soft }, who: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 6 }, at: { fontFamily: f.bold, fontSize: 15, color: c.gold, width: 72, fontVariant: ['tabular-nums'] }, grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -5 }, half: { width: '50%', padding: 5 },
});
