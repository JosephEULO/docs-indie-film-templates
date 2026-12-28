// The call sheet as the person it's for sees it: a small website with their own call time first. Tabs along the bottom on a phone; on an
// unfolded phone or a tablet their call stays on the left and the tabs change what's on the right.
import { useState } from 'react';
import { filesFor, hospitalOk, pinFor, STATUS } from '../../../web/src/lib/callPlus.js';
import { kindName } from '../../../web/src/lib/infoPage.js';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { castCall, clock, crewCall, dayIs, dayLong, dayPlan, deptsOf, keyTimes, lineOf, many, mapFor, when } from '../lib/calls';
import { c, f } from '../theme';
import { Fold } from './CastParts';
import { TONE } from './DayPlus';
import { Icon } from './icons';
import { Btn, ErrorNote, Field, T, Toggle } from './ui';

const TABS = [['call', 'My Call', 'clock'], ['plan', 'Day Plan', 'prep'], ['places', 'Places', 'pin'], ['crew', 'Crew', 'team'], ['files', 'Files', 'story']];
const AMBER = '#f2b66a';
/** What the big time at the top is for. Everyone works unless the sheet says something else about their day. */
const COME = { hold: 'be ready to come in from', rehearse: 'your rehearsal is at', fitting: 'your fitting is at', travel: 'you travel at' };
const whereTo = (data) => { const pin = pinFor(data); return pin ? mapFor(`${pin.lat},${pin.lon}`) : data.geo?.forLocation === data.location && data.geo.mapUrl ? data.geo.mapUrl : mapFor(data.location); };

/** `p` is the sheet as the server sends it, `id` whose copy it is, `layout` the shape of the window it's in. The fuller sheet (module
 *  'cs_plus') brings `data.more`; answering, sharing a number and the calendar are there only when the page is somebody's own. */
export default function PhoneSheet({ p, id, layout, insets = { left: 0, right: 0, bottom: 0 }, confirmed, declined, busy, error, onConfirm, onDecline, onShare, onCalendar, onPrint }) {
  const [tab, setTab] = useState('call'); const off = new Set(p.data.hidden || []); const me = lineOf(p, id); const more = p.data.more; const kind = me.character ? 'cast' : 'crew'; const files = more ? filesFor(more.files, kind) : []; const x = { p, me, off, more, files };
  const both = layout === 'two-pane' || layout === 'desk'; const rail = layout === 'short';
  const has = { call: true, plan: !(off.has('schedule') && off.has('advance')), places: !off.has('locations'), crew: !(off.has('cast') && off.has('crew')), files: files.length > 0 || p.sides?.length > 0 };
  const tabs = TABS.filter(([k]) => has[k] && !(both && k === 'call')); const at = tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0]; const Body = { plan: Plan, places: Places, crew: Crew, files: Files }[at];
  const mine = <MyCall {...x} confirm={{ confirmed, declined, busy, error, go: onConfirm, no: onDecline }} onCalendar={onCalendar} onPrint={onPrint} />; const pad = { padding: layout === 'compact' || rail ? 18 : 26, paddingBottom: 40, width: '100%' };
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
      <View style={[s.top, { paddingLeft: insets.left + 18, paddingRight: insets.right + 18 }]}><Text numberOfLines={1} style={s.film}>{p.project.title}</Text><Text style={s.dayNo}>Day {p.sheet.dayNumber} of {p.sheet.totalDays}{more?.unit ? `, ${more.unit}` : ''}</Text></View>
      {p.keptAt ? <Text accessibilityRole="alert" style={s.old}>No connection. This is the copy from {when(p.keptAt)}.</Text> : null}
      <View style={{ flex: 1, flexDirection: rail ? 'row' : 'column', gap: 2 }}>
        {rail && bar}
        <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
          {both && <ScrollView style={s.left} contentContainerStyle={pad}>{mine}</ScrollView>}
          <ScrollView key={at} style={s.pane} contentContainerStyle={[pad, { maxWidth: 720 }]}>{at === 'call' ? mine : Body ? <Body {...x} onShare={onShare} busy={busy} /> : null}</ScrollView>
        </View>
        {!rail && bar}
      </View>
    </View>
  );
}

