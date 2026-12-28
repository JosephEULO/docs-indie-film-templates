// The production report: what really happened, next to what the call sheet planned. It saves as it's filled in, until a producer locks it.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { post } from '../lib/api';
import { clock, PEOPLE_STATE, SCENE_STATE } from '../lib/calls';
import { useAction, useDraft } from '../lib/hooks';
import { beforeLine, slateRows } from '../lib/paper';
import { pagesOf } from '../lib/scenes';
import { c } from '../theme';
import { Ask } from './DayExtras';
import { Check, Pick, TimeField } from './forms';
import { Btn, Choice, ErrorNote, Fact, Field, Loading, T } from './ui';

export default function DayReport({ x, id, d }) {
  const { all, now: n, error } = useDraft(d); const a = useAction(); const [ask, setAsk] = useState(false); const [reason, setReason] = useState('');
  if (!all || !n) return error ? <ErrorNote error={error} /> : <Loading />;
  const { planned: p } = all; const locked = all.report.status === 'locked'; const off = locked || !x.canEdit; const set = (v) => d.change(v); const row = (k, i, v) => set({ [k]: n[k].map((z, j) => (j === i ? { ...z, ...v } : z)) });
  const time = (label, k) => <TimeField label={label} value={n[k]} near={p.general} clearable disabled={off} onChange={(v) => set({ [k]: v })} />; const digits = (v) => (v.replace(/\D/g, '') === '' ? null : Number(v.replace(/\D/g, '')));
  const lock = (path, body) => a.run(async () => { await d.save(); if (d.get().saveError) throw d.get().saveError; d.replace(await post(`/api/callsheets/${id}/report/${path}`, body)); setAsk(false); setReason(''); }); const pages = n.pagesShot;
  return (
    <View>
      <T kind="small">{locked ? 'This report is locked, so nothing in it can change.' : 'The plan comes from the call sheet and the Shot List. Fill in what really happened.'}</T>
      {time(`First shot, planned ${clock(p.shooting)}`, 'firstShot')}
      {n.meals.map((m, i) => <View key={i} style={s.two}>{[['start', 'starts'], ['end', 'ends']].map(([k, w]) => <TimeField key={k} label={`Meal${n.meals.length > 1 ? ` ${i + 1}` : ''} ${w}`} value={m[k]} near={p.general} clearable disabled={off} onChange={(v) => row('meals', i, { [k]: v })} style={{ flex: 1, minWidth: 0 }} />)}</View>)}
      {!off && <View style={[s.two, { marginTop: 8 }]}>{n.meals.length < 3 && <Btn small onPress={() => set({ meals: [...n.meals, { start: null, end: null }] })}>Add a meal</Btn>}{n.meals.length > 0 && <Btn small quiet onPress={() => set({ meals: n.meals.slice(0, -1) })}>Remove the last meal</Btn>}</View>}
      {time(`Camera wrap, planned ${clock(p.wrap)}`, 'cameraWrap')}{time('Last person out', 'lastOut')}

      {p.slate?.takes > 0 && <><T kind="h2" accessibilityRole="header" style={s.part}>From the slate</T>{slateRows(p.slate).map(([k, v]) => <Fact key={k} k={k} v={v} />)}</>}{p.before?.days > 0 && <T kind="small" style={{ marginTop: 10 }}>Before today: {beforeLine(p.before)}</T>}

      <T kind="h2" accessibilityRole="header" style={s.part}>Scenes</T>
      {n.scenes.map((z, i) => <View key={z.number} style={s.block}><T kind="strong">Scene {z.number}</T><T kind="small">{p.scenes.find((y) => y.number === z.number)?.heading}</T><Pick label={`Scene ${z.number}, how it went`} bare value={z.status} options={SCENE_STATE} disabled={off} onChange={(status) => row('scenes', i, { status })} style={{ marginTop: 8 }} /><Field bare label={`Scene ${z.number}, note`} placeholder="Note" value={z.note} maxLength={200} editable={!off} onChangeText={(note) => row('scenes', i, { note })} style={{ marginTop: 6 }} /></View>)}
      {!n.scenes.length && <T kind="small">There are no scenes on this day's schedule or Shot List.</T>}
      <View style={s.two}><Field label={`Pages shot, planned ${pagesOf(p.plannedEighths)}`} value={pages == null ? '' : String(Math.floor(pages / 8))} placeholder="0" keyboardType="number-pad" maxLength={3} editable={!off} onChangeText={(v) => { const w = digits(v); set({ pagesShot: w === null && !((pages ?? 0) % 8) ? null : (w ?? 0) * 8 + ((pages ?? 0) % 8) }); }} style={{ flex: 1.4, minWidth: 0 }} /><Pick label="And eighths" value={(pages ?? 0) % 8} options={[0, 1, 2, 3, 4, 5, 6, 7].map((e) => [e, `${e}/8`])} disabled={off} onChange={(e) => set({ pagesShot: Math.floor((pages ?? 0) / 8) * 8 + e })} style={{ flex: 1, minWidth: 0 }} /></View>
      <Field label={`Setups completed, planned ${p.setups.length}`} hint={`${p.shotsDone} of ${p.shotsPlanned} shots are ticked done on the Shot List.`} value={n.setupsCompleted == null ? '' : String(n.setupsCompleted)} keyboardType="number-pad" maxLength={3} editable={!off} onChangeText={(v) => set({ setupsCompleted: digits(v) })} />

      <T kind="h2" accessibilityRole="header" style={s.part}>Cast and crew</T>
      {n.people.map((z, i) => <View key={z.id || i} style={s.block}><T kind="strong" style={{ marginBottom: 6 }}>{z.name}</T><View pointerEvents={off ? 'none' : 'auto'} style={off && { opacity: 0.6 }}><Choice label={`${z.name}, attendance`} options={PEOPLE_STATE} value={z.status} onChange={(status) => row('people', i, { status })} /></View><Field bare label={`${z.name}, note`} placeholder="Note" value={z.note} maxLength={200} editable={!off} onChangeText={(note) => row('people', i, { note })} style={{ marginTop: 6 }} /></View>)}
      {!n.people.length && <T kind="small">No signed cast or crew on this sheet.</T>}

      <T kind="h2" accessibilityRole="header" style={s.part}>Incidents and notes</T>
      <Check label="Someone was hurt today" on={n.injury} disabled={off} onChange={(injury) => set({ injury })} />
      <Field label="What happened, who was involved, what was done" multiline value={n.incidents} maxLength={3000} editable={!off} onChangeText={(incidents) => set({ incidents })} /><Field label="Notes on the day" multiline value={n.notes} maxLength={3000} editable={!off} onChangeText={(notes) => set({ notes })} />
      {x.isProducer && !locked && !ask && <Btn main style={{ marginTop: 20 }} onPress={() => setAsk(true)}>Lock the report</Btn>}
      {ask && <Ask title="Lock this report?" yes="Lock it" no="Not yet" busy={a.busy} onNo={() => setAsk(false)} onYes={() => lock('lock')}><T>Once it's locked it can't be changed. A producer can unlock it, with a reason that stays with the report.</T></Ask>}
      {x.isProducer && locked && <View style={{ marginTop: 16 }}><Field label="To change it, say why" value={reason} maxLength={300} placeholder="Meal times were wrong" onChangeText={setReason} /><Btn small style={{ marginTop: 8 }} disabled={a.busy || reason.trim().length < 3} onPress={() => lock('unlock', { reason: reason.trim() })}>Unlock the report</Btn></View>}
      <ErrorNote error={a.error} />
    </View>
  );
}
const s = StyleSheet.create({ two: { flexDirection: 'row', gap: 10 }, part: { marginTop: 26 }, block: { padding: 10, marginTop: 8, borderWidth: 1, borderColor: c.line, borderRadius: 6 } });
