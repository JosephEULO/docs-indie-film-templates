// The information page (module 'info_page'): the film's people, places, vendors and gear in one spot, each typed once. Call sheets read
// from it. People are read from Cast & Crew and gear from What You Got; places and vendors are kept here and open in the panel beside this.
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as I from '../../../web/src/lib/infoPage.js';
import { GEAR_TYPES } from '../../../web/src/lib/studioList.js';
import { get, post, put } from '../lib/api';
import { savedWord } from '../lib/draft';
import { useAction, useDraft, useLayout } from '../lib/hooks';
import { broughtIn, find, groupsOf, lacks, makeInfo, placesBy, TABS } from '../lib/info';
import { c, f } from '../theme';
import { Fold } from './CastParts';
import { Pop } from './forms';
import { Icon } from './icons';
import { Clash, useOpen } from './Plan';
import { Avatar, Btn, ErrorNote, Field, Loading, T } from './ui';

/** Kept where the project keeps things, so the screen and the panel beside it hold the same page. */
export const infoFor = (x) => (x.kept[`info:${x.project.id}`] ??= makeInfo(x.project.id, { get, put }));
export const useInfoBeside = (x) => { const p = infoFor(x); return { ...useDraft(p.d), ...p }; };

export default function Info({ x }) {
  const p = useOpen(infoFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); const [words, setWords] = useState(''); const { now, all, ui } = p;
  if (!now || !all) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const pad = layout === 'compact' ? 16 : 20; const at = ui.tab ?? 'people'; const go = (tab) => { x.card.show(null); p.d.look({ tab }); }; const parts = { x, p, now, all, words, roomy: Math.min(wide, 980) - pad * 2 >= 560 };
  const count = { people: all.people.length, places: now.places.length, vendors: now.vendors.length, gear: all.studio.gear.length }; const Tab = { people: People, places: Places, vendors: Vendors, gear: Gear }[at];
  return (
    <View key="info" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      <View style={[s.bar, { paddingHorizontal: pad - 12 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center' }}><View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2 }}>{TABS.map(([id, label]) => <Pressable key={id} accessibilityRole="tab" aria-selected={at === id} accessibilityState={{ selected: at === id }} accessibilityLabel={`${label}, ${count[id]}`} onPress={() => go(id)} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, at === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, at === id && { color: c.gold }]}>{label}</Text>{count[id] > 0 && <Text maxFontSizeMultiplier={1.3} style={s.n}>{count[id]}</Text>}</Pressable>)}</View></ScrollView>
        {ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}
        {(wide >= 560 || ui.clash) && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 48 }}>{ui.clash ? 'Not saved' : savedWord(p)}</T>}
      </View>
      {wide > 0 && (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 8, paddingBottom: 48 }}>
          <View style={{ width: '100%', maxWidth: 940, gap: 18 }}>
            {p.saveError && !ui.clash && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
            {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={I.NAMES} own={[]} />}
            {count[at] > 7 && <Field label={`Find in ${at}`} value={words} onChangeText={setWords} autoCorrect={false} style={{ marginTop: 0, maxWidth: 360 }} />}
            <Tab key={at} {...parts} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}
const Top = ({ title, say, children }) => <View style={s.top}><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 2 }}><T kind="title" accessibilityRole="header">{title}</T>{say ? <T kind="small" style={{ maxWidth: 600 }}>{say}</T> : null}</View>{children ? <View style={[s.line, { flexShrink: 1 }]}>{children}</View> : null}</View>;
const H = ({ children }) => <T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>{children}</T>;
/** One line that opens in the panel. What it's called on the left, how to reach it on the right when there's room. */
function Row({ x, open, face, title, say, more, warn, roomy }) {
  const on = x.card.open?.kind === open.kind && x.card.open.id === open.id;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => x.card.show(open)} style={({ hovered }) => [s.row, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>
      {face}<View style={{ flex: 1.1, minWidth: 0 }}><T kind="strong">{title}</T>{say ? <T kind="small">{say}</T> : null}{!roomy && more ? <T kind="small" color={c.fg}>{more}</T> : null}{warn ? <T kind="small" color="#f2b66a">{warn}</T> : null}</View>
      {roomy && <T style={{ flex: 1, minWidth: 0 }} numberOfLines={2}>{more}</T>}
    </Pressable>
  );
}

function People({ x, p, all, words, roomy }) {
  const [bring, setBring] = useState(false); const [came, setCame] = useState(null); const list = find(all.people, words); const listed = all.studio.people;
  return (
    <>
      <Top title="People" say={all.castOn ? 'Everyone on the cast and crew list. They fill in most of this themselves when you invite them. Once they\'ve signed, they\'re on your call sheets.' : 'Turn on Cast & Crew in Modules and everyone on the film shows up here.'}>
        {x.has('cast') && <Btn main={!all.people.length} onPress={() => x.go('cast', all.people.length ? undefined : {})}>{all.people.length ? 'Open Cast & Crew' : 'Invite someone'}</Btn>}{all.listOn && <Btn onPress={() => setBring(true)}>Paste a list</Btn>}</Top>
      {came && <View style={s.came}><T kind="strong" accessibilityLiveRegion="polite">{broughtIn(came)}.</T><T>They're on your studio's list in What You Got. Invite the ones you want on this film from Cast & Crew.</T>{came.skipped.length > 0 && <Fold title={`${came.skipped.length} left out`} lead={came.skipped[0].why}>{came.skipped.map((q, i) => <View key={i} style={{ paddingVertical: 4 }}><T>{q.line || 'An empty line'}</T><T kind="small">{q.why}</T></View>)}</Fold>}</View>}
      {groupsOf(list).map(([label, group]) => <View key={label}><H>{label}</H>{group.map((q) => <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'person', id: q.id }} face={<Avatar name={q.name || '?'} size={40} />} title={q.name} say={q.role} more={[q.phone, q.email].filter(Boolean).join(roomy ? '\n' : ', ')} warn={lacks(q)} />)}</View>)}
      {!list.length && all.people.length > 0 && <T>Nobody here matches that.</T>}
      {listed > 0 && <T kind="small">{listed} {listed === 1 ? 'person is' : 'people are'} on your studio's list from other films.</T>}
      {bring && <Bring x={x} onClose={() => setBring(false)} onDone={(r) => { setBring(false); setCame(r); p.d.reload(); }} />}
    </>
  );
}
function Bring({ x, onClose, onDone }) {
  const [text, setText] = useState(''); const a = useAction(); const { people, skipped } = I.readPeople(text);
  return (
    <Pop pad title="Paste a list of people" onClose={onClose} wide>
      <View style={{ gap: 12 }}>
        <T>Copy the rows from a spreadsheet or your contacts, with the headings if there are any. Name, role, phone, email and IMDb link are what it looks for.</T>
        <Field label="The list" value={text} onChangeText={setText} multiline autoCapitalize="none" autoCorrect={false} placeholder={'Name, Role, Phone, Email'} style={{ marginTop: 0 }} />
        {text.trim() ? <T kind="small" accessibilityLiveRegion="polite">{people.length ? `Found ${people.length} ${people.length === 1 ? 'person' : 'people'}: ${people.slice(0, 4).map((q) => q.name).join(', ')}${people.length > 4 ? ' and more' : ''}.` : skipped[0]?.why}{people.length > 0 && skipped.length > 0 ? ` ${skipped.length} can't come in.` : ''}</T> : null}
        <ErrorNote error={a.error} />
        <View style={s.line}><Btn main disabled={!people.length || a.busy} onPress={() => a.run(async () => onDone(await post(`/api/projects/${x.project.id}/info/people`, { text })))}>Add them to the studio's list</Btn><Btn quiet onPress={onClose}>Cancel</Btn></View>
      </View>
    </Pop>
  );
}

