// Floor plans (module 'floor_plans'): one scene from above, with who stands where and where each setup's camera goes, and under it what
// every shot in the scene sees from there. Drag anything to move it. What it's called, how big it is and its moves are in the panel.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as F from '../../../web/src/lib/floorPlan.js';
import { seeShot } from '../../../web/src/lib/previs.js';
import { post } from '../lib/api';
import { scrollBar, useAction, useLayout } from '../lib/hooks';
import { markSize, sameRoom, viewOf } from '../lib/previs';
import { c } from '../theme';
import { Clash, useOpen } from './Plan';
import { Chip, Chips, floorsFor, sceneSpot, TopBar } from './PrevisParts';
import { Frame, Shapes } from './Shapes';
import { Btn, ErrorNote, Loading, T } from './ui';

const web = Platform.OS === 'web';
/** The plan as it's seen right now, with whatever is being dragged already moved. */
export function useFloorView(p) {
  const { now, all, ui } = p; const v = useMemo(() => (all ? viewOf(all.boards, all) : null), [all]);
  return useMemo(() => { if (!now || !v) return null; const live = ui.live ? { ...now, ...F.dragTo(now, F.planOf(now, ui.live.scene), ui.live.key, ui.live, { fine: true }) } : now; return { ...v, live, letters: F.lettersOf(now.cams, all.setups) }; }, [now, v, ui.live, all]);
}
export const partName = (o, list, letters) => (list === 'people' ? o.name || 'Someone' : list === 'cams' ? `Camera ${letters.get(o.id)}` : o.name || F.KINDS[o.kind].name);

export default function FloorPlan({ x }) {
  const p = useOpen(floorsFor(x)); const v = useFloorView(p); const { layout } = useLayout(); const [box, setBox] = useState({ width: 0, height: 0 }); const room = box.width; const { height } = box; const phone = layout === 'compact'; const pad = phone ? 12 : 20; const spot = sceneSpot(x); const { now, all, ui } = p;
  if (!now || !v) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const b = v.of(ui.scene ?? x.kept[spot]); const go = (n) => { x.kept[spot] = n; p.d.look({ scene: n, add: '' }); x.card.show(null); }; const wide = room - pad * 2 - Math.max(0, scrollBar() + 6 - pad);
  if (!all.scenes.length) return <View style={{ padding: pad, gap: 10, maxWidth: 560 }}><T kind="title" accessibilityRole="header">Floor plans</T><T>A floor plan belongs to a scene, so bring the script in first.</T><Btn main onPress={() => x.go('script', null)}>Open Script & Breakdown</Btn></View>;
  return (
    <View key="floors" onLayout={(e) => setBox(e.nativeEvent.layout)} style={{ flex: 1 }}>
      <TopBar list={v.list} at={b.number} onScene={go} p={p} canEdit={all.canEdit} phone={phone} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 6, paddingBottom: 48, gap: 16 }}>
        {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={F.NAMES} own={[]} />}
        {p.saveError && !ui.clash && <View style={s.row}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
        {room > 0 && (F.hasPlan(now, b.number) ? <Plan x={x} p={p} v={v} b={b} wide={wide} tall={height} phone={phone} /> : <Start p={p} b={b} />)}
      </ScrollView>
    </View>
  );
}

function Start({ p, b }) {
  const { now, all } = p; const like = sameRoom(now, all.scenes, b); const others = all.scenes.filter((z) => F.hasPlan(now, z.number)).length; const begin = () => p.act(F.startPlan(now, b), 'starting the plan');
  return (
    <View style={{ gap: 12, maxWidth: 600, paddingTop: 6 }}>
      <T kind="title" accessibilityRole="header">{others ? 'No plan for this scene yet' : 'See the scene before you shoot it'}</T>
      <T>Lay the room out from above, put the actors where they stand, and set down each camera. Every shot then shows what it would see, so you find out what works while it's still easy to change.</T>
      {all.canEdit && (like
        ? <View style={s.row}><Btn main onPress={() => p.act(F.copyRoom(now, like.number, b), 'using the same room')}>Use the room from scene {like.number}</Btn><Btn onPress={begin}>Start from an empty one</Btn></View>
        : <Btn main onPress={begin}>Start this plan</Btn>)}
      <T kind="small">The pictures are worked out from where things stand. No AI makes them.</T>
    </View>
  );
}

