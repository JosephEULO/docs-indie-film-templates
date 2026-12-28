// The panel beside a floor plan: one person, camera or piece of the set, or the size of the room. Everything a drag does can be done here
// with buttons too.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as F from '../../../web/src/lib/floorPlan.js';
import { seeShot } from '../../../web/src/lib/previs.js';
import { c } from '../theme';
import { Pick } from './forms';
import { partName, useFloorView } from './FloorPlan';
import { Chip, Chips, Stepper, useFloorsBeside } from './PrevisParts';
import { Frame } from './Shapes';
import { Btn, Choice, Field, Loading, T } from './ui';

export const floorTitle = (o) => (o.kind === 'plan' ? 'Room size' : 'On the plan');
export default function FloorCard({ x, open }) {
  const p = useFloorsBeside(x); const v = useFloorView(p); if (!p.now || !v) return <Loading />; if (open.kind === 'plan') return <Room x={x} p={p} v={v} n={open.number} />;
  const o = [...v.live.people, ...v.live.cams, ...v.live.things].find((q) => q.id === open.id); if (!o) return <T>That isn't on the plan any more.</T>;
  const b = v.list.find((q) => q.number === o.scene) ?? v.of(o.scene); const plan = F.planOf(v.live, o.scene); const { list } = F.partOf(plan, o.id); const set = (more, say) => p.act(F.setPart(p.d.get().now, o.id, more), say); const q = { x, p, v, b, plan, o, set, canEdit: p.all.canEdit, start: open.shot };
  return (
    <View style={{ gap: 18 }}>
      {list === 'cams' ? <Cam {...q} /> : list === 'people' ? <Person {...q} /> : <Thing {...q} />}
      {q.canEdit && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { p.act(F.takeOut(p.d.get().now, o.id), `taking out ${partName(o, list, v.letters)}`); x.card.show(null); }}>Take it off the plan</Btn>}
    </View>
  );
}

const STEPS = [['Left', -0.5, 0], ['Up', 0, -0.5], ['Down', 0, 0.5], ['Right', 0.5, 0]];
/** Moves and turns something by small, even steps, for a keyboard, a screen reader, or a finger that's too big. */
function Nudge({ at, on, turn = 15 }) {
  return (
    <View style={{ gap: 8 }}><T kind="small">Move it half a foot, or turn it</T>
      <View style={s.row}>{STEPS.map(([name, dx, dy]) => <Btn key={name} small onPress={() => on({ x: at.x + dx, y: at.y + dy }, 'moving it')}>{name}</Btn>)}</View>
      <View style={s.row}><Btn small onPress={() => on({ r: (at.r + 360 - turn) % 360, at: '' }, 'turning it')}>Turn left</Btn><Btn small onPress={() => on({ r: (at.r + turn) % 360, at: '' }, 'turning it')}>Turn right</Btn></View></View>
  );
}
const ahead = (o, n) => ({ x: F.snap(o.x + Math.sin(o.r * Math.PI / 180) * n), y: F.snap(o.y - Math.cos(o.r * Math.PI / 180) * n), r: Math.round(o.r) % 360 });
const shotsOf = (b, only) => { const seen = new Set(); return b.entries.map((e) => e.h).filter((h) => !seen.has(h.id) && seen.add(h.id) && (!only || h.setup.id === only)).map((h) => [h.id, `${h.code}${h.size ? `, ${h.size}` : ''}`]); };