function Places({ x, p, now, all, words, roomy }) {
  const list = find(now.places, words); const bring = I.toBringIn(now.places, { locked: all.locked, studio: all.studio.places });
  const add = (more, say = 'adding a place') => { const { from, parking, ...rest } = more ?? {}; const n = I.blank('places', rest); const out = [n]; if (parking) out.push(I.blank('places', { kind: 'parking', name: `Parking for ${n.name}`, address: parking })); p.act({ places: [...p.d.get().now.places, ...out] }, say); if (!more) x.card.show({ kind: 'place', id: n.id }); };
  return (
    <>
      <Top title="Places" say="Sets, parking, basecamp, holding and the nearest hospital. Pick from these on a call sheet and the address, the map and who to call come along."><Btn main={!now.places.length && !bring.length} onPress={() => add()}>Add a place</Btn></Top>
      {bring.length > 0 && <View style={s.came}><T kind="strong">You already have {bring.length === 1 ? 'a place' : `${bring.length} places`} to bring in</T>{bring.slice(0, 6).map((q) => <View key={`${q.name}${q.address}`} style={s.pick}><View style={{ flex: 1, minWidth: 0 }}><T>{q.name}</T><T kind="small">{[q.from === 'ready' ? 'Locked for this film' : 'From What You Got', q.address].filter(Boolean).join(', ')}</T></View><Btn small accessibilityLabel={`Bring in ${q.name}`} onPress={() => add(q, `bringing in ${q.name}`)}>Bring it in</Btn></View>)}{bring.length > 6 && <T kind="small">{bring.length - 6} more show here as you bring these in.</T>}</View>}
      {placesBy(list).map(([k, label, group]) => <View key={k}><H>{label}</H>{group.map((q) => <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'place', id: q.id }} face={<View style={s.pin}><Icon name="pin" size={18} color={q.pin ? c.gold : c.faint} /></View>} title={q.name || 'No name yet'} say={q.address} more={[q.contact, q.phone].filter(Boolean).join(', ')} warn={q.address || q.pin ? '' : 'No address yet'} />)}</View>)}
      {!list.length && now.places.length > 0 && <T>No place here matches that.</T>}
    </>
  );
}