const EDGE = 3;   // how much ground shows around the room, in feet
function Plan({ x, p, v, b, wide, tall, phone }) {
  const { now, all, ui } = p; const { canEdit } = all; const plan = F.planOf(v.live, b.number); const { w, d } = plan.room; const side = wide >= 560 ? Math.min(260, Math.max(170, wide * 0.27)) : 0; const size = Math.min(wide - (side && side + 16), 1100, Math.max(300, tall - (phone ? 120 : 180)) * ((w + EDGE * 2) / (d + EDGE * 2))); const k = size / (w + EDGE * 2); const u = markSize(k); const sel = x.card.open?.id ?? '';
  const pick = (key) => x.card.show(key ? { id: key.split('#')[0], kind: 'part' } : null); const onPlan = [...plan.cams.map((o) => [o, 'cams']), ...plan.people.map((o) => [o, 'people']), ...plan.things.filter((o) => o.kind !== 'wall').map((o) => [o, 'things'])];
  return (
    <>
      {canEdit && <Add x={x} p={p} b={b} plan={plan} />}
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 16 }}>
      <Canvas p={p} plan={plan} letters={v.letters} scene={b.number} k={k} u={u} size={size} high={(d + EDGE * 2) * k} sel={sel} canEdit={canEdit} pick={pick} />
      {side > 0 && <Seen x={x} p={p} v={v} b={b} wide={side} sel={sel} beside high={(d + EDGE * 2) * k} />}
      </View>
      <View style={[s.row, { justifyContent: 'space-between' }]}><T kind="small">{w} by {d} feet. {canEdit ? `${phone ? 'Drag anything to move it. Tap' : 'Drag anything to move it, and click'} it to change it.` : ''}</T>{canEdit && <Btn small quiet onPress={() => x.card.show({ id: 'plan', kind: 'plan', number: b.number })}>Room size</Btn>}</View>
      {!side && <Seen x={x} p={p} v={v} b={b} wide={wide} sel={sel} />}
      {onPlan.length > 0 && <View style={{ gap: 8 }}><T kind="small">On this plan</T><Chips>{onPlan.map(([o, list]) => <Chip key={o.id} on={sel === o.id} onPress={() => pick(o.id)}>{partName(o, list, v.letters)}</Chip>)}</Chips></View>}
      {ui.trouble ? <T color={c.bad} accessibilityRole="alert">{ui.trouble}</T> : null}
    </>
  );
}

