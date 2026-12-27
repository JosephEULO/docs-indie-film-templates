// The call sheet as the person it's for sees it: a small website with their own call time first. Tabs along the bottom on a phone; on an
// unfolded phone or a tablet their call stays on the left and the tabs change what's on the right.
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { castCall, clock, crewCall, dayLong, dayPlan, deptsOf, keyTimes, lineOf, mapFor } from '../lib/calls';
import { c, f } from '../theme';
import { Icon } from './icons';
import { Btn, ErrorNote, T } from './ui';

const TABS = [['call', 'My Call', 'clock'], ['plan', 'Day Plan', 'prep'], ['places', 'Places', 'pin'], ['crew', 'Crew', 'team']];
const AMBER = '#f2b66a';

/** `p` is the sheet as the server sends it, `id` whose copy it is, `layout` the shape of the window it's in. */
export default function PhoneSheet({ p, id, layout, insets = { left: 0, right: 0, bottom: 0 }, confirmed, busy, error, onConfirm, onPrint }) {
  const [tab, setTab] = useState('call'); const off = new Set(p.data.hidden || []); const me = lineOf(p, id); const x = { p, me, off };
  const both = layout === 'two-pane' || layout === 'desk'; const rail = layout === 'short';
  const has = { call: true, plan: !(off.has('schedule') && off.has('advance')), places: !off.has('locations'), crew: !(off.has('cast') && off.has('crew')) };
  const tabs = TABS.filter(([k]) => has[k] && !(both && k === 'call')); const at = tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0]; const Body = { plan: Plan, places: Places, crew: Crew }[at];
  const mine = <MyCall {...x} confirm={{ confirmed, busy, error, go: onConfirm }} onPrint={onPrint} />; const pad = { padding: layout === 'compact' || rail ? 18 : 26, paddingBottom: 40, width: '100%' };
  const bar = (
    <View accessibilityRole="tablist" style={rail ? [s.rail, { paddingLeft: insets.left, paddingBottom: insets.bottom }] : [s.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      {tabs.map(([k, label, icon]) => { const on = k === at; return (
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} onPress={() => setTab(k)} style={({ hovered }) => [rail ? s.railItem : s.item, both ? { width: 120 } : { flex: 1 }, (on || hovered) && { backgroundColor: c.raised }]}>
          <Icon name={icon} size={21} color={on ? c.gold : c.muted} /><Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[s.tabText, on && { color: c.fg, fontFamily: f.bold }]}>{label}</Text>
        </Pressable>); })}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.desk }}>
      <View style={[s.top, { paddingLeft: insets.left + 18, paddingRight: insets.right + 18 }]}><Text numberOfLines={1} style={s.film}>{p.project.title}</Text><Text style={s.dayNo}>Day {p.sheet.dayNumber} of {p.sheet.totalDays}</Text></View>
      <View style={{ flex: 1, flexDirection: rail ? 'row' : 'column', gap: 2 }}>
        {rail && bar}
        <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
          {both && <ScrollView style={s.left} contentContainerStyle={pad}>{mine}</ScrollView>}
          <ScrollView key={at} style={s.pane} contentContainerStyle={[pad, { maxWidth: 720 }]}>{at === 'call' ? mine : Body ? <Body {...x} /> : null}</ScrollView>
        </View>
        {!rail && bar}
      </View>
    </View>
  );
}

