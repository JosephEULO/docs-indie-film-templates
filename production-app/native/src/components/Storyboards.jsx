// The storyboard (module 'storyboards'): a scene's shots in the order they're cut, each drawn from its camera on the floor plan, from a
// picture someone put there, or by hand. Previs (module 'previs') plays them one after another, then asks where the film goes next.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { clockOf, lengthOf, NAMES, PENS, seeShot, setFrame, shotAt, watchFor, WAYS } from '../../../web/src/lib/previs.js';
import { many } from '../lib/calls';
import { scrollBar, useLayout } from '../lib/hooks';
import { sceneName, viewOf } from '../lib/previs';
import { c, f, paper } from '../theme';
import { Icon } from './icons';
import { Clash, useOpen } from './Plan';
import { boardsFor, Chip, Chips, sceneSpot, TopBar } from './PrevisParts';
import { Frame, Lines } from './Shapes';
import { Btn, Choice, ErrorNote, Loading, T } from './ui';

const web = Platform.OS === 'web'; const TABS = [['frames', 'Frames'], ['play', 'Play it']];
export const useFrames = (p) => useSyncExternalStore(p.frames.on, p.frames.now, p.frames.now);
export const useBoardView = (p) => useMemo(() => (p.now && p.all ? viewOf(p.now, p.all) : null), [p.now, p.all]);
/** What a shot's frame shows: its own picture if it has one, and otherwise what its camera sees. */
export function lookOf(p, v, on, h, b, t = 0, big = false) { const picture = (big && on.large[h.id]) || on.small[h.id]; return { picture, shapes: picture ? null : seeShot(p.all.floors, h, { order: v.order(b.number), t, night: v.night(b.number), scene: b })?.shapes ?? null }; }
export const sizeAndLens = (h) => [h.size, h.lens, h.movement].filter(Boolean).join(', ');

export default function Storyboards({ x }) {
  const p = useOpen(boardsFor(x)); const on = useFrames(p); const v = useBoardView(p); const { layout } = useLayout(); const [box, setBox] = useState({ width: 0, height: 0 }); const room = box.width; const { height } = box; const phone = layout === 'compact'; const pad = phone ? 12 : 20; const spot = sceneSpot(x); const { now, all, ui } = p;
  useEffect(() => { p.frames.pictures(); return () => { p.frames.done(); }; }, [p.frames]);
  if (!now || !v) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const b = v.of(ui.scene ?? x.kept[spot]); const go = (n) => { x.kept[spot] = n; p.d.look({ scene: n, draw: '' }); x.card.show(null); }; const wide = room - pad * 2 - Math.max(0, scrollBar() + 6 - pad); const tab = all.previsOn && ui.tab === 'play' ? 'play' : 'frames'; const shots = v.list.reduce((n, y) => n + y.entries.length + y.left.length, 0); const q = { x, p, on, v, b, wide, phone, height };
  if (!shots) return <View style={{ padding: pad, gap: 10, maxWidth: 560 }}><T kind="title" accessibilityRole="header">Storyboards</T><T>The storyboard shows your shot list in the order it'll be cut. Add a camera setup and its shots, and each one gets a frame here.</T>{x.has('shots') && <Btn main onPress={() => x.go('shots', null)}>Open the Shot List</Btn>}</View>;
  return (
    <View key="boards" onLayout={(e) => setBox(e.nativeEvent.layout)} style={{ flex: 1 }}>
      <TopBar list={v.list} at={b.number} onScene={go} p={p} canEdit={all.canEdit} phone={phone} tabs={all.previsOn && TABS} tab={tab} onTab={(t) => { p.d.look({ tab: t, draw: '' }); if (t === 'play') x.card.show(null); }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 6, paddingBottom: 48, gap: 16 }}>
        {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={NAMES} own={[]} />}
        {p.saveError && !ui.clash && <View style={s.row}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
        {ui.trouble ? <T color={c.bad} accessibilityRole="alert">{ui.trouble}</T> : null}
        {room > 0 && (ui.draw && tab === 'frames' ? <Draw key={ui.draw} {...q} /> : tab === 'play' ? <><Player {...q} /><Next {...q} /></> : <Frames {...q} />)}
      </ScrollView>
    </View>
  );
}