function Cam({ x, p, v, b, plan, o, set, canEdit, start }) {
  const setup = p.all.setups.find((z) => z.id === o.setup); const shots = b.entries.filter((e, i) => e.h.setup.id === o.setup && e.h.cameras.includes(o.letter) && b.entries.findIndex((y) => y.shot === e.shot) === i).map((e) => e.h); const [at, setAt] = useState(start ?? ''); useEffect(() => { if (start) setAt(start); }, [start]); const h = shots.find((y) => y.id === at) ?? shots[0];
  const got = h && seeShot(v.live, h, { order: v.order(b.number), night: v.night(b.number), scene: b, letter: o.letter }); const plain = !h && F.seenBy(plan, o, { size: 'MS' }, { night: v.night(b.number), inside: F.isInside(b) }); const aim = got && F.aimOf(got.plan, got.cam, h); const really = got && F.reallyIs(got.plan, got.cam, h);
  const inOther = p.all.setups.filter((z) => z.scene_number === o.scene);
  return (
    <>
      <View style={{ gap: 8 }}><T kind="h2">{setup ? `Setup ${setup.letter}${v.letters.get(o.id) === setup.letter && o.letter === 'A' ? '' : `, camera ${o.letter}`}` : 'A camera with no setup'}</T>{setup?.description ? <T>{setup.description}{setup.rig ? `. ${setup.rig}` : ''}</T> : null}
        <Frame shapes={got?.shapes ?? plain} label={h ? `What ${h.code} sees` : 'What this camera sees'} />
        {shots.length > 1 && <Chips>{shots.map((y) => <Chip key={y.id} on={y.id === h?.id} onPress={() => setAt(y.id)}>{y.code}</Chip>)}</Chips>}
        {h && <T kind="small">{[h.size, h.lens || `about a ${aim?.mm ?? 35}mm lens from here`, h.movement].filter(Boolean).join(', ')}</T>}
        {really ? <T color="#f2b66a">A {h.lens} from here looks more like {/^[AEIO]|^M[SW]|^MCU/.test(really) ? 'an' : 'a'} {really} than {/^[AEIO]|^M/.test(h.size) ? 'an' : 'a'} {h.size}. Move the camera, or change the lens.</T> : null}</View>
      {canEdit && !setup && <Pick label="Which setup is it?" value="" options={inOther.map((z) => [z.id, `Setup ${z.letter}${z.description ? `: ${z.description}` : ''}`])} onChange={(id) => set({ setup: id }, 'changing its setup')} style={{ marginTop: 0 }} />}
      {canEdit && (
        <>
          <Pick label="It points at" value={o.at} options={[['', 'Where it\'s turned'], ...(plan.people.length > 1 ? [['all', 'Everyone']] : []), ...plan.people.map((q) => [q.id, q.name || 'Someone']), ...plan.things.filter((q) => q.kind !== 'wall').map((q) => [q.id, q.name || F.KINDS[q.kind].name])]} onChange={(id) => set({ at: id, r: Math.round(F.facing(plan, o)) % 360 }, 'pointing the camera')} style={{ marginTop: 0 }} />
          <Stepper label="Height off the floor" shown={`${o.high} feet`} less="Lower" more="Higher" onStep={(by) => set({ high: Math.max(0.5, Math.min(40, o.high + by * 0.5)) }, 'changing its height')} />
          <Nudge at={{ ...o, r: Math.round(F.facing(plan, o)) }} on={set} turn={5} />
          <Moves label="Camera move" list={o.move ? [o.move] : []} most={1} shots={shotsOf(b, o.setup)} add={() => set({ move: { ...ahead({ ...o, r: F.facing(plan, o) }, 3), shot: h?.id ?? '' } }, 'adding a camera move')} on={(_i, m) => set({ move: m }, 'changing the camera move')} off={() => set({ move: null }, 'taking out the camera move')} />
        </>)}
      {setup && x.has('shots') && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.go('shots', { setup: setup.id, letter: setup.letter })}>Open setup {setup.letter} in the Shot List</Btn>}
    </>
  );
}

function Person({ p, b, o, set, canEdit }) {
  const name = (t) => p.d.change((n) => F.setPart(n, o.id, { name: t }));
  if (!canEdit) return <T kind="h2">{o.name || 'Someone'}</T>;
  return (
    <>
      <View><Field label="Who" value={o.name} maxLength={F.LIMITS.name} placeholder="A name, or what they do" onChangeText={name} style={{ marginTop: 0 }} />
        <View style={{ marginTop: 12 }}><Choice label="Standing or sitting" options={[[false, 'Standing'], [true, 'Sitting']]} value={o.sits} onChange={(sits) => set({ sits }, sits ? 'sitting them down' : 'standing them up')} /></View></View>
      <Nudge at={o} on={({ at: _at, ...m }, say) => set(m, say)} />
      <Moves label="Where they go" list={o.moves} most={F.LIMITS.moves} shots={shotsOf(b)} add={() => set((q) => ({ moves: [...q.moves, { ...ahead(q.moves.at(-1) ?? q, 4), shot: q.moves.at(-1)?.shot || shotsOf(b)[0]?.[0] || '' }] }), 'adding a move')} on={(i, m) => set((q) => ({ moves: q.moves.map((y, n) => (n === i ? m : y)) }), 'changing a move')} off={(i) => set((q) => ({ moves: q.moves.filter((_, n) => n !== i) }), 'taking out a move')} />
    </>
  );
}
/** Each move belongs to a shot, and ends where its arrow does. Drag the end on the plan. */
function Moves({ label, list, most, shots, add, on, off }) {
  return (
    <View style={{ gap: 10 }}>
      <T kind="strong">{label}</T>
      {!list.length && <T kind="small">{most === 1 ? 'The camera stays where it is.' : 'They stay where they are.'}</T>}
      {list.map((m, i) => <View key={i} style={{ gap: 6 }}><Pick label={`${list.length > 1 ? `Move ${i + 1}` : 'It'} happens during`} value={shots.some(([id]) => id === m.shot) ? m.shot : shots[0]?.[0] ?? ''} options={shots} empty="No shots yet" onChange={(shot) => on(i, { ...m, shot })} style={{ marginTop: 0 }} /><Btn small quiet style={{ marginLeft: -12 }} onPress={() => off(i)}>Take this move out</Btn></View>)}
      {list.length > 0 && <T kind="small">Drag the end of the arrow to where it stops.</T>}
      {list.length < most && <Btn small onPress={add}>{list.length ? 'Add another move' : 'Add a move'}</Btn>}
    </View>
  );
}