function MyCall({ p, me, off, confirm, onPrint }) {
  const { data } = p; const note = off.has('notes') ? '' : data.notes?.[me.department]; const sky = [['Weather', data.weather], ['Sunrise', data.sunrise], ['Sunset', data.sunset]].filter(([, v]) => v);
  return (
    <View style={{ gap: 20 }}>
      <View>
        <T>{me.name}, be on set at</T>
        <Text accessibilityRole="header" style={s.big}>{clock(me.call)}</Text>
        <T kind="strong">{dayLong(p.sheet.date)}</T>{me.as ? <T>{me.character ? `Playing ${me.as}` : me.as}</T> : null}
      </View>
      {p.confirmOn && (confirm.confirmed ? <View style={s.done}><Icon name="done" size={18} color={c.ok} /><T kind="strong" color={c.ok}>You confirmed you got this</T></View>
        : <View><Btn main disabled={confirm.busy} style={{ alignSelf: 'stretch', minHeight: 52 }} onPress={confirm.go}>Confirm I got it</Btn><ErrorNote error={confirm.error} /></View>)}
      {!off.has('banner') && data.banner ? <View style={s.banner}><T kind="strong" color={AMBER}>{data.banner}</T></View> : null}
      <View>{keyTimes(p, me.call).map((t, i) => <View key={i} style={s.time}><Text style={[s.at, t.me && { color: c.gold }]}>{clock(t.at)}</Text><T kind={t.me ? 'strong' : 'body'} color={t.me ? c.gold : undefined} style={{ flex: 1 }}>{t.label}{t.at >= 1440 ? ', next day' : ''}</T></View>)}</View>
      {note ? <View><T kind="small">For {me.department}</T><T>{note}</T></View> : null}
      {!off.has('locations') && data.location ? <View><T kind="small">Where</T><T>{data.location}</T>{p.weatherOn && <MapLink to={data.geo?.forLocation === data.location && data.geo.mapUrl ? data.geo.mapUrl : mapFor(data.location)} what="the set" />}</View> : null}
      {sky.length > 0 && <View>{sky.map(([k, v]) => <T key={k}><T kind="small">{k}  </T>{v}</T>)}</View>}
      {onPrint && <Btn small quiet style={{ marginLeft: -12 }} onPress={onPrint}>Print or save as a PDF</Btn>}
    </View>
  );
}
const MapLink = ({ to, what }) => <Btn small accessibilityRole="link" accessibilityLabel={`Open the map to ${what}`} style={{ marginTop: 8 }} onPress={() => Linking.openURL(to)}>Open the map</Btn>;

