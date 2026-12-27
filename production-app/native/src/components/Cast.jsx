// Cast & Crew: who's on the project, how far each person has got, and what's owed to them. A tap opens someone's card in the panel.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { get, post } from '../lib/api';
import { doing, EVENTS, FILTERS, nextDue } from '../lib/cast';
import { todayIs } from '../lib/dates';
import { useAction, useLoad } from '../lib/hooks';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag, Track } from './CastParts';
import { DayField, Pick } from './forms';
import { Avatar, Btn, ErrorNote, Loading, T } from './ui';

export default function Cast({ x }) {
  const { project, isProducer, canEdit, card, tick } = x; const [only, setOnly] = useState(''); const [room, setRoom] = useState(0);
  const r = useLoad(() => get(`/api/projects/${project.id}/people`), [project.id, tick]);
  if (!r.data) return r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />;
  const { people, events, emailReady } = r.data; const roomy = room >= 620;
  const counts = FILTERS.map((f) => ({ ...f, n: people.filter(f.of).length })).filter((f) => f.n); const picked = counts.find((f) => f.id === only); const shown = picked ? people.filter(picked.of) : people;
  const row = (p) => {
    const due = nextDue(p); const on = card.open?.id === p.id;
    return (
      <Pressable key={p.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => card.show({ id: p.id })} style={({ hovered }) => [s.row, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>
        <Avatar name={p.name} size={38} />
        <View style={{ flex: 1.1, minWidth: 0 }}><T kind="strong">{p.name}</T><T kind="small">{[doing(p), p.isMinor && 'under 18', p.isMember && 'member'].filter(Boolean).join(', ')}</T>{!roomy && <View style={{ gap: 5, marginTop: 6 }}><Track stage={p.stage} /><Status p={p} /><Due due={due} /></View>}</View>
        {roomy && <><View style={{ flex: 1, gap: 6 }}><Track stage={p.stage} /><Status p={p} /></View><View style={{ flex: 1 }}><Due due={due} none="No delivery date yet" /></View></>}
      </Pressable>
    );
  };
  const group = (label, list) => (list.length > 0 && <View key={label}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>{label}</T>{list.map(row)}</View>);
  return (
    <View key="cast" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 22, maxWidth: 980 }}>
      <View style={{ gap: 12 }}>
        <View style={s.head}><T kind="title" accessibilityRole="header">Cast & Crew</T>{canEdit && <Btn main onPress={() => card.show({})}>Add a person</Btn>}</View>
        {counts.length > 0 && <View role="group" aria-label="Show only" style={s.chips}>{[{ id: '', label: 'Everyone', n: people.length }, ...counts].map((f) => { const on = f.id === (picked?.id ?? ''); return (
          <Pressable key={f.id} accessibilityRole="button" aria-pressed={on} accessibilityState={{ selected: on }} onPress={() => setOnly(on ? '' : f.id)} style={({ hovered }) => [s.chip, hovered && { borderColor: c.faint }, on && { backgroundColor: c.goldWash, borderColor: c.gold }]}>
            <T kind="strong" color={f.alert ? c.bad : on ? c.gold : c.fg}>{f.n}</T><T color={on ? c.gold : c.muted}>{f.label}</T></Pressable>); })}</View>}
        {!emailReady && canEdit && <T kind="small" style={{ maxWidth: 620 }}>Email is off, so invites don't send themselves. After you add someone, share their invite link with them.</T>}
        <ErrorNote error={r.error} />
      </View>
      {people.length === 0 && <View style={{ gap: 6, maxWidth: 480 }}><T kind="h2">No one yet</T><T>Add your cast and crew. Each person gets an invite, fills in their own profile, and signs before the shoot.</T></View>}
      {group('Cast', shown.filter((p) => p.kind === 'actor'))}{group('Crew', shown.filter((p) => p.kind !== 'actor'))}
      <Events projectId={project.id} events={events} isProducer={isProducer} changed={x.changed} />
    </View>
  );
}
const Status = ({ p }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 }}><Tag tone={p.tone}>{p.status}</Tag>{p.side && <Tag tone={p.sideTone}>{p.side}</Tag>}</View>;
const Due = ({ due, none }) => (due ? <T kind="small" color={due.late ? c.bad : undefined}>{due.what}{due.when ? `: ${due.when}` : ''}</T> : none ? <T kind="small" color={c.faint}>{none}</T> : null);

/** What has happened on the film. Everyone's delivery dates are counted from these. */
function Events({ projectId, events, isProducer, changed }) {
  const [kind, setKind] = useState('scene_cut'); const [date, setDate] = useState(todayIs()); const a = useAction();
  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 18 }}>
      <View><T kind="h2" accessibilityRole="header">What's happened</T><T kind="small">Delivery dates are counted from these.</T></View>
      {events.map((e) => <View key={e.id} style={s.event}><T kind="small" style={{ width: 96 }}>{day(e.happened_on)}</T><T style={{ flex: 1 }}>{EVENTS.find(([k]) => k === e.kind)?.[1]}{e.note ? ` (${e.note})` : ''}</T><T kind="small">{e.by_name}</T></View>)}
      {!events.length && <T kind="small">Nothing logged yet.</T>}
      {isProducer && <View style={s.log}>
        <Pick label="What happened" value={kind} options={EVENTS} onChange={setKind} style={{ flexGrow: 1, flexBasis: 180, maxWidth: 260 }} /><DayField label="When" value={date} onChange={setDate} style={{ flexGrow: 1, flexBasis: 140, maxWidth: 180 }} />
        <Btn style={{ alignSelf: 'flex-end' }} disabled={a.busy} onPress={() => a.run(async () => { await post(`/api/projects/${projectId}/events`, { kind, date }); changed(); })}>Log it</Btn>
      </View>}
      <ErrorNote error={a.error} />
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { flexDirection: 'row', gap: 7, minHeight: 36, alignItems: 'center', paddingHorizontal: 11, borderWidth: 1, borderColor: c.line, borderRadius: 5, backgroundColor: c.head },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 62, paddingVertical: 11, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: c.soft },
  event: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }, log: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 },
});
