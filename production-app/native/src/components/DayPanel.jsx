// What fills in a shoot day, in five steps: the times and schedule, the places and notes, the people, the layout, then sending it out.
// While the production report is up, this is where what really happened goes.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { placeLine } from '../../../web/src/lib/studioList.js';
import { get } from '../lib/api';
import { castCall, clock, crewCall, deptsOf, inOrder, many, moved, nextTime, NOTE_DEPTS, SECTION_LABELS, SECTIONS, STEPS } from '../lib/calls';
import { dayOf } from '../lib/day';
import { useDraft, useLoad } from '../lib/hooks';
import { c, f } from '../theme';
import { Templates, Weather } from './DayExtras';
import { DetailsPlus, HospitalPlus, LayoutPlus, LocationPlus, PeoplePlus, RowPlus, WherePlus } from './DayPlus';
import DayReport from './DayReport';
import DaySend from './DaySend';
import DaySendPlus from './DaySendPlus';
import { DayField, Pick, TimeField } from './forms';
import { Icon } from './icons';
import { Btn, Fact, Field, Loading, T } from './ui';

export default function DayPanel({ x, open }) {
  const d = dayOf(x.kept, open.id); const s1 = useDraft(d.sheet); const { all, now, ui } = s1; if (!all || !now) return <Loading />;
  if (ui.view === 'report' && all.reportOn) return <DayReport x={x} id={open.id} d={d.report} />;
  const plus = Boolean(now.data.more); const z = { x, id: open.id, plus, d: d.sheet, all, data: now.data, now, set: (p) => d.sheet.change((n) => ({ data: { ...n.data, ...p } })), take: (p) => d.sheet.take((n) => ({ data: { ...n.data, ...p } })) };
  const Send = plus && x.canEdit ? DaySendPlus : DaySend; if (!x.canEdit) return <Send {...z} />;
  const at = ui.step ?? 0; const Step = [Details, Where, People, Layout, Send][at]; const go = (step) => d.sheet.look({ step });
  return (
    <View>
      <View accessibilityRole="tablist" style={s.steps}>{STEPS.map((l, i) => <Pressable key={l} accessibilityRole="tab" accessibilityLabel={`Step ${i + 1}, ${l}`} aria-selected={at === i} accessibilityState={{ selected: at === i }} onPress={() => go(i)} style={({ hovered }) => [s.step, hovered && { backgroundColor: c.raised }, at === i && { borderBottomColor: c.gold }]}><Text style={[s.stepNo, at === i && { color: c.gold }]}>{i + 1}</Text></Pressable>)}</View>
      <T kind="h2" accessibilityRole="header" style={{ marginTop: 14 }}>{STEPS[at]}</T>
      <Step key={at} {...z} />
      {at < 4 && <Btn style={{ marginTop: 26 }} onPress={() => go(at + 1)}>Next: {STEPS[at + 1].toLowerCase()}</Btn>}
    </View>
  );
}

