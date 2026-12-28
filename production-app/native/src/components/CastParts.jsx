// Pieces the producer's side and the invited person's side of Cast & Crew both draw.
import { useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { PREVIEW, SITE } from '../lib/api';
import { owedLine, signedLine, STAGE_TRACK, STAGES } from '../lib/cast';
import { c, f } from '../theme';
import { Icon } from './icons';
import { Btn, Fact, T } from './ui';

const TONE = { ok: c.ok, warn: '#f2b66a', bad: c.bad, info: '#9cc3d1' };
export const Tag = ({ tone, children }) => <View style={s.tag}><View style={[s.dot, { backgroundColor: TONE[tone] ?? c.faint }]} /><Text style={[s.tagText, { color: TONE[tone] ?? c.muted }]}>{children}</Text></View>;

/** The nine stages as clips on a track: what's behind them in that page's colour, where they are in gold. `named` says it in words too. */
export function Track({ stage, named, style }) {
  return (
    <View style={style}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Stage ${stage + 1} of ${STAGES.length}: ${STAGES[stage]}`} style={{ flexDirection: 'row', gap: 2 }}>
        {STAGES.map((x, i) => <View key={x} style={{ flex: 1, height: named ? 8 : 5, backgroundColor: i === stage ? c.gold : i < stage ? c[STAGE_TRACK[i]] : c.line }} />)}
      </View>
      {named && <T kind="small" style={{ marginTop: 6 }}>Stage {stage + 1} of {STAGES.length}: {STAGES[stage]}{STAGES[stage + 1] ? `. Next is ${STAGES[stage + 1].toLowerCase()}.` : '.'}</T>}
    </View>
  );
}

/** A part of a card that folds away. `lead` is what it says while it's closed. */
export function Fold({ title, lead, start, children }) {
  const [open, setOpen] = useState(Boolean(start));
  return (
    <View style={s.fold}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(!open)} style={s.foldHead}>
        <View style={{ flex: 1 }}><T kind="strong">{title}</T>{!open && lead ? <T kind="small" numberOfLines={2}>{lead}</T> : null}</View>
        <View style={{ transform: [{ rotate: open ? '90deg' : '-90deg' }] }}><Icon name="back" size={16} color={c.muted} /></View>
      </Pressable>
      {open && <View style={{ paddingBottom: 16 }}>{children}</View>}
    </View>
  );
}
export const Section = ({ title, children }) => <View style={[s.fold, { paddingTop: 14, paddingBottom: 16 }]}><T kind="strong" accessibilityRole="header" style={{ marginBottom: 4 }}>{title}</T>{children}</View>;
export const Owed = ({ items }) => <View>{items.map((i) => <Fact key={i.kind} k={i.label === 'Scenes' ? 'Scenes' : 'Full copy'} v={owedLine(i)} />)}</View>;

/** The agreement as it was approved, who has signed, and the exact file they signed. */
export function Agreement({ document: d, signatures }) {
  const [said, say] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <T>{d.title}</T>
      <Btn small accessibilityRole="link" onPress={() => (PREVIEW ? say(true) : Linking.openURL(SITE + d.file))}>Read the agreement</Btn>
      {said && <T kind="small" accessibilityLiveRegion="polite">In the real app, this opens the agreement itself.</T>}
      {!signatures ? null : signatures.length ? <View>{signatures.map((x, i) => { const [k, v] = signedLine(x); return <Fact key={i} k={k} v={v} />; })}</View> : <T kind="small">No signatures yet.</T>}
      <T kind="small" selectable style={{ fontSize: 11, lineHeight: 15 }} color={c.faint}>File fingerprint (SHA-256): {d.sha256}</T>
    </View>
  );
}

/** The phone's own share sheet, or a copy on a computer. Answers with what to tell them. */
export async function passOn(link) {
  try { if (Platform.OS === 'web') { await window.navigator.clipboard.writeText(link); return 'Copied.'; } await Share.share({ message: link }); return ''; }
  catch { return 'Press and hold the link to copy it.'; }
}
/** A link to pass on yourself. */
export function SendLink({ intro, link }) {
  const [said, say] = useState(''); const go = async () => say(await passOn(link));
  return (
    <View style={s.link}>
      <T>{intro}</T><T kind="small" selectable color={c.fg}>{link}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Btn small onPress={go}>{Platform.OS === 'web' ? 'Copy link' : 'Share link'}</Btn>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</View>
    </View>
  );
}
const s = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6 }, dot: { width: 7, height: 7, borderRadius: 4 }, tagText: { fontFamily: f.mid, fontSize: 12.5, lineHeight: 18, flexShrink: 1 },
  fold: { borderTopWidth: 1, borderTopColor: c.line }, foldHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 },
  link: { gap: 8, padding: 12, borderWidth: 1, borderColor: c.gold, borderRadius: 6, backgroundColor: c.goldWash },
});
