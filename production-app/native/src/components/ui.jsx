import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { c, f } from '../theme';
import { PREVIEW, SITE } from '../lib/api';

export const T = ({ kind = 'body', color, style, ...p }) => <Text maxFontSizeMultiplier={1.8} {...p} style={[s[kind], color && { color }, style]} />;
export const Loading = ({ label = 'Loading' }) => <View style={s.loading} accessibilityLabel={label}><ActivityIndicator color={c.gold} /></View>;
export const ErrorNote = ({ error }) => (error ? <Text accessibilityRole="alert" style={[s.body, { color: c.bad, marginTop: 8 }]}>{error.message || String(error)}</Text> : null);

/** `main` is the one gold button on a screen. Link's own props (href, onClick) pass straight through. */
export function Btn({ children, main, quiet, small, disabled, style, ...p }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled: Boolean(disabled) }} hitSlop={small ? 6 : 0} {...p}
      style={({ hovered, pressed }) => [s.btn, small && s.btnSmall, main ? { backgroundColor: hovered ? '#ffd347' : c.gold } : quiet ? { backgroundColor: hovered ? c.raised : 'transparent' } : { backgroundColor: hovered ? '#353129' : c.raised, borderColor: c.line }, (pressed || disabled) && { opacity: 0.6 }, style]}>
      <Text style={[s.btnText, main && { color: c.goldInk }]}>{children}</Text>
    </Pressable>
  );
}
export function Field({ label, hint, style, bare, tall, ...p }) {
  return (
    <View style={[{ marginTop: 12 }, style]}>
      {!bare && <Text style={s.label}>{label}</Text>}
      <TextInput accessibilityLabel={label} placeholderTextColor={c.faint} {...p} style={[s.input, p.multiline && { height: tall ?? 84, paddingTop: 10, textAlignVertical: 'top' }]} />
      {hint ? <Text style={[s.small, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}
/** A few choices side by side, one of them on. */
export function Choice({ options, value, onChange, label, wrap }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[s.choice, wrap && { flexWrap: 'wrap' }]}>
      {options.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: v === value }} aria-checked={v === value} onPress={() => onChange(v)} style={({ hovered }) => [s.choiceOne, wrap && { flex: 0, flexBasis: 'auto', paddingHorizontal: 13 }, (v === value || hovered) && { backgroundColor: v === value ? c.line : c.raised }]}>
          <Text style={[s.choiceText, v === value && { color: c.fg }]}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export function Toggle({ on, onChange, disabled, label }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: Boolean(on), disabled: Boolean(disabled) }} aria-checked={Boolean(on)} disabled={disabled} hitSlop={10} onPress={() => onChange(!on)}
      style={[s.track, on && { backgroundColor: c.gold, borderColor: c.gold }, disabled && { opacity: 0.45 }]}>
      <View style={[s.knob, on && { backgroundColor: c.goldInk, transform: [{ translateX: 18 }] }]} />
    </Pressable>
  );
}
const TINTS = ['#a8622f', '#4d7480', '#6b6197', '#4c7a58', '#8a5563', '#7d6a33'];
export function Avatar({ name = '?', size = 32 }) {
  const n = [...name].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7);
  const letters = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return <View style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: TINTS[n % TINTS.length], alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontFamily: f.bold, fontSize: size * 0.38 }}>{letters}</Text></View>;
}
/** Something that still lives in the web version. In the preview there is no real project to open, so a press says what would happen. */
export function OnTheWeb({ to, children, main, small }) {
  const [said, say] = useState(false);
  return (
    <View style={{ gap: 4, flexShrink: 1 }}>
      <Btn main={main} small={small} accessibilityRole="link" onPress={() => (PREVIEW ? say(true) : Linking.openURL(`${SITE}/#${to}`))}>{children}</Btn>
      {said && <T kind="small" accessibilityLiveRegion="polite">In the real app, this opens the web version.</T>}
    </View>
  );
}
export const Fact = ({ k, v }) => (v ? <View style={s.fact}><Text style={[s.small, { width: 96 }]}>{k}</Text><Text style={[s.body, { flex: 1 }]}>{v}</Text></View> : null);

const s = StyleSheet.create({
  body: { fontFamily: f.body, fontSize: 14, lineHeight: 20, color: c.fg },
  small: { fontFamily: f.body, fontSize: 12.5, lineHeight: 18, color: c.muted },
  strong: { fontFamily: f.bold, fontSize: 14, lineHeight: 20, color: c.fg },
  title: { fontFamily: f.display, fontSize: 30, lineHeight: 34, color: c.fg },
  h2: { fontFamily: f.display, fontSize: 20, lineHeight: 25, color: c.fg },
  label: { fontFamily: f.mid, fontSize: 12.5, color: c.muted, marginBottom: 5 },
  input: { height: 44, width: '100%', minWidth: 0, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, color: c.fg, paddingHorizontal: 12, fontFamily: f.body, fontSize: 16 },
  btn: { minHeight: 44, borderRadius: 5, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  btnSmall: { minHeight: 34, paddingHorizontal: 12 },
  btnText: { fontFamily: f.bold, fontSize: 14, color: c.fg },
  choice: { flexDirection: 'row', borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, padding: 2 },
  choiceOne: { flex: 1, minHeight: 38, borderRadius: 3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  choiceText: { fontFamily: f.mid, fontSize: 13.5, color: c.muted },
  track: { width: 44, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, padding: 2 },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: c.muted },
  loading: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  fact: { flexDirection: 'row', paddingVertical: 6 },
});
