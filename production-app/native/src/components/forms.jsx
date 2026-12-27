// The form parts every module shares: a list to pick from, a day, a tick, and a link inside a sentence. Drawn here, not by the phone, so
// they look and work the same on iPhone, Android and a Mac.
import { useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MONTHS, stepMonth, todayIs, weeksOf } from '../lib/dates';
import { day } from '../lib/schedule';
import { c, f } from '../theme';
import { Icon } from './icons';
import { Btn, T } from './ui';

export const A = ({ href, children }) => <Text accessibilityRole="link" onPress={() => Linking.openURL(href)} style={{ color: c.gold, textDecorationLine: 'underline' }}>{children}</Text>;

/** A small window over the work. A tap outside it, or Escape or Back, closes it. */
function Pop({ title, onClose, children }) {
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={s.over}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={s.pop}>
          <View style={s.popHead}><T kind="strong" style={{ flex: 1 }}>{title}</T><Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`} hitSlop={12} onPress={onClose}><Icon name="close" size={18} color={c.muted} /></Pressable></View>
          {children}
        </View>
      </View>
    </Modal>
  );
}
function Box({ label, shown, empty, disabled, onPress, style }) {
  return (
    <View style={[{ marginTop: 12 }, style]}>
      <Text style={s.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${shown || empty}`} accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} style={({ hovered }) => [s.box, hovered && { borderColor: c.faint }, disabled && { opacity: 0.6 }]}>
        <Text numberOfLines={1} style={[s.boxText, !shown && { color: c.faint }]}>{shown || empty}</Text><View style={{ transform: [{ rotate: '-90deg' }] }}><Icon name="back" size={16} color={c.muted} /></View>
      </Pressable>
    </View>
  );
}

/** One thing out of a list. `options` is [value, label] pairs; a long list can be searched. */
export function Pick({ label, value, options, onChange, disabled, empty = 'Pick one', style }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const long = options.length > 10;
  const close = () => { setOpen(false); setQ(''); }; const found = options.filter(([, l]) => l.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <Box label={label} shown={options.find(([v]) => v === value)?.[1]} empty={empty} disabled={disabled} onPress={() => setOpen(true)} style={style} />
      {open && (
        <Pop title={label} onClose={close}>
          {long && <TextInput autoFocus={Platform.OS === 'web'} accessibilityLabel={`Find in ${label}`} placeholder="Find" placeholderTextColor={c.faint} value={q} onChangeText={setQ} onSubmitEditing={() => { if (found.length === 1) { onChange(found[0][0]); close(); } }} style={s.find} />}
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 6 }}>
            {found.map(([v, l]) => <Pressable key={v} accessibilityRole="radio" aria-checked={v === value} accessibilityState={{ checked: v === value }} onPress={() => { onChange(v); close(); }} style={({ hovered }) => [s.row, (hovered || v === value) && { backgroundColor: v === value ? c.goldWash : c.raised }]}><Text style={[s.boxText, v === value && { color: c.gold, fontFamily: f.bold }]}>{l}</Text></Pressable>)}
            {!found.length && <T kind="small" style={{ padding: 10 }}>Nothing matches "{q}".</T>}
          </ScrollView>
        </Pop>
      )}
    </>
  );
}

export function DayField({ label, value, onChange, disabled, style }) {
  const [at, setAt] = useState(null); const now = todayIs();
  const open = () => { const [y, m] = (value || now).split('-').map(Number); setAt([y, m - 1]); };
  const move = (by, name, turn) => <Pressable accessibilityRole="button" accessibilityLabel={name} hitSlop={6} onPress={() => setAt(stepMonth(at, by))} style={s.step}><View style={turn && { transform: [{ rotate: '180deg' }] }}><Icon name="back" size={18} color={c.fg} /></View></Pressable>;
  return (
    <>
      <Box label={label} shown={day(value)} empty="Pick a day" disabled={disabled} onPress={open} style={style} />
      {at && (
        <Pop title={label} onClose={() => setAt(null)}>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>{move(-1, 'Month before')}<Text accessibilityLiveRegion="polite" style={s.month}>{MONTHS[at[1]]} {at[0]}</Text>{move(1, 'Month after', true)}</View>
            <View style={{ flexDirection: 'row' }}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x, i) => <Text key={i} accessible={false} style={s.week}>{x}</Text>)}</View>
            {weeksOf(...at).map((w, i) => (
              <View key={i} style={{ flexDirection: 'row' }}>{w.map((d, n) => (d ? (
                <Pressable key={d} accessibilityRole="button" accessibilityLabel={day(d)} accessibilityState={{ selected: d === value }} onPress={() => { onChange(d); setAt(null); }} style={({ hovered }) => [s.day, hovered && { backgroundColor: c.raised }, d === value && { backgroundColor: c.gold }]}>
                  <Text style={[s.boxText, { flex: 0 }, d === now && { color: c.gold, fontFamily: f.bold }, d === value && { color: c.goldInk, fontFamily: f.bold }]}>{Number(d.slice(8))}</Text>
                </Pressable>) : <View key={n} style={s.day} />))}</View>
            ))}
            {value !== now && <Btn small quiet onPress={() => { onChange(now); setAt(null); }}>Today</Btn>}
          </ScrollView>
        </Pop>
      )}
    </>
  );
}

export function Check({ label, on, onChange, disabled }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} aria-checked={Boolean(on)} accessibilityState={{ checked: Boolean(on), disabled: Boolean(disabled) }} disabled={disabled} onPress={() => onChange(!on)} style={s.check}>
      <View style={[s.tick, on && { backgroundColor: c.gold, borderColor: c.gold }]}>{on && <Icon name="done" size={16} color={c.goldInk} />}</View><T style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
}
const s = StyleSheet.create({
  label: { fontFamily: f.mid, fontSize: 12.5, color: c.muted, marginBottom: 5 },
  box: { minHeight: 44, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  boxText: { fontFamily: f.body, fontSize: 16, color: c.fg, flex: 1 },
  over: { flex: 1, backgroundColor: 'rgba(0,0,0,.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  pop: { width: '100%', maxWidth: 360, maxHeight: '86%', borderRadius: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.head, overflow: 'hidden' },
  popHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: c.line },
  find: { height: 44, flexShrink: 0, margin: 10, marginBottom: 4, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, color: c.fg, paddingHorizontal: 12, fontFamily: f.body, fontSize: 16 },
  row: { minHeight: 42, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, borderRadius: 4 },
  step: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' }, month: { flex: 1, textAlign: 'center', fontFamily: f.bold, fontSize: 15, color: c.fg },
  week: { flex: 1, textAlign: 'center', fontFamily: f.mid, fontSize: 12, color: c.faint }, day: { flex: 1, height: 42, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 6 }, tick: { width: 22, height: 22, borderRadius: 4, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
});
