// The panel beside the schedule: one scene and the day it's on, or one shoot day.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { moveDay, moveScene, namesIn, placeOf } from '../../../web/src/lib/shootPlan.js';
import { post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { dateOf, lengthOf } from '../lib/shoot';
import { c } from '../theme';
import { DayField, Pick } from './forms';
import { useBoardOf, useShootBeside } from './Stripboard';
import { Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

export const shootTitle = (o) => (o.kind === 'day' ? 'Shoot day' : `Scene ${o.number}`);
export default function ShootCard({ x, open }) {
  const p = useShootBeside(x); const b = useBoardOf(p); if (!b) return <Loading />;
  if (open.kind === 'day') { const d = b.days.find((y) => y.id === open.id); return d ? <OneDay x={x} p={p} b={b} d={d} /> : <T kind="small">That day isn't on the schedule any more.</T>; }
  const z = p.all.scenes.find((y) => y.id === open.id); return z ? <OneScene x={x} p={p} b={b} z={z} /> : <T kind="small">That scene isn't in this draft.</T>;
}
const LIGHT = { day: 'Day', night: 'Night', dawn: 'Dawn', dusk: 'Dusk' };

function OneScene({ x, p, b, z }) {
  const { now, all } = p; const d = b.dayWith(z.number); const at = d ? d.scenes.indexOf(z.number) : -1; const i = d ? d.n - 1 : -1; const move = (to, n) => p.act({ days: moveScene(now.days, z.number, to, n) }, `moving scene ${z.number}`);
  const up = () => (at > 0 ? move(d.id, at - 1) : move(now.days[i - 1].id)); const down = () => (at < d.scenes.length - 1 ? move(d.id, at + 2) : move(now.days[i + 1].id, 0));
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}><View style={{ height: 8, borderRadius: 2, backgroundColor: b.tint(z), marginBottom: 6 }} /><T kind="h2">{z.heading}</T>{z.summary ? <T>{z.summary}</T> : null}</View>
      <View><Fact k="Length" v={lengthOf(z.eighths)} /><Fact k="Place" v={placeOf(z)} /><Fact k="Light" v={LIGHT[b.light.get(z)]} /><Fact k="Cast" v={z.cast.join(', ')} /></View>
      {all.canEdit ? (
        <View style={{ gap: 10 }}>
          <Pick label="Shoot it on" value={d?.id ?? ''} options={[...b.days.map((y) => [y.id, `Day ${y.n}, ${y.date ? dateOf(y.date) : 'no date yet'}`]), ['', 'Not on the schedule']]} onChange={(id) => move(id || null)} style={{ marginTop: 0 }} />
          {d && <View style={s.row}><Btn small disabled={i === 0 && at === 0} onPress={up}>Earlier</Btn><Btn small disabled={i === now.days.length - 1 && at === d.scenes.length - 1} onPress={down}>Later</Btn></View>}
        </View>) : <T>{d ? `Day ${d.n}, ${dateOf(d.date)}` : 'Not on the schedule yet.'}</T>}
      {x.has('script') && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.go('script', { id: z.id, number: z.number })}>What this scene needs</Btn>}
    </View>
  );
}

function OneDay({ x, p, b, d }) {
  const { now, all } = p; const a = useAction(); const router = useRouter(); const [made, setMade] = useState(null); const watch = b.watch.get(d.id); const i = d.n - 1; const set = (more) => (n) => ({ days: n.days.map((y) => (y.id === d.id ? { ...y, ...more } : y)) });
  const sheet = made ?? all.sheets.find((q) => q.day_number === d.n || (d.date && q.shoot_date === d.date))?.id; const places = [...new Set(d.list.map(placeOf))]; const openSheet = (id) => router.push(`${x.to('calls')}?day=${id}`);
  const make = () => a.run(async () => { await p.d.save(); const r = await post(`/api/projects/${x.project.id}/schedule/sheet`, { day: d.id }); setMade(r.id); openSheet(r.id); });
  return (
    <View style={{ gap: 16 }}>
      <View><T kind="h2">Day {d.n} of {b.days.length}</T><T>{dateOf(d.date)}</T></View>
      {watch.map((w) => <T key={w} color="#f2b66a">{w}.</T>)}
      <View><Fact k="Length" v={d.list.length ? lengthOf(d.eighths) : ''} /><Fact k={d.list.length === 1 ? 'Scene' : 'Scenes'} v={d.list.map((z) => z.number).join(', ')} /><Fact k={places.length > 1 ? 'Places' : 'Place'} v={places.join(', ')} /><Fact k="Cast" v={namesIn(d.list).join(', ')} /></View>
      {all.canEdit && <DayField label="Date" clearable value={d.date} onChange={(date) => p.act(set({ date })(now), `changing day ${d.n}'s date`)} style={{ marginTop: 0 }} />}
      {all.canEdit ? <Field label="Note" multiline maxLength={300} value={d.note} placeholder="High tide is at 2, so shoot the dock first" onChangeText={(note) => p.d.change(set({ note }))} style={{ marginTop: 0 }} /> : d.note ? <T>{d.note}</T> : null}
      {all.callsOn && d.list.length > 0 && (sheet
        ? <View style={{ gap: 6 }}><Btn onPress={() => openSheet(sheet)}>Open its call sheet</Btn><T kind="small">Moving scenes here doesn't change a call sheet you've already made.</T></View>
        : all.canEdit && <View style={{ gap: 6 }}><Btn main disabled={a.busy} onPress={make}>Make its call sheet</Btn><T kind="small">It starts as a draft with this day's scenes on it. Nobody is sent anything.</T></View>)}
      <ErrorNote error={a.error} />
      {all.canEdit && (
        <View style={s.foot}>
          <View style={s.row}><Btn small disabled={i === 0} onPress={() => p.act({ days: moveDay(now.days, d.id, -1) }, `moving day ${d.n}`)}>Shoot it earlier</Btn><Btn small disabled={i === now.days.length - 1} onPress={() => p.act({ days: moveDay(now.days, d.id, 1) }, `moving day ${d.n}`)}>Shoot it later</Btn></View>
          <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { p.act({ days: now.days.filter((y) => y.id !== d.id) }, `taking out day ${d.n}`); x.card.show(null); }}>Take this day out</Btn>
        </View>)}
    </View>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, foot: { gap: 10, borderTopWidth: 1, borderTopColor: c.soft, paddingTop: 14 } });