function Frames({ x, p, on, v, b, wide }) {
  const { now, all } = p; const sel = x.card.open?.kind === 'frame' ? x.card.open.id : ''; const across = Math.max(1, Math.floor((wide + 14) / 254)); const w = across === 1 ? Math.min(wide, 560) : Math.min(330, (wide - 14 * (across - 1)) / across); const flagged = watchFor(b.entries); const unseen = b.entries.filter((e) => { const l = lookOf(p, v, on, e.h, b); return !l.picture && !l.shapes && !on.lines[e.shot]?.length; }).length;
  return (
    <>
      <T kind="small" accessibilityLabel={`${sceneName(b)}, ${many(b.entries.length, 'shot')}`}>{b.entries.length ? `${many(b.entries.length, 'shot')}, about ${clockOf(b.secs)}. The film so far is about ${clockOf(lengthOf(v.list))}.` : 'Nothing is in the cut for this scene yet.'}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {b.entries.map((e, i) => { const l = lookOf(p, v, on, e.h, b); return (
          <Pressable key={e.id} accessibilityRole="button" accessibilityState={{ selected: sel === e.id }} accessibilityLabel={`Frame ${i + 1}, ${e.h.code}, ${sizeAndLens(e.h)}, ${e.secs} seconds. ${e.say || e.h.description || ''}${flagged.has(e.id) ? `. ${flagged.get(e.id)}` : ''}`} onPress={() => x.card.show({ id: e.id, kind: 'frame' })} style={{ width: w, gap: 5 }}>
            <Frame {...l} lines={on.lines[e.shot]} style={sel === e.id && { borderColor: c.gold }}>{!l.picture && !l.shapes && !on.lines[e.shot]?.length && <View style={s.none}><T kind="small" color={paper.soft}>Nothing drawn yet</T></View>}</Frame>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><T kind="strong" color={sel === e.id ? c.gold : undefined}>{e.h.code}</T><T kind="small" numberOfLines={1} style={{ flex: 1 }}>{sizeAndLens(e.h)}</T><T kind="small" color={flagged.has(e.id) ? '#f2b66a' : undefined}>{e.secs}s</T></View>
            {(e.say || e.h.description) ? <T numberOfLines={2}>{e.say || e.h.description}</T> : null}
            {now.way === 'mix' && all.previsOn && <T kind="small">{e.h.ai ? 'Made with AI' : 'Shot live'}</T>}
          </Pressable>); })}
      </View>
      {b.left.length > 0 && <View style={{ gap: 8 }}><T kind="small">Left out of the cut. They're still in the Shot List.</T><Chips>{b.left.map((h) => <Chip key={h.id} disabled={!all.canEdit} onPress={() => p.act(setFrame(now, h.id, { out: false }), `putting back ${h.code}`)}>{`Put back ${h.code}`}</Chip>)}</Chips></View>}
      {unseen > 0 && all.floorsOn && x.has('floors') && <View style={{ gap: 8, maxWidth: 560 }}><T kind="small">{unseen === 1 ? 'One frame has' : `${unseen} frames have`} nothing to show yet. Put the camera on this scene's floor plan and the frame draws itself, or draw on it here.</T><Btn small onPress={() => x.go('floors', null)}>Open the floor plan</Btn></View>}
    </>
  );
}

/** One frame, large enough to draw on with a finger, a pencil or a mouse. */
const WIDTHS = [[4, 'Thin'], [11, 'Thick']];
function Draw({ p, on, v, b, wide, height }) {
  const id = p.ui.draw; const h = b.entries.find((e) => e.shot === id)?.h; const lines = on.lines[id] ?? []; const [pen, setPen] = useState(PENS[2]); const [thick, setThick] = useState(4); const [live, setLive] = useState(null); const w = Math.min(wide, 1000, Math.max(260, (height - 200) * 16 / 9)); const box = useRef(null); const f0 = useRef({}); f0.current = { pen, thick, lines, w, id }; const st = useRef({}).current;
  const pan = useMemo(() => {
    const add = (g) => { const { w: size } = f0.current; const q = [Math.round((st.x + g.dx) / size * 1000), Math.round((st.y + g.dy) / size * 1000)]; const [a, z] = st.p.slice(-2); if (Math.hypot(q[0] - a, q[1] - z) >= 4) { st.p = [...st.p, ...q]; setLive({ c: f0.current.pen, w: f0.current.thick, p: st.p }); } };
    const end = () => { if (!st.p) return; const { pen: ink, thick: wd, lines: was, id: shot } = f0.current; p.frames.draw(shot, [...was, { c: ink, w: wd, p: st.p }]); st.p = null; setLive(null); };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => { st.x = e.nativeEvent.locationX; st.y = e.nativeEvent.locationY; const k = 1000 / f0.current.w; st.p = [Math.round(st.x * k), Math.round(st.y * k)]; setLive({ c: f0.current.pen, w: f0.current.thick, p: st.p }); },
      onPanResponderMove: (_e, g) => add(g), onPanResponderRelease: end, onPanResponderTerminate: end,
    });
  }, [p.frames, st]);
  useEffect(() => { const el = web ? box.current : null; const still = (e) => e.preventDefault(); el?.addEventListener('touchmove', still, { passive: false }); return () => el?.removeEventListener('touchmove', still); }, []);
  if (!h) return <T>That shot isn't in this scene any more.</T>;
  const l = lookOf(p, v, on, h, b, 0, true); const NAMED = ['Black', 'Grey', 'Red', 'Blue', 'White'];
  return (
    <View style={{ gap: 12, width: w }}>
      <View style={s.row}><T kind="h2" accessibilityRole="header" style={{ flex: 1 }}>Draw on {h.code}</T><Btn main small onPress={() => { p.frames.done(); p.d.look({ draw: '' }); }}>Done</Btn></View>
      <View ref={box} {...pan.panHandlers} accessible accessibilityLabel={`Drawing area for ${h.code}`} style={[{ width: w, height: w * 9 / 16 }, web && { cursor: 'crosshair', userSelect: 'none' }]}><View pointerEvents="none"><Frame {...l} lines={lines}>{live && <Lines lines={[live]} />}</Frame></View></View>
      <View style={s.row}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Pen color" style={{ flexDirection: 'row', gap: 4 }}>{PENS.map((k, i) => <Pressable key={k} accessibilityRole="radio" accessibilityLabel={NAMED[i]} accessibilityState={{ checked: pen === k }} aria-checked={pen === k} onPress={() => setPen(k)} style={[s.pen, pen === k && { borderColor: c.gold }]}><View style={[s.ink, { backgroundColor: k }]} /></Pressable>)}</View>
        <View style={{ width: 150 }}><Choice label="Line width" options={WIDTHS} value={thick} onChange={setThick} /></View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Btn small disabled={!lines.length} onPress={() => p.frames.draw(id, lines.slice(0, -1))}>Undo line</Btn><Btn small quiet disabled={!lines.length} onPress={() => p.frames.draw(id, [])}>Clear drawing</Btn></View>
      </View>
    </View>
  );
}

