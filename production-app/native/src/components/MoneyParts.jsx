// What the pay, expense and budget screens share: a row that opens something, a worked day drawn as clips on a clock, a file for
// payroll, and sending something back with a reason.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { getFile, PREVIEW } from '../lib/api';
import { clipsOf, place } from '../lib/money';
import { useAction } from '../lib/hooks';
import { saveFile } from '../lib/saveFile';
import { c } from '../theme';
import { Btn, ErrorNote, Field, T } from './ui';

export const Row = ({ on, onPress, top, children }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={({ hovered }) => [s.row, top && { alignItems: 'flex-start' }, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>{children}</Pressable>;

export const HOURS = { regular: [c.prep, 'Regular'], half: [c.shoot, 'Time and a half'], double: ['#a8484f', 'Double time'] };
export const HoursKey = () => <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>{Object.values(HOURS).map(([color, word]) => <View key={word} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 14, height: 8, borderRadius: 2, backgroundColor: color }} /><T kind="small">{word}</T></View>)}</View>;
/** A day from call to wrap. A gap is a meal. Every day on one screen shares the same clock, so they can be read against each other. */
export function Clips({ card, axis, height = 20 }) {
  if (!axis) return null;
  return (
    <View accessible={false} aria-hidden style={{ height, borderRadius: 3, backgroundColor: c.desk, overflow: 'hidden' }}>
      {axis.marks.map((m) => <View key={m.at} style={{ position: 'absolute', top: 0, bottom: 0, left: `${m.at * 100}%`, width: 1, backgroundColor: c.line }} />)}
      {clipsOf(card).filter((x) => x.kind !== 'meal').map((x) => { const at = place(x, axis); return <View key={x.from} style={{ position: 'absolute', top: 2, bottom: 2, left: `${at.left * 100}%`, width: `${at.width * 100}%`, borderRadius: 2, backgroundColor: HOURS[x.kind][0] }} />; })}
    </View>
  );
}
export const Marks = ({ axis }) => (axis ? <View accessible={false} aria-hidden style={{ height: 18 }}>{axis.marks.map((m) => <T key={m.at} kind="small" numberOfLines={1} style={{ position: 'absolute', left: `${m.at * 100}%`, width: 50, fontSize: 11, paddingLeft: 3 }} color={c.faint}>{m.label}</T>)}</View> : null);

/** Saves one of the server's own spreadsheets. */
export function SaveSheet({ path, name, children, note = 'In the real app, this saves a spreadsheet.' }) {
  const a = useAction(); const [said, say] = useState('');
  return (
    <View style={{ gap: 4 }}>
      <Btn disabled={a.busy} onPress={() => (PREVIEW ? say(note) : a.run(async () => { const f = await getFile(path); say(await saveFile(f.name ?? name, f.text)); }))}>{children}</Btn>
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
    </View>
  );
}
/** Sending something back always says what to fix. */
export function SendBack({ busy, word = 'Send back', onSend }) {
  const [why, setWhy] = useState(null);
  if (why === null) return <Btn disabled={busy} onPress={() => setWhy('')}>{word}</Btn>;
  return (
    <View style={{ width: '100%' }}>
      <Field label="What needs fixing? They'll see this." value={why} onChangeText={setWhy} maxLength={300} style={{ marginTop: 4 }} />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}><Btn small main disabled={busy || why.trim().length < 3} onPress={() => onSend(why.trim())}>Send back</Btn><Btn small quiet onPress={() => setWhy(null)}>Cancel</Btn></View>
    </View>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: c.soft } });
