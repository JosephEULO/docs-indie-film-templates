// The slate itself, full screen: what the camera sees. White on black or black on white, big enough to read across a room, with a code an
// editor's computer can read. One tap claps: the screen flashes and the tone sounds together, and that take is kept.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, Vibration, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Path, Svg } from 'react-native-svg';
import { qr } from '../../../web/src/lib/qr.js';
import { codeFor, nameOf, nextRoll, nextTake, partsOf, whoIn } from '../../../web/src/lib/slate.js';
import { beep, endBeep, readyBeep } from '../lib/beep';
import { MONTHS } from '../lib/dates';
import { lightOf, nextShot, rollsFor, takeId } from '../lib/slate';
import { c, f } from '../theme';
import { Icon } from './icons';
import { Check, Pop } from './forms';
import { Btn, Field, T } from './ui';

const two = (n) => String(n).padStart(2, '0');
const Awake = () => { useKeepAwake(); return null; };
/** The code, black on white whatever the slate looks like, with the empty edge a reader needs. */
export function Code({ text, size }) {
  const path = useMemo(() => { const m = qr(text); return m && { n: m.length + 8, d: m.map((r, y) => r.map((v, x) => (v ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('') }; }, [text]);
  return path ? <View accessibilityLabel="Code for this take" style={{ width: size, height: size, backgroundColor: '#fff' }}><Svg width={size} height={size} viewBox={`0 0 ${path.n} ${path.n}`}><Path d={path.d} fill="#000" /></Svg></View> : null;
}

export default function SlateFace({ d, s, shots, onClose }) {
  const win = useWindowDimensions(); const [box, setBox] = useState(null); const w = box?.w ?? win.width; const h = box?.h ?? win.height - 56; const insets = useSafeAreaInsets(); const { all, takes, on } = s; const [day, setDay] = useState(false); const [tail, setTail] = useState(false); const [flash, setFlash] = useState(false); const [last, setLast] = useState(null); const [asks, setAsks] = useState(false); const [edit, setEdit] = useState(null); const [now, setNow] = useState(() => new Date()); const timers = useRef([]);
  const [id, setId] = useState(takeId); const shot = shots.find((q) => q.id === on.shotId) ?? null; const at = { scene: on.scene, shot: on.shot }; const take = nextTake(takes, at); const scene = all.scenes.find((q) => q.number === (shot?.scene_number ?? /^\d+/.exec(on.scene)?.[0])); const rolls = rollsFor(shot, on.rolls); const who = useMemo(() => (shot ? whoIn(shot, scene, all.cast) : []), [shot, scene, all.cast]);
  useEffect(() => { readyBeep(); const t = setInterval(() => setNow(new Date()), 1000); return () => { clearInterval(t); timers.current.forEach(clearTimeout); endBeep(); }; }, []);
  const onAir = all.days.find((q) => q.id === (shot?.day_id || on.day)); const sound = on.silent ? 'No sound' : on.sound;
  const make = { id, shotId: on.shotId, scene: on.scene, shot: on.shot, take, rolls, sound, who, day: onAir?.id ?? '', note: tail ? 'End slate' : '' };
  const clap = () => {
    if (last) return; setFlash(true); setAsks(false); setId(takeId()); if (!on.silent) beep(); Vibration.vibrate(60); setLast(d.slate(make));   // the camera is still on it, so the slate keeps showing the take that was clapped
    timers.current.push(setTimeout(() => setFlash(false), 120)); timers.current.push(setTimeout(() => { setAsks(true); setTail(false); }, 1100));
  };
  const done = (more) => { if (more) d.edit(last.id, more); setLast(null); setAsks(false); };
  const jump = (q) => { if (q) { d.put({ shotId: q.id, scene: q.scene, shot: q.shot }); setLast(null); setAsks(false); } }; const i = shots.findIndex((q) => q.id === on.shotId); const next = nextShot(shots, on.shotId);
  const live = last ? takes.find((t) => t.id === last.id) ?? last : null; const wide = w > h * 1.05; const ink = day ? '#000' : '#fff'; const back = day ? '#fff' : '#000'; const faint = day ? '#444' : '#bbb'; const u = Math.min(w / (wide ? 100 : 62), h / (wide ? 68 : 101));   // every size on it is a share of the room it has, so it never spills const pad = u * 2.4;
  const Big = ({ k, v, grow = 1, size = 15 }) => <View style={{ flexGrow: grow, flexBasis: 0, borderRightWidth: 0 }}><Text allowFontScaling={false} style={[z.k, { fontSize: u * 2, color: faint }]}>{k}</Text><Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[z.v, { fontSize: u * size, lineHeight: u * size * 1.06, color: ink }]}>{v}</Text></View>;
  const Small = ({ k, v }) => (v ? <View style={{ minWidth: u * 9, flexShrink: 1 }}><Text allowFontScaling={false} style={[z.k, { fontSize: u * 1.6, color: faint }]}>{k}</Text><Text allowFontScaling={false} numberOfLines={2} style={[z.small, { fontSize: u * 2.5, lineHeight: u * 3.1, color: ink }]}>{v}</Text></View> : null);
  const sticks = <View style={[z.sticks, { height: u * 5 }]}>{Array.from({ length: 24 }, (_, n) => <View key={n} style={{ width: u * 6, height: u * 14, marginTop: -u * 4, marginRight: u * 6, backgroundColor: ink, transform: [{ rotate: '32deg' }] }} />)}</View>;
  const when = `${MONTHS[now.getMonth()].slice(0, 3)} ${now.getDate()}, ${now.getFullYear()}`; const tick = `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
  const face = (
    <Pressable accessibilityRole="button" accessibilityLabel={`Scene ${on.scene}, shot ${on.shot || 'none'}, take ${last ? live.take : take}. Tap to clap`} onPress={clap} style={{ flex: 1, backgroundColor: back, transform: tail ? [{ rotate: '180deg' }] : undefined }}>
      {sticks}
      <View style={{ flex: 1, padding: pad, paddingLeft: Math.max(pad, insets.left), paddingRight: Math.max(pad, insets.right), gap: u * 1.6, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: u * 3 }}><Text allowFontScaling={false} numberOfLines={2} style={[z.v, { flex: 1, fontSize: u * 4.6, lineHeight: u * 5, color: ink }]}>{all.title}</Text><View style={{ alignItems: 'flex-end' }}><Text allowFontScaling={false} style={[z.small, { fontSize: u * 2.5, color: ink }]}>{when}</Text><Text allowFontScaling={false} style={[z.v, { fontSize: u * 3.6, lineHeight: u * 4, color: ink, fontVariant: ['tabular-nums'] }]}>{tick}</Text></View></View>
        <View style={{ flexDirection: 'row', gap: u * 2, borderTopWidth: u * 0.35, borderBottomWidth: u * 0.35, borderColor: ink, paddingVertical: u * 1.2 }}><Big k="Scene" v={on.scene || '?'} grow={1.5} /><Big k="Shot" v={on.shot || 'None'} size={on.shot ? 15 : 7} /><Big k="Take" v={String(last ? live.take : take)} /></View>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: u * 3, alignItems: wide ? 'flex-end' : 'stretch', flexShrink: 1 }}>
          <View style={{ flex: wide ? 1 : undefined, gap: u * 1.6 }}>
            <View style={[z.wrap, { columnGap: u * 2, rowGap: u * 0.6 }]}>{Object.entries(rolls).map(([k, r]) => <Small key={k} k={`Camera ${k} roll`} v={r} />)}<Small k="Sound" v={sound || 'On'} /><Small k="Day" v={onAir ? String(onAir.day) : ''} /><Small k="Light" v={lightOf(scene)} /></View>
            <View style={[z.wrap, { columnGap: u * 2, rowGap: u * 0.6 }]}><Small k="In it" v={who.slice(0, 4).join(', ')} /></View>
            <View style={[z.wrap, { columnGap: u * 2, rowGap: u * 0.6 }]}><Small k="Director" v={all.director} /><Small k="Camera" v={all.dp} /></View></View>
          <View style={{ alignSelf: 'flex-end' }}><Code text={codeFor({ ...(live ?? make) })} size={u * (wide ? 19.5 : 26)} /></View></View>
      </View>
    </Pressable>
  );
  const tool = (icon, label, go, isOn) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: Boolean(isOn) }} onPress={go} style={({ hovered }) => [z.tool, (hovered || isOn) && { backgroundColor: c.raised }]}>{icon}<Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[z.toolText, isOn && { color: c.gold }]}>{label}</Text></Pressable>;
  const arrow = (turn) => <View style={turn && { transform: [{ rotate: '180deg' }] }}><Icon name="back" size={18} color={c.fg} /></View>;
  return (
    <Modal visible animationType="none" supportedOrientations={['portrait', 'landscape', 'portrait-upside-down', 'landscape-left', 'landscape-right']} onRequestClose={onClose}>
      <StatusBar hidden /><Awake />
      <View style={{ flex: 1, backgroundColor: c.desk, paddingTop: insets.top }}>
        <View style={{ flex: 1 }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox((b) => (b?.w === width && b.h === height ? b : { w: width, h: height })); }}>{face}{flash && <View style={[StyleSheet.absoluteFill, { backgroundColor: day ? '#000' : '#fff' }]} />}</View>
        {asks && last && (
          <View style={[z.after, { paddingBottom: insets.bottom + 12 }]}>
            <T kind="strong" accessibilityLiveRegion="polite">{nameOf(live)}, take {live.take} is kept. How was it?</T>
            <View style={z.row}><Btn main onPress={() => done({ mark: 'good' })}>Good take</Btn><Btn onPress={() => done({ mark: 'no' })}>No good</Btn><Btn onPress={() => done()}>Go again</Btn>
              {on.shotId ? <Btn onPress={() => { d.edit(last.id, { mark: 'good' }); d.tick(on.shotId, true); if (next) jump(next); else { setLast(null); onClose(); } }}>{next ? `Got it. Next is ${nameOf(next)}` : 'Got it. That was the last one'}</Btn> : null}<Btn quiet onPress={() => setEdit('note')}>Add a note</Btn></View>
          </View>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: c.head }} contentContainerStyle={[z.bar, { paddingBottom: insets.bottom + 6, minWidth: '100%' }]}>
          {tool(<Icon name="close" size={18} color={c.fg} />, 'Close', onClose)}{i > 0 && tool(arrow(), 'Shot before', () => jump(shots[i - 1]))}{i >= 0 && shots[i + 1] && tool(arrow(true), 'Next shot', () => jump(shots[i + 1]))}
          {tool(<Icon name="card" size={18} color={c.fg} />, 'Rolls and sound', () => setEdit('rolls'))}{tool(<Icon name="undo" size={18} color={tail ? c.gold : c.fg} />, 'End slate', () => setTail(!tail), tail)}{tool(<View style={[z.swatch, { backgroundColor: day ? '#000' : '#fff' }]} />, day ? 'White on black' : 'Black on white', () => setDay(!day))}
        </ScrollView>
      </View>
      {edit === 'rolls' && <Rolls d={d} on={on} rolls={rolls} at={at} onClose={() => setEdit(null)} />}
      {edit === 'note' && last && <Pop title={`${nameOf(live)}, take ${live.take}`} onClose={() => setEdit(null)}><View style={{ gap: 12 }}><Field label="Note" value={live.note} maxLength={300} autoFocus multiline onChangeText={(note) => d.edit(last.id, { note })} style={{ marginTop: 0 }} /><Btn main onPress={() => setEdit(null)}>Done</Btn></View></Pop>}
    </Modal>
  );
}
/** The cards in the cameras. A new card is one tap, because that happens in the middle of everything. */
function Rolls({ d, on, rolls, at, onClose }) {
  const set = (k, v) => d.put({ rolls: { ...on.rolls, ...rolls, [k]: v } }); const [name, setName] = useState(nameOf(at));
  return (
    <Pop title="Rolls and sound" onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14 }}>
        {Object.entries(rolls).map(([k, r]) => <View key={k} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}><Field label={`Camera ${k} roll`} value={r} maxLength={12} autoCapitalize="characters" autoCorrect={false} onChangeText={(v) => set(k, v)} style={{ flex: 1, marginTop: 0 }} /><Btn small accessibilityLabel={`New card in camera ${k}`} onPress={() => set(k, nextRoll(r))} style={{ alignSelf: 'flex-end', marginBottom: 3 }}>New card</Btn></View>)}
        <Field label="Sound roll, if there's a separate recorder" value={on.sound} maxLength={12} autoCapitalize="characters" autoCorrect={false} onChangeText={(sound) => d.put({ sound })} style={{ marginTop: 0 }} />
        <Check label="This one has no sound" on={on.silent} onChange={(silent) => d.put({ silent })} />
        <Field label="Shot name on the slate" value={name} maxLength={20} autoCapitalize="characters" autoCorrect={false} hint="It comes from the shot list. Change it only if the crew calls it something else." onChangeText={(v) => { setName(v); const p = partsOf(v.trim()); if (p.scene) d.put(p); }} style={{ marginTop: 0 }} />
        <Btn main onPress={onClose}>Done</Btn>
      </ScrollView>
    </Pop>
  );
}
const z = StyleSheet.create({
  k: { fontFamily: f.mid }, v: { fontFamily: f.display }, small: { fontFamily: f.bold }, wrap: { flexDirection: 'row', flexWrap: 'wrap' }, sticks: { flexDirection: 'row', overflow: 'hidden' },
  bar: { flexDirection: 'row', justifyContent: 'center', gap: 4, paddingTop: 6, paddingHorizontal: 8 }, tool: { minWidth: 84, minHeight: 50, paddingHorizontal: 8, borderRadius: 6, alignItems: 'center', justifyContent: 'center', gap: 3 }, toolText: { fontFamily: f.mid, fontSize: 12, color: c.muted }, swatch: { width: 16, height: 16, borderRadius: 3, borderWidth: 1, borderColor: c.faint },
  after: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 2, gap: 10, paddingTop: 12, paddingHorizontal: 16, backgroundColor: c.head }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