function MyCall({ p, me, off, more, confirm, onCalendar, onPrint }) {
  const { data } = p; const note = off.has('notes') ? '' : data.notes?.[me.department]; const sky = [['Weather', data.weather], ['Sunrise', data.sunrise], ['Sunset', data.sunset]].filter(([, v]) => v); const own = more?.people[me.id]; const news = p.you?.changes ?? []; const banners = off.has('banner') ? [] : [...(data.banner ? [{ id: 'first', text: data.banner, tone: 'amber' }] : []), ...(more?.banners ?? [])].filter((b) => b.text);
  return (
    <View style={{ gap: 20 }}>
      {p.test && <View style={s.banner}><T>This is a try-out for you. Nobody on the crew has seen it, and it never counts as opened.</T></View>}
      <View>
        <T>{me.name}, {COME[own?.status] ?? 'be on set at'}</T>
        <Text accessibilityRole="header" style={s.big}>{clock(me.call)}</Text>
        <T kind="strong">{dayLong(p.sheet.date)}</T>{me.as ? <T>{me.character ? `Playing ${me.as}` : me.as}</T> : null}{own?.status && own.status !== 'work' ? <T kind="strong" color={AMBER}>{STATUS.find(([k]) => k === own.status)?.[1]} today</T> : null}
      </View>
      {news.length > 0 && <View style={[s.banner, { borderLeftColor: c.gold }]}><T kind="strong" color={c.gold}>What changed</T>{news.map((t) => <T key={t}>{t}</T>)}</View>}
      {p.confirmOn && !p.test && <Answer {...confirm} />}
      {banners.map((b) => <View key={b.id} style={[s.banner, { borderLeftColor: TONE[b.tone] ?? AMBER }]}><T kind="strong" color={TONE[b.tone] ?? AMBER}>{b.text}</T></View>)}
      {own?.note ? <View style={[s.card, { borderColor: c.gold }]}><T kind="small">Just for you</T><T>{own.note}</T></View> : null}
      <View>{keyTimes(p, me.call, me.id).map((t, i) => <View key={i} style={s.time}><Text style={[s.at, (t.me || t.own) && { color: c.gold }]}>{clock(t.at)}</Text><T kind={t.me ? 'strong' : 'body'} color={t.me || t.own ? c.gold : undefined} style={{ flex: 1 }}>{t.label}{t.at >= 1440 ? ', next day' : ''}</T></View>)}</View>
      {note ? <View><T kind="small">For {me.department}</T><T>{note}</T></View> : null}
      {!off.has('locations') && data.location ? <View><T kind="small">Where</T><T>{data.location}</T>{(p.weatherOn || more) && <MapLink to={whereTo(data)} what="the set" />}</View> : null}
      {sky.length > 0 && <View>{sky.map(([k, v]) => <T key={k}><T kind="small">{k}  </T>{v}</T>)}</View>}
      {more?.safety.length > 0 && <View><T kind="h2" accessibilityRole="header">Stay safe today</T>{more.safety.map((t) => <View key={t} style={s.safe}><View style={s.dot} /><T style={{ flex: 1 }}>{t}</T></View>)}</View>}
      {more?.quote.text ? <View><T style={s.quote}>{more.quote.text}</T>{more.quote.by ? <T kind="small">{more.quote.by}</T> : null}</View> : null}
      {(onCalendar || onPrint) && <View style={s.links}>{onCalendar && p.sheet.date ? <Btn small quiet style={s.flush} onPress={onCalendar}>Add it to my calendar</Btn> : null}{onPrint && <Btn small quiet style={s.flush} onPress={onPrint}>Print or save as a PDF</Btn>}</View>}
    </View>
  );
}
/** One tap says they got it. Saying they can't make it takes a few words, so the producer can plan around it. */
function Answer({ confirmed, declined, busy, error, go, no }) {
  const [asking, ask] = useState(false); const [why, set] = useState('');
  if (declined) return <View style={[s.card, { borderColor: c.bad, gap: 8 }]}><T kind="strong" color={c.bad}>You said you can't make it</T><T>"{declined.reason}"</T><T kind="small">The producer has been told.</T><Btn small disabled={busy} onPress={go}>I can make it after all</Btn><ErrorNote error={error} /></View>;
  if (asking) return <View style={[s.card, { gap: 8 }]}><Field label="What's in the way?" value={why} maxLength={300} multiline autoFocus onChangeText={set} hint="The producer reads this right away." style={{ marginTop: 0 }} /><View style={s.links}><Btn small main disabled={busy || why.trim().length < 2} onPress={async () => { if (await no(why.trim())) ask(false); }}>Tell the producer</Btn><Btn small quiet onPress={() => ask(false)}>Never mind</Btn></View><ErrorNote error={error} /></View>;
  return (
    <View>
      {confirmed ? <View style={s.done}><Icon name="done" size={18} color={c.ok} /><T kind="strong" color={c.ok}>You confirmed you got this</T></View> : <Btn main disabled={busy} style={{ alignSelf: 'stretch', minHeight: 52 }} onPress={go}>Confirm I got it</Btn>}
      {no && <Btn small quiet style={[s.flush, { marginTop: 4 }]} onPress={() => ask(true)}>I can't make it</Btn>}<ErrorNote error={error} />
    </View>
  );
}
const MapLink = ({ to, what }) => <Btn small accessibilityRole="link" accessibilityLabel={`Open the map to ${what}`} style={{ marginTop: 8 }} onPress={() => Linking.openURL(to)}>Open the map</Btn>;

const ROW = { move: AMBER, warn: c.bad, quiet: TONE.blue };
function Plan({ p, me, off, more }) {
  const rows = off.has('schedule') ? [] : dayPlan(p, me); const next = p.next;
  return (
    <View style={{ gap: 22 }}>
      {!off.has('schedule') && <View><T kind="title" accessibilityRole="header" style={{ marginBottom: 8 }}>Day Plan</T>
        {rows.map((r, i) => (
          <View key={i} style={[s.plan, r.tone && { borderLeftColor: ROW[r.tone] }, r.mine && { borderLeftColor: c.gold, backgroundColor: c.goldWash }, r.meal && { backgroundColor: c.head }]}>
            <Text style={[s.at, r.mine && { color: c.gold }]}>{r.time == null ? '' : clock(r.time)}</Text>
            <View style={{ flex: 1 }}><T kind={r.meal ? 'body' : 'strong'}>{r.text || (r.scene ? '' : 'To be set')}</T><T kind="small">{[r.scene && `Scene ${r.scene}`, r.scenePages && `${r.scenePages} pages`, r.setups && `setup ${r.setups}`, r.len && many(r.len, 'minute'), r.heads && `${r.heads} eating`, r.place].filter(Boolean).join(', ')}</T>{r.tone ? <T kind="small" color={ROW[r.tone]}>{{ move: 'We all move', warn: 'Careful here', quiet: 'Closed set' }[r.tone]}</T> : null}{r.mine && <T kind="small" color={c.gold}>You're in this one</T>}</View>
          </View>
        ))}
        {!rows.length && <T>The schedule isn't written yet.</T>}</View>}
      {more?.extras.length > 0 && <View><T kind="h2" accessibilityRole="header">Background</T>{more.extras.map((e) => <View key={e.id} style={s.plan}><Text style={s.at}>{e.at == null ? '' : clock(e.at)}</Text><View style={{ flex: 1 }}><T kind="strong">{[e.count || '', e.what].filter(Boolean).join(' ')}</T><T kind="small">{[e.where, e.note].filter(Boolean).join('. ')}</T></View></View>)}</View>}
      {!off.has('advance') && (p.data.advance || next) ? <View><T kind="h2" accessibilityRole="header">Next shoot day</T>{next ? <T kind="strong">{[`Day ${next.dayNumber}`, dayLong(next.date)].join(', ')}</T> : null}{next?.location ? <T>{next.location}</T> : null}{next?.scenes.length ? <T kind="small">{next.scenes.length === 1 ? `Scene ${next.scenes[0]}` : `Scenes ${next.scenes.join(', ')}`}</T> : null}{p.data.advance ? <T style={next && { marginTop: 6 }}>{p.data.advance}</T> : null}</View> : null}
    </View>
  );
}

const Call = ({ name, phone }) => <Btn small accessibilityRole="link" accessibilityLabel={`Call ${name}`} onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`)}>Call {name}</Btn>;
function Places({ p, more }) {
  const { data } = p; const maps = p.weatherOn || more; const card = (title, text, what) => (text ? <View key={title} style={s.card}><T kind="h2" accessibilityRole="header">{title}</T><T>{text}</T>{maps ? <MapLink to={what === 'the set' ? whereTo(data) : mapFor(text)} what={what} /> : null}</View> : null);
  return (
    <View style={{ gap: 12 }}>
      <T kind="title" accessibilityRole="header">Places</T>
      {card('Set', data.location, 'the set')}{card('Parking', data.parking, 'parking')}
      {(p.places ?? []).map((y) => <View key={y.id} style={s.card}><T kind="h2" accessibilityRole="header">{y.name || kindName(y.kind)}</T><T kind="small">{y.name ? kindName(y.kind) : ''}</T><T>{y.text}</T>{y.note ? <T kind="small">{y.note}</T> : null}<View style={s.links}><MapLink to={y.map} what={y.name || 'it'} />{y.phone ? <View style={{ marginTop: 8 }}><Call name={y.contact || 'them'} phone={y.phone} /></View> : null}</View></View>)}
      <View style={[s.card, { borderColor: c.bad }]}><T kind="h2" accessibilityRole="header">In an emergency</T><Btn small accessibilityRole="link" style={{ marginVertical: 6 }} onPress={() => Linking.openURL('tel:911')}>Call 911</Btn>
        {data.hospital ? <><T kind="small">Nearest hospital</T><T>{data.hospital}</T>{more && hospitalOk(data) && more.er.ok.by ? <T kind="small">Checked by {more.er.ok.by}</T> : null}{maps && <MapLink to={mapFor(data.hospital)} what="the hospital" />}</> : <T>The nearest hospital isn't on this sheet. Ask the producer.</T>}{data.medic ? <T style={{ marginTop: 8 }}><T kind="small">Set medic  </T>{data.medic}</T> : null}
        {more?.help.map((h) => <View key={h.id} style={{ marginTop: 10, gap: 6 }}><T><T kind="strong">{h.name}</T>{h.as ? `, ${h.as}` : ''}</T>{h.phone ? <Call name={h.name} phone={h.phone} /> : null}</View>)}</View>
      {!data.location && <T>The set location isn't filled in yet.</T>}
    </View>
  );
}

function Crew({ p, me, off, more, onShare, busy }) {
  const { data } = p; const reach = p.contacts ?? {}; const mates = p.team ?? [];
  const row = (x, as, at) => { const k = reach[x.id]; const day = dayIs(data, x.id); return <View key={x.id} style={[s.person, x.id === me.id && { backgroundColor: c.goldWash }]}><View style={{ flex: 1 }}><T kind="strong" color={x.id === me.id ? c.gold : undefined}>{x.name}</T><T kind="small">{[as, day].filter(Boolean).join(', ')}</T>{k && <View style={[s.links, { marginTop: 6 }]}>{k.phone ? <Call name={x.name.split(' ')[0]} phone={k.phone} /> : null}{k.email ? <Btn small quiet accessibilityRole="link" accessibilityLabel={`Email ${x.name}`} onPress={() => Linking.openURL(`mailto:${k.email}`)}>Email</Btn> : null}</View>}</View>{at == null ? null : <Text style={s.at}>{clock(at)}</Text>}</View>; };
  const depts = deptsOf(p.crew); const loose = off.has('notes') ? [] : Object.entries(data.notes || {}).filter(([k, v]) => v && !depts.includes(k));
  return (
    <View style={{ gap: 22 }}>
      <T kind="title" accessibilityRole="header">Cast and crew</T>
      {onShare && p.you?.canShare && <View style={s.share}><View style={{ flex: 1 }}><T kind="strong">Show my phone and email here</T><T kind="small">Only people on this film's call sheets see them. Turn it off any time.</T></View><Toggle label="Show my phone and email here" on={Boolean(p.you.shares)} disabled={busy} onChange={onShare} /></View>}
      {!off.has('cast') && p.cast.length > 0 && <View><T kind="h2" accessibilityRole="header">Cast</T>{p.cast.map((x) => row(x, x.character, castCall(x, data)))}</View>}
      {!off.has('crew') && depts.map((d) => <View key={d}><T kind="h2" accessibilityRole="header">{d}</T>{!off.has('notes') && data.notes?.[d] ? <T kind="small" style={{ marginBottom: 4 }}>{data.notes[d]}</T> : null}{p.crew.filter((x) => x.department === d).map((x) => row(x, x.role, crewCall(x, data)))}</View>)}
      {more && mates.length > 0 && <View><T kind="h2" accessibilityRole="header">Producing</T>{mates.map((t) => row({ ...t, id: `team:${t.id}` }, t.title, null))}</View>}
      {more?.guests.length > 0 && <View><T kind="h2" accessibilityRole="header">Visitors</T>{more.guests.map((g) => row(g, g.as, g.at))}</View>}
      {loose.length > 0 && <View><T kind="h2" accessibilityRole="header">Notes</T>{loose.map(([k, v]) => <T key={k}><T kind="small">{k}  </T>{v}</T>)}</View>}
      {!off.has('walkie') && data.walkie ? <View><T kind="h2" accessibilityRole="header">Walkie channels</T><T>{data.walkie}</T></View> : null}
    </View>
  );
}

function Files({ p, files }) {
  return (
    <View style={{ gap: 18 }}>
      <T kind="title" accessibilityRole="header">Files</T>
      {files.length > 0 && <View style={{ gap: 8 }}>{files.map((z) => <Pressable key={z.id} accessibilityRole="link" onPress={() => Linking.openURL(z.link)} style={({ hovered }) => [s.file, hovered && { borderColor: c.faint }]}><Icon name="story" size={18} color={c.gold} /><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{z.name || 'File'}</T><T kind="small" numberOfLines={1}>{z.link.replace(/^https:\/\//, '').split('/')[0]}</T></View></Pressable>)}</View>}
      {p.sides?.length > 0 && <View><T kind="h2" accessibilityRole="header">Script pages for the day</T><T kind="small">For this shoot only. Please don't pass them on.</T>{p.sides.map((z) => <Fold key={z.number} title={`Scene ${z.number}`} lead={z.heading}><Text selectable style={s.pages}>{[z.heading, z.body].filter(Boolean).join('\n\n')}</Text></Fold>)}</View>}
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
  old: { fontFamily: f.mid, fontSize: 13, color: AMBER, paddingHorizontal: 18, paddingVertical: 8, backgroundColor: c.head, marginBottom: 2 }, links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, flush: { marginLeft: -12 },
  safe: { flexDirection: 'row', gap: 10, paddingVertical: 4 }, dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9, backgroundColor: AMBER }, quote: { fontFamily: f.display, fontSize: 20, lineHeight: 26 },
  share: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: c.line }, file: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: c.line, borderRadius: 6, backgroundColor: c.head }, pages: { fontFamily: f.script, fontSize: 14, lineHeight: 20, color: c.fg },
  bar: { flexDirection: 'row', justifyContent: 'center', backgroundColor: c.head }, item: { minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 },
  rail: { backgroundColor: c.head }, railItem: { width: 72, alignItems: 'center', justifyContent: 'center', gap: 2 }, tabText: { fontFamily: f.mid, fontSize: 11.5, color: c.muted },
});