function Vendors({ x, p, now, words, roomy }) {
  const list = find(now.vendors, words); const add = () => { const n = I.blank('vendors'); p.act({ vendors: [...p.d.get().now.vendors, n] }, 'adding a vendor'); x.card.show({ kind: 'vendor', id: n.id }); };
  return (
    <>
      <Top title="Vendors" say="Rental houses, catering, the van, the insurance office. Anyone the film gets something from."><Btn main={!now.vendors.length} onPress={add}>Add a vendor</Btn></Top>
      <View>{list.map((q) => <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'vendor', id: q.id }} title={q.name || 'No name yet'} say={[q.what, q.when].filter(Boolean).join(', ')} more={[q.contact, q.phone, q.email].filter(Boolean).join(', ')} />)}</View>
      {!list.length && now.vendors.length > 0 && <T>No vendor here matches that.</T>}
    </>
  );
}

function Gear({ x, all, words }) {
  const list = find(all.studio.gear, words); const place = (t) => { const i = GEAR_TYPES.indexOf(t); return i < 0 ? 99 : i; }; const types = [...new Set(list.map((g) => g.type || 'Other'))].sort((a, b) => place(a) - place(b));
  return (
    <>
      <Top title="Gear" say={all.listOn ? 'What the studio and its people have, from What You Got.' : 'Turn on What You Got in Modules and the studio\'s gear shows up here.'}>{x.has('ready') && all.studio.gear.length > 0 && <Btn onPress={() => x.go('ready')}>See what this film needs</Btn>}</Top>
      {types.map((t) => <View key={t}><H>{t}</H>{list.filter((g) => (g.type || 'Other') === t).map((g) => <View key={g.id} style={[s.row, { minHeight: 48 }]}><View style={{ flex: 1 }}><T kind="strong">{g.name}{g.count > 1 ? ` (${g.count})` : ''}</T><T kind="small">{g.ownerName ? `${g.ownerName}'s` : { own: 'Yours', borrow: `Borrowed${g.from ? ` from ${g.from}` : ''}`, rent: `Rented${g.from ? ` from ${g.from}` : ''}` }[g.source]}</T></View></View>)}</View>)}
      {!list.length && <T>{all.studio.gear.length ? 'No gear here matches that.' : all.listOn ? 'Nothing on the list yet. Add your camera, lights and sound in What You Got and every film can use them.' : ''}</T>}
    </>
  );
}
export const openMap = (q) => { const at = I.mapOf(q); if (at) Linking.openURL(at); };

const s = StyleSheet.create({
  bar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 12 }, tab: { minHeight: 40, paddingHorizontal: 12, borderRadius: 5, flexDirection: 'row', alignItems: 'center', gap: 6 }, tabText: { fontFamily: f.mid, fontSize: 14, color: c.fg }, n: { fontFamily: f.mid, fontSize: 12.5, color: c.muted, fontVariant: ['tabular-nums'] }, undo: { width: 36, height: 44, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 9, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: c.soft }, pin: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
  came: { gap: 6, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, pick: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
});