function Plan({ p, me, off }) {
  const rows = off.has('schedule') ? [] : dayPlan(p, me);
  return (
    <View style={{ gap: 22 }}>
      {!off.has('schedule') && <View><T kind="title" accessibilityRole="header" style={{ marginBottom: 8 }}>Day Plan</T>
        {rows.map((r, i) => (
          <View key={i} style={[s.plan, r.mine && { borderLeftColor: c.gold, backgroundColor: c.goldWash }, r.meal && { backgroundColor: c.head }]}>
            <Text style={[s.at, r.mine && { color: c.gold }]}>{r.time == null ? '' : clock(r.time)}</Text>
            <View style={{ flex: 1 }}><T kind={r.meal ? 'body' : 'strong'}>{r.text || (r.scene ? '' : 'To be set')}</T><T kind="small">{[r.scene && `Scene ${r.scene}`, r.scenePages && `${r.scenePages} pages`, r.setups && `setup ${r.setups}`].filter(Boolean).join(', ')}</T>{r.mine && <T kind="small" color={c.gold}>You're in this one</T>}</View>
          </View>
        ))}
        {!rows.length && <T>The schedule isn't written yet.</T>}</View>}
      {!off.has('advance') && p.data.advance ? <View><T kind="h2" accessibilityRole="header">Tomorrow</T><T>{p.data.advance}</T></View> : null}
    </View>
  );
}

function Places({ p }) {
  const { data } = p; const card = (title, text, what, extra) => (text || extra ? <View key={title} style={s.card}><T kind="h2" accessibilityRole="header">{title}</T>{text ? <T>{text}</T> : null}{extra}{text && p.weatherOn ? <MapLink to={what === 'the set' && data.geo?.forLocation === text && data.geo.mapUrl ? data.geo.mapUrl : mapFor(text)} what={what} /> : null}</View> : null);
  return (
    <View style={{ gap: 12 }}>
      <T kind="title" accessibilityRole="header">Places</T>
      {card('Set', data.location, 'the set')}{card('Parking', data.parking, 'parking')}
      <View style={[s.card, { borderColor: c.bad }]}><T kind="h2" accessibilityRole="header">In an emergency</T><Btn small accessibilityRole="link" style={{ marginVertical: 6 }} onPress={() => Linking.openURL('tel:911')}>Call 911</Btn>
        {data.hospital ? <><T kind="small">Nearest hospital</T><T>{data.hospital}</T>{p.weatherOn && <MapLink to={mapFor(data.hospital)} what="the hospital" />}</> : <T>The nearest hospital isn't on this sheet. Ask the producer.</T>}{data.medic ? <T style={{ marginTop: 8 }}><T kind="small">Set medic  </T>{data.medic}</T> : null}</View>
      {!data.location && <T>The set location isn't filled in yet.</T>}
    </View>
  );
}

function Crew({ p, me, off }) {
  const { data } = p; const row = (x, as, at) => <View key={x.id} style={[s.person, x.id === me.id && { backgroundColor: c.goldWash }]}><View style={{ flex: 1 }}><T kind="strong" color={x.id === me.id ? c.gold : undefined}>{x.name}</T><T kind="small">{as}</T></View><Text style={s.at}>{clock(at)}</Text></View>;
  const depts = deptsOf(p.crew); const loose = off.has('notes') ? [] : Object.entries(data.notes || {}).filter(([k, v]) => v && !depts.includes(k));
  return (
    <View style={{ gap: 22 }}>
      <T kind="title" accessibilityRole="header">Cast and crew</T>
      {!off.has('cast') && p.cast.length > 0 && <View><T kind="h2" accessibilityRole="header">Cast</T>{p.cast.map((x) => row(x, x.character, castCall(x, data)))}</View>}
      {!off.has('crew') && depts.map((d) => <View key={d}><T kind="h2" accessibilityRole="header">{d}</T>{!off.has('notes') && data.notes?.[d] ? <T kind="small" style={{ marginBottom: 4 }}>{data.notes[d]}</T> : null}{p.crew.filter((x) => x.department === d).map((x) => row(x, x.role, crewCall(x, data)))}</View>)}
      {loose.length > 0 && <View><T kind="h2" accessibilityRole="header">Notes</T>{loose.map(([k, v]) => <T key={k}><T kind="small">{k}  </T>{v}</T>)}</View>}
      {!off.has('walkie') && data.walkie ? <View><T kind="h2" accessibilityRole="header">Walkie channels</T><T>{data.walkie}</T></View> : null}
    </View>
  );
}
const s = StyleSheet.create({
  top: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: c.head, marginBottom: 2 }, film: { fontFamily: f.display, fontSize: 19, color: c.fg, flexShrink: 1 }, dayNo: { fontFamily: f.mid, fontSize: 13, color: c.muted },
  pane: { flex: 1, backgroundColor: c.panel }, left: { flexGrow: 0, flexShrink: 0, width: '42%', maxWidth: 460, backgroundColor: c.panel }, big: { fontFamily: f.display, fontSize: 72, lineHeight: 78, letterSpacing: -1.5, color: c.gold },
  done: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }, banner: { borderLeftWidth: 3, borderLeftColor: AMBER, paddingLeft: 12, paddingVertical: 4 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.soft }, at: { fontFamily: f.bold, fontSize: 15, lineHeight: 20, width: 76, color: c.fg },
  plan: { flexDirection: 'row', gap: 12, paddingVertical: 11, paddingHorizontal: 12, borderLeftWidth: 3, borderLeftColor: 'transparent', borderBottomWidth: 1, borderBottomColor: c.soft },
  card: { borderWidth: 1, borderColor: c.line, borderRadius: 6, padding: 14, gap: 2, backgroundColor: c.head }, person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 8, marginHorizontal: -8, borderBottomWidth: 1, borderBottomColor: c.soft },
  bar: { flexDirection: 'row', justifyContent: 'center', backgroundColor: c.head }, item: { minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 },
  rail: { backgroundColor: c.head }, railItem: { width: 72, alignItems: 'center', justifyContent: 'center', gap: 2 }, tabText: { fontFamily: f.mid, fontSize: 11.5, color: c.muted },
});