function Thing({ p, o, set, canEdit }) {
  const k = F.KINDS[o.kind]; const grow = (key, lo) => (by) => set({ [key]: Math.max(lo, Math.min(F.LIMITS.room, Math.round((o[key] + by * 0.5) * 2) / 2)) }, 'changing its size'); if (!canEdit) return <T kind="h2">{o.name || k.name}</T>;
  return (
    <>
      <View><T kind="h2">{k.name}</T><Field label="Name on the plan" value={o.name} maxLength={F.LIMITS.name} placeholder={k.name} onChangeText={(t) => p.d.change((n) => F.setPart(n, o.id, { name: t }))} /></View>
      <View style={{ flexDirection: 'row', gap: 10 }}><Stepper label="Width" less="Narrower" more="Wider" shown={`${o.w} ft`} onStep={grow('w', 0.5)} style={{ flex: 1 }} />{!['wall', 'door', 'window'].includes(o.kind) && <Stepper label="Depth" less="Less deep" more="Deeper" shown={`${o.d} ft`} onStep={grow('d', 0.5)} style={{ flex: 1 }} />}</View>
      <Nudge at={o} on={({ at: _at, ...m }, say) => set(m, say)} />
      <Btn small onPress={() => { const { now } = p.d.get(); p.act({ things: [...now.things, { ...o, id: F.newId('t'), x: o.x + 2, y: o.y + 2 }] }, 'making another'); }}>Make another like it</Btn>
    </>
  );
}

function Room({ x, p, v, n }) {
  const { now, all } = p; const r = F.roomOf(now, n); const [sure, setSure] = useState(false); const grow = (key) => (by) => { const to = Math.max(6, Math.min(F.LIMITS.room, r[key] + by * 2)); const q = F.planOf(now, n); const was = r[key];
    // The far walls go with the room, and a wall that ran the whole way still does.
    const things = now.things.map((t) => { if (t.scene !== n || !['wall', 'door', 'window'].includes(t.kind)) return t; const along = t.r % 180 === (key === 'w' ? 0 : 90); const axis = key === 'w' ? 'x' : 'y'; if (t.kind === 'wall' && along && Math.abs(t.w - was) < 0.1) return { ...t, w: to, [axis]: to / 2 }; return Math.abs(t[axis] - was) < 0.6 ? { ...t, [axis]: to } : t; });
    if (q) p.act({ rooms: now.rooms.map((y) => (y.id === n ? { ...y, [key]: to } : y)), things }, 'changing the room\'s size'); };
  return (
    <View style={{ gap: 18 }}>
      <T>How much ground the plan covers. Pace it out when you scout, or guess for now.</T>
      <View style={{ flexDirection: 'row', gap: 10 }}><Stepper label="Across" less="Narrower" more="Wider" shown={`${r.w} ft`} onStep={grow('w')} style={{ flex: 1 }} /><Stepper label="Deep" less="Less deep" more="Deeper" shown={`${r.d} ft`} onStep={grow('d')} style={{ flex: 1 }} /></View>
      {all.canEdit && (sure ? <View style={{ gap: 10 }}><T>Clear everything on scene {n}'s plan? Undo brings it back while you're here.</T><View style={s.row}><Btn small onPress={() => { p.act(F.clearPlan(now, n), 'clearing the plan'); x.card.show(null); }}>Yes, clear it</Btn><Btn small quiet onPress={() => setSure(false)}>Keep it</Btn></View></View> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setSure(true)}>Clear this plan</Btn>)}
      {v.list.length > 1 && <T kind="small" color={c.muted}>Another scene in the same place can start from this room.</T>}
    </View>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