function Canvas({ p, plan, letters, scene, k, u, size, high, sel, canEdit, pick }) {
  const box = useRef(null); const f0 = useRef({}); f0.current = { plan, k, u, sel, canEdit, pick, scene }; const st = useRef({}).current;
  const pan = useMemo(() => {
    const feet = (e) => ({ x: e.nativeEvent.locationX / f0.current.k - EDGE, y: e.nativeEvent.locationY / f0.current.k - EDGE });
    const end = (land) => { const g = st.key; st.key = ''; const { live } = p.d.get().ui; p.d.look({ live: null }); if (!g) return; if (!st.moved) { if (land && !g.endsWith('~turn')) f0.current.pick(g); return; } if (!land || !live) return; const { now } = p.d.get(); p.act(F.dragTo(now, F.planOf(now, live.scene), g, live), g.endsWith('~turn') ? 'turning it' : 'moving it'); if (!g.endsWith('~turn')) f0.current.pick(g); };
    return PanResponder.create({
      // A finger on something takes hold of it at once. A finger on the empty floor scrolls the page, and a tap there lets go of what's picked.
      onStartShouldSetPanResponder: (e) => { const { plan: q, u: big, sel: on, k: scale } = f0.current; st.at = feet(e); st.key = F.hitAt(q, st.at.x, st.at.y, { u: big, slack: 7 / scale, sel: on }); return Boolean(st.key); },
      onPanResponderGrant: () => { st.moved = false; const part = F.partOf(f0.current.plan, st.key); st.from = st.key.endsWith('~turn') ? st.at : { x: part.at.x, y: part.at.y }; },
      onPanResponderMove: (_e, g) => { if (!f0.current.canEdit || (!st.moved && Math.abs(g.dx) + Math.abs(g.dy) < 4)) return; st.moved = true; p.d.look({ live: { scene: f0.current.scene, key: st.key, x: st.from.x + g.dx / f0.current.k, y: st.from.y + g.dy / f0.current.k } }); },
      onPanResponderRelease: () => end(true), onPanResponderTerminate: () => end(false), onPanResponderTerminationRequest: () => false, onShouldBlockNativeResponder: () => true,
    });
  }, [p.d, st]);   // eslint-disable-line react-hooks/exhaustive-deps
  // With a finger in a browser, the page would scroll while something is being moved.
  useEffect(() => { const el = web ? box.current : null; const still = (e) => { if (st.key) e.preventDefault(); }; el?.addEventListener('touchmove', still, { passive: false }); return () => el?.removeEventListener('touchmove', still); }, [st]);
  const list = useMemo(() => F.fromAbove(plan, { letters, u, sel, knob: canEdit }), [plan, letters, u, sel, canEdit]);
  return <View ref={box} {...pan.panHandlers} accessible accessibilityRole="image" accessibilityLabel={`Floor plan of scene ${scene}, from above. Everything on it is listed below.`} style={[s.canvas, { width: size, height: high }, web && { cursor: canEdit ? 'grab' : 'default', userSelect: 'none' }]}><Shapes list={list} box={[-EDGE, -EDGE, plan.room.w + EDGE * 2, plan.room.d + EDGE * 2]} line={0.1} /></View>;
}