function Details(q) {
  const { d, now, data, set, all, plus } = q;
  const rows = data.schedule; const row = (i, p) => set({ schedule: rows.map((r, j) => (j === i ? { ...r, ...p } : r)) }); const add = (p, more = 0) => set({ schedule: [...rows, { time: nextTime(data, more), scene: '', text: '', setups: '', meal: false, ...p }] });
  const time = (k, label, near) => <TimeField label={label} value={data[k]} near={near} onChange={(v) => v != null && set({ [k]: v })} />;
  return (
    <View>
      <View style={s.two}><DayField label="Shoot date" value={now.date} onChange={(date) => d.change({ date })} style={s.grow} /><Field label="Shoot days in all" value={now.totalDays} onChangeText={(v) => d.change({ totalDays: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={3} style={{ width: 118 }} /></View>
      {time('general', 'General crew call')}<View style={[s.two, s.wrap]}><View style={s.roomy}>{time('shooting', 'First shot', data.general)}</View><View style={s.roomy}>{time('wrap', 'Estimated wrap', data.general)}</View></View>
      <Field label="Banner, for a safety note or a reminder" value={data.banner} maxLength={400} onChangeText={(banner) => set({ banner })} placeholder="Closed set. No guests." />
      {plus && <DetailsPlus {...q} />}
      <T kind="h2" accessibilityRole="header" style={s.part}>Schedule</T>
      {!rows.length && <T kind="small">{all.setups.length ? `Until you write one, the sheet lists the day's ${many(all.setups.length, 'setup')} from the Shot List.` : all.scenes.length ? 'Add a scene from the script, or a row of your own.' : 'Add a row for each thing that happens, in order.'}</T>}
      {rows.map((r, i) => (
        <View key={i} style={[s.block, r.meal && { backgroundColor: c.head }]}>
          <View style={s.cells}>
            <TimeField bare label={`Time, row ${i + 1}`} value={r.time} near={data.general} onChange={(v) => v != null && row(i, { time: v })} style={{ marginTop: 0, width: 98 }} />
            {!r.meal && <><Small label={`Scene, row ${i + 1}`} hint="Scene" value={r.scene} max={12} onChange={(scene) => row(i, { scene })} style={{ flex: 1 }} /><Small label={`Setups, row ${i + 1}`} hint="Setups" value={r.setups} max={40} onChange={(setups) => row(i, { setups })} style={{ flex: 1 }} /></>}{r.meal && <View style={{ flex: 1 }} />}
            <X label={`Remove row ${i + 1}`} onPress={() => set({ schedule: rows.filter((_, j) => j !== i) })} />
          </View>
          <Small label={`What happens, row ${i + 1}`} hint={r.meal ? 'Lunch' : 'What happens'} value={r.text} max={200} onChange={(text) => row(i, { text })} />
          {plus && <RowPlus r={r} i={i} onChange={(p) => row(i, p)} />}
        </View>
      ))}
      {!inOrder(rows) && <Btn small quiet style={{ marginLeft: -12, marginTop: 6 }} onPress={() => set({ schedule: [...rows].sort((a, b) => a.time - b.time) })}>Put in time order</Btn>}
      {all.scenes.length > 0 && <Pick label="Add a scene from the script" empty="Pick a scene" value="" options={all.scenes.map((z) => [z.number, `${z.number}  ${z.heading}`])} onChange={(n) => { const z = all.scenes.find((y) => y.number === n); add({ scene: z.number, text: z.heading, setups: all.setups.filter((y) => y.scene_number === n).map((y) => y.letter).join(', ') }); }} />}
      <View style={[s.two, { marginTop: 10 }]}><Btn small onPress={() => add()}>Add a row</Btn><Btn small onPress={() => add({ text: 'Meal', meal: true }, 60)}>Add a meal</Btn></View>
    </View>
  );
}

function Where(q) {
  const { x, id, d, data, set, take, now, all, plus } = q; const paged = plus && x.has('info');
  const on = x.modules.find((m) => m.id === 'studio_list')?.on; const mine = useLoad(() => (on && !paged ? get(`/api/projects/${x.project.id}/list`).then((r) => r.places, () => []) : Promise.resolve([])), [x.project.id, on, paged]);
  const line = (k, label, q) => <Field key={k} label={label} value={data[k]} maxLength={400} onChangeText={(v) => set({ [k]: v })} {...q} />;
  return (
    <View>
      {mine.data?.length > 0 && <Pick label="Fill in from What You Got" empty="Pick one of your places" value="" options={mine.data.map((p) => [p.id, placeLine(p)])} onChange={(v) => { const p = mine.data.find((y) => y.id === v); set({ location: placeLine(p), ...(p.parking ? { parking: p.parking } : {}) }); }} />}
      {plus && <LocationPlus {...q} />}{line('location', 'Set location')}{line('parking', 'Parking')}{line('hospital', 'Nearest hospital, name and address')}{plus && <HospitalPlus {...q} />}{line('medic', 'Set medic')}
      <T kind="h2" accessibilityRole="header" style={s.part}>Weather and light</T>
      {all.weatherOn && <Weather id={id} d={d} data={data} date={now.date} onFilled={take} />}
      {line('weather', 'Weather')}<View style={s.two}><View style={s.grow}>{line('sunrise', 'Sunrise')}</View><View style={s.grow}>{line('sunset', 'Sunset')}</View></View>
      <T kind="h2" accessibilityRole="header" style={s.part}>Department notes</T><T kind="small">Each department sees its own note first.</T>
      {NOTE_DEPTS.map((n) => <Field key={n} label={n} value={data.notes?.[n] || ''} maxLength={500} onChangeText={(v) => set({ notes: { ...data.notes, [n]: v } })} />)}
      <T kind="h2" accessibilityRole="header" style={s.part}>The rest of the sheet</T>
      {line('advance', 'Tomorrow, so everyone can plan ahead', { multiline: true })}{line('walkie', 'Walkie channels', { multiline: true })}
      {plus && <WherePlus {...q} />}
    </View>
  );
}

function People(q) {
  const { x, data, set, all, plus } = q;
  const router = useRouter(); const depts = deptsOf(all.crew);
  return (
    <View>
      <T kind="small" style={{ marginTop: 4 }}>Only people who've signed go on the sheet. Everyone's call follows the general crew call, so moving that moves them all.</T>
      <T kind="h2" accessibilityRole="header" style={s.part}>Early departments</T>
      {depts.map((n) => <Field key={n} label={`${n}, minutes before the crew call`} value={data.precalls?.[n] ? String(data.precalls[n]) : ''} placeholder="0" keyboardType="number-pad" maxLength={3} onChangeText={(v) => set({ precalls: { ...data.precalls, [n]: Math.min(120, Number(v.replace(/\D/g, '')) || 0) } })} />)}
      {!depts.length && <T kind="small">No signed crew yet.</T>}
      {plus ? <PeoplePlus {...q} /> : <><T kind="h2" accessibilityRole="header" style={s.part}>Call times</T>
      {all.cast.map((p) => <Fact key={p.id} k={clock(castCall(p, data))} v={`${p.name}, ${p.character}`} />)}{all.crew.map((p) => <Fact key={p.id} k={clock(crewCall(p, data))} v={`${p.name}, ${p.role}`} />)}
      {!all.cast.length && !all.crew.length && <T kind="small">No one has signed yet.</T>}
      <T kind="small" style={{ marginTop: 6 }}>One person's own earlier or later call is set on their card.</T><Btn small quiet style={{ marginLeft: -12 }} accessibilityRole="link" onPress={() => router.push(x.to('cast'))}>Open Cast & Crew</Btn></>}
      {all.waiting.length > 0 && <><T kind="h2" accessibilityRole="header" style={s.part}>Waiting to sign</T>{all.waiting.map((w, i) => <Fact key={i} k={w.status} v={[w.name, w.role].filter(Boolean).join(', ')} />)}</>}
    </View>
  );
}

function Layout(q) {
  const { x, id, d, data, set, take, all, plus } = q;
  const { layout, hidden = [] } = data; const last = layout.length - 1; const usual = layout.join() === SECTIONS.join() && hidden.join() === 'walkie';
  return (
    <View>
      <T kind="small" style={{ marginTop: 4, marginBottom: 6 }}>Put the parts in the order you want and hide what you don't need. What's hidden here is hidden on everyone's phone too.</T>
      {layout.map((k, i) => { const off = hidden.includes(k); return (
        <View key={k} style={s.lay}><T kind="strong" color={off ? c.faint : undefined} style={{ flex: 1 }}>{SECTION_LABELS[k]}</T>
          {k !== 'header' && <>
            <Btn small quiet style={{ alignSelf: 'center' }} accessibilityLabel={`${off ? 'Show' : 'Hide'} ${SECTION_LABELS[k]}`} onPress={() => set({ hidden: off ? hidden.filter((h) => h !== k) : [...hidden, k] })}>{off ? 'Show' : 'Hide'}</Btn>
            <Arrow up label={`Move ${SECTION_LABELS[k]} up`} disabled={i <= 1} onPress={() => set({ layout: moved(layout, i, -1) })} /><Arrow label={`Move ${SECTION_LABELS[k]} down`} disabled={i === last} onPress={() => set({ layout: moved(layout, i, 1) })} /></>}</View>); })}
      {!usual && <Btn small quiet style={{ marginLeft: -12, marginTop: 6 }} onPress={() => set({ layout: SECTIONS, hidden: ['walkie'] })}>Back to the usual layout</Btn>}
      {plus && <LayoutPlus {...q} />}
      {all.templatesOn && <Templates x={x} id={id} d={d} onApplied={take} />}
    </View>
  );
}

const Arrow = ({ up, label, disabled, onPress }) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ hovered }) => [s.arrow, hovered && { backgroundColor: c.raised }, disabled && { opacity: 0.3 }]}><View style={{ transform: [{ rotate: up ? '90deg' : '-90deg' }] }}><Icon name="back" size={17} color={c.fg} /></View></Pressable>;
const X = ({ label, onPress }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ hovered }) => [s.arrow, hovered && { backgroundColor: c.raised }]}><Icon name="close" size={16} color={c.muted} /></Pressable>;
/** A box inside a row, named for a screen reader and hinted on screen. */
const Small = ({ label, hint, value, max, onChange, style }) => <Field bare label={label} placeholder={hint} value={value} maxLength={max} onChangeText={onChange} style={[{ marginTop: 0, minWidth: 0 }, style]} />;
const s = StyleSheet.create({
  steps: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line }, step: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 }, stepNo: { fontFamily: f.display, fontSize: 19, color: c.muted },
  two: { flexDirection: 'row', gap: 10 }, wrap: { flexWrap: 'wrap', rowGap: 0 }, roomy: { flexGrow: 1, flexShrink: 1, flexBasis: 164 }, grow: { flex: 1, minWidth: 0 }, part: { marginTop: 26 },
  block: { gap: 6, padding: 8, marginTop: 8, borderWidth: 1, borderColor: c.line, borderRadius: 6 }, cells: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  lay: { flexDirection: 'row', alignItems: 'center', minHeight: 46, borderBottomWidth: 1, borderBottomColor: c.soft }, arrow: { width: 36, height: 40, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
});