/** Plays the cut: each shot for as long as it holds, with its moves. */
function Player({ p, on, v, b, wide, height }) {
  const [film, setFilm] = useState(false); const [time, setTime] = useState(0); const [going, setGoing] = useState(false); const all = film ? v.list.flatMap((y) => y.entries.map((e) => ({ ...e, home: y }))) : b.entries.map((e) => ({ ...e, home: b })); const total = all.reduce((n, e) => n + e.secs, 0); const base = all[0]?.start ?? 0; const w = Math.min(wide, 1000, Math.max(260, (height - 190) * 16 / 9)); const at = useRef(0); at.current = time;
  useEffect(() => { setTime(0); setGoing(false); }, [b.number, film]);
  useEffect(() => {
    if (!going) return undefined; let id; let was = null; if (at.current >= total) at.current = 0;
    const step = (ms) => { if (was !== null) at.current = Math.min(total, at.current + Math.min(0.25, (ms - was) / 1000)); was = ms; setTime(at.current); if (at.current >= total) setGoing(false); else id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [going, total]);
  const bar = useRef(null); const f0 = useRef({}); f0.current = { w, total }; const st = useRef({}).current;
  const pan = useMemo(() => { const to = (px) => setTime(Math.max(0, Math.min(f0.current.total, px / f0.current.w * f0.current.total))); return PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onPanResponderGrant: (e) => { setGoing(false); st.x = e.nativeEvent.locationX; to(st.x); }, onPanResponderMove: (_e, g) => to(st.x + g.dx) }); }, [st]);
  if (!all.length) return <T>There's nothing in this scene's cut to play.</T>;
  const { e, t } = shotAt(all, time); const i = all.indexOf(e); const l = lookOf(p, v, on, e.h, e.home, t); const jump = (n) => setTime(all[Math.max(0, Math.min(all.length - 1, n))].start - base); const round = (name, icon, press, main) => <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={press} style={({ hovered }) => [s.round, main ? { backgroundColor: hovered ? '#ffd347' : c.gold, width: 52, height: 52 } : hovered && { backgroundColor: c.raised }]}><View style={icon === 'next' && { transform: [{ rotate: '180deg' }] }}><Icon name={icon === 'next' ? 'back' : icon} size={main ? 24 : 20} color={main ? c.goldInk : c.fg} /></View></Pressable>;
  return (
    <View style={{ gap: 12, width: w }}>
      <Frame {...l} lines={on.lines[e.shot]} label={`${e.h.code}, ${sizeAndLens(e.h)}`} />
      <View ref={bar} {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel="Where you are in the cut" accessibilityValue={{ text: `${clockOf(time)} of ${clockOf(total)}` }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(a) => jump(i + (a.nativeEvent.actionName === 'increment' ? 1 : -1))} style={[s.bar, web && { cursor: 'pointer', userSelect: 'none', touchAction: 'none' }]}>
        <View pointerEvents="none" style={{ flexDirection: 'row', height: 34, gap: 2 }}>{all.map((y) => <View key={y.id} style={[s.clip, { flexGrow: y.secs, flexBasis: 0 }, y === e && { backgroundColor: c.goldWash }]}>{y.secs / total * w > 46 && <Text numberOfLines={1} maxFontSizeMultiplier={1} style={[s.clipText, y === e && { color: c.gold }]}>{y.h.code}</Text>}</View>)}</View>
        <View pointerEvents="none" style={[s.head, { left: Math.max(0, Math.min(w - 2, time / total * w - 1)) }]} />
      </View>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <View style={[s.row, { gap: 4 }]}>{round('Shot before', 'back', () => jump(time - (e.start - base) > 0.8 ? i : i - 1))}{round(going ? 'Pause' : 'Play', going ? 'pause' : 'play', () => setGoing(!going), true)}{round('Next shot', 'next', () => jump(i + 1))}<T style={{ marginLeft: 6, fontVariant: ['tabular-nums'] }}>{clockOf(time)} of {clockOf(total)}</T></View>
        <View style={{ width: 190 }}><Choice label="What to play" options={[[false, 'This scene'], [true, 'Whole film']]} value={film} onChange={setFilm} /></View>
      </View>
      <View style={{ gap: 2, minHeight: 44 }}><T><T kind="strong">{e.h.code}</T>  {sizeAndLens(e.h)}</T>{(e.say || e.h.description) ? <T color={c.muted} numberOfLines={2}>{e.say || e.h.description}</T> : null}</View>
    </View>
  );
}

/** After previs the film goes to a live shoot, to AI, or to both. This only writes down which. */
function Next({ x, p, v }) {
  const { now, all } = p; const ai = v.list.flatMap((b) => b.entries).filter((e, i, l) => e.h.ai && l.findIndex((y) => y.shot === e.shot) === i).length;
  return (
    <View style={s.next}>
      <T kind="h2" accessibilityRole="header">Where does it go from here?</T>
      <View style={{ maxWidth: 380 }}><Choice label="Where it goes from here" options={WAYS} value={now.way} onChange={(way) => all.canEdit && p.act({ way }, 'changing how it\'ll be made')} /></View>
      {now.way === 'live' && <><T>The Schedule and the call sheets take it from here, with the shots just as they are.</T>{x.has('schedule') && <Btn small onPress={() => x.go('schedule', null)}>Open the Schedule</Btn>}</>}
      {now.way === 'mix' && <T>Each frame now says whether it's shot live or made with AI. {ai ? `${many(ai, 'shot')} so far ${ai === 1 ? 'is' : 'are'} for AI.` : 'Pick a frame to change it.'}</T>}
      {(now.way === 'ai' || now.way === 'mix') && <><T>There's no AI video tool in the app yet, so this keeps your plan and makes nothing. AI video services usually charge for every clip.</T><T>An actor's face or voice goes into AI footage only with their written consent.</T></>}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, none: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pen: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' }, ink: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#8a8172' },
  bar: { height: 44, justifyContent: 'center' }, clip: { backgroundColor: c.raised, borderRadius: 3, justifyContent: 'center', paddingHorizontal: 5, overflow: 'hidden' }, clipText: { fontFamily: f.mid, fontSize: 11.5, color: c.muted }, head: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: c.gold },
  round: { width: 44, height: 44, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }, next: { gap: 10, maxWidth: 620, borderTopWidth: 1, borderColor: c.line, paddingTop: 18, marginTop: 6 },
});