/** The scene's shots as they're cut, each as its camera sees it. */
function Seen({ x, p, v, b, wide, sel, beside, high }) {
  const { all } = p; const night = v.night(b.number); const order = v.order(b.number); const across = Math.max(2, Math.floor(wide / 210)); const w = beside ? wide - 14 : Math.min(230, (wide - 10 * (across - 1)) / across); const List = beside ? ScrollView : View; const cam = F.planOf(v.live, b.number).cams.find((o) => o.id === sel); const seen = new Set(); const shots = b.entries.filter((e) => !seen.has(e.shot) && seen.add(e.shot)).map((e) => e.h);
  if (!shots.length) return <View style={{ gap: 6, maxWidth: 520 }}><T kind="h2">No shots in this scene yet</T><T>Set down a camera, then list the shots you'll get from it.</T>{x.has('shots') && <Btn small onPress={() => x.go('shots', null)}>Open the Shot List</Btn>}</View>;
  return (
    <View style={[{ gap: 8 }, beside && { width: wide, height: high }]}>
      <T kind="h2">What each camera sees</T>
      <List {...(beside ? { style: { flex: 1 }, contentContainerStyle: { gap: 12, paddingBottom: 8 } } : { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } })}>
        {shots.map((h) => {
          const got = seeShot(v.live, h, { order, night, scene: b }); const on = cam && got?.cam.id === cam.id;
          return (
            <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.code}, ${[h.size, h.lens, h.description].filter(Boolean).join(', ')}. ${got ? `Camera ${v.letters.get(got.cam.id)}` : `Setup ${h.setup.letter} isn't on the plan`}`} accessibilityState={{ selected: Boolean(on) }} onPress={() => (got ? x.card.show({ id: got.cam.id, kind: 'part', shot: h.id }) : all.canEdit ? placeCam(x, p, b, h.setup, h.cameras[0]) : null)} style={{ width: w, gap: 4 }}>
              <Frame shapes={got?.shapes} style={on && { borderColor: c.gold }}>{!got && <View style={s.none}><T kind="small" color="#665e4e" style={{ textAlign: 'center' }}>{all.canEdit ? `Tap to put setup ${h.setup.letter}'s camera down` : `Setup ${h.setup.letter} isn't on the plan`}</T></View>}</Frame>
              <T kind="small" numberOfLines={1}><T kind="strong" color={on ? c.gold : undefined}>{h.code}</T>  {[h.size, h.lens].filter(Boolean).join(', ')}</T>
            </Pressable>
          );
        })}
      </List>
      {x.has('boards') && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.go('boards', null)}>Open the storyboard</Btn>}
    </View>
  );
}
function placeCam(x, p, b, setup, letter = 'A') { const { now } = p.d.get(); const cam = F.newCam(now, b.number, setup.id, letter); p.act({ cams: [...now.cams, cam] }, `putting down camera ${setup.letter}`); x.card.show({ id: cam.id, kind: 'part' }); }

const GROUPS = [['person', 'Person'], ['camera', 'Camera'], ['thing', 'Furniture and set']];
function Add({ x, p, b, plan }) {
  const { now, all, ui } = p; const a = useAction(); const flip = (id) => p.d.look({ add: ui.add === id ? '' : id }); const mid = { x: F.snap(plan.room.w / 2), y: F.snap(plan.room.d / 2) }; const here = new Set(plan.people.map((q) => q.name));
  const person = (name) => { const id = F.newId('p'); const n = plan.people.length; p.act({ people: [...now.people, { id, scene: b.number, name, x: mid.x + (n % 3) * 2 - 2, y: mid.y + 2, r: 180, sits: false, moves: [] }] }, `adding ${name || 'someone'}`); x.card.show({ id, kind: 'part' }); };
  const thing = (kind) => { const id = F.newId('t'); const z = F.KINDS[kind]; p.act({ things: [...now.things, { id, scene: b.number, kind, ...mid, r: 0, w: z.w, d: z.d, name: '' }] }, `adding a ${z.name.toLowerCase()}`); x.card.show({ id, kind: 'part' }); };
  const setups = all.setups.filter((z) => z.scene_number === b.number); const free = setups.flatMap((z) => [...new Set(z.shots.flatMap((h) => h.cameras).concat('A'))].sort().filter((l) => !plan.cams.some((o) => o.setup === z.id && o.letter === l)).map((l) => [z, l]));
  // A setup made here is the same kind the Shot List makes: next free letter, on the day this scene's other setups are on.
  const fresh = () => a.run(async () => { await p.d.save(); const r = await post(`/api/projects/${x.project.id}/setups`, { dayId: setups[0]?.day_id ?? null, sceneNumber: b.number }); await p.d.reload(); placeCam(x, p, b, { id: r.id, letter: r.letter }); });
  return (
    <View style={{ gap: 10 }}>
      <View style={s.row}><T kind="small">Add</T>{GROUPS.map(([id, label]) => <Chip key={id} on={ui.add === id} aria-expanded={ui.add === id} onPress={() => flip(id)}>{label}</Chip>)}</View>
      {ui.add === 'person' && <Chips style={s.tray}>{b.cast.filter((n) => !here.has(n)).map((n) => <Chip key={n} onPress={() => person(n)}>{n}</Chip>)}<Chip onPress={() => person('')}>Someone else</Chip></Chips>}
      {ui.add === 'thing' && <Chips style={s.tray}>{Object.entries(F.KINDS).map(([kind, z]) => <Chip key={kind} onPress={() => thing(kind)}>{z.name}</Chip>)}</Chips>}
      {ui.add === 'camera' && <Chips style={s.tray}>{free.map(([z, l]) => <Chip key={`${z.id}${l}`} onPress={() => placeCam(x, p, b, z, l)}>{`Setup ${z.letter}${l === 'A' ? '' : `, camera ${l}`}${z.description ? `: ${z.description}` : ''}`}</Chip>)}<Chip disabled={a.busy} onPress={fresh}>A new setup</Chip></Chips>}
      <ErrorNote error={a.error} />
    </View>
  );
}

const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, tray: { padding: 10, borderRadius: 6, backgroundColor: c.head }, canvas: { borderRadius: 4, overflow: 'hidden', backgroundColor: c.desk, alignSelf: 'flex-start' }, none: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', padding: 14 } });
