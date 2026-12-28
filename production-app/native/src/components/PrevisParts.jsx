// What the floor plans and the storyboards share: the bar with the scene on it, small steps up and down, and a row of choices.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { get, put } from '../lib/api';
import { savedWord } from '../lib/draft';
import { useDraft } from '../lib/hooks';
import { makeBoards, makeFloors, sceneName } from '../lib/previs';
import { c, f } from '../theme';
import { Pick } from './forms';
import { Icon } from './icons';
import { T } from './ui';

/** Kept where the project keeps things, so a screen and the panel beside it hold the same draft. Each saves the other's before it loads. */
export const floorsFor = (x) => (x.kept[`floors:${x.project.id}`] ??= makeFloors(x.project.id, { get, put, first: async () => { await x.kept[`boards:${x.project.id}`]?.d.save(); } }));
export const boardsFor = (x) => (x.kept[`boards:${x.project.id}`] ??= makeBoards(x.project.id, { get, put, first: async () => { await x.kept[`floors:${x.project.id}`]?.d.save(); } }));
export const useFloorsBeside = (x) => { const p = floorsFor(x); return { ...useDraft(p.d), ...p }; }; export const useBoardsBeside = (x) => { const p = boardsFor(x); return { ...useDraft(p.d), ...p }; };
/** The scene both screens are on. */
export const sceneSpot = (x) => `scene:${x.project.id}`;

export function TopBar({ list, at, onScene, p, canEdit, phone, tabs, tab, onTab }) {
  const i = Math.max(0, list.findIndex((b) => b.number === at)); const step = (by, name, turn) => <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={!list[i + by]} accessibilityState={{ disabled: !list[i + by] }} onPress={() => onScene(list[i + by].number)} style={({ hovered }) => [s.step, hovered && { backgroundColor: c.raised }, !list[i + by] && { opacity: 0.35 }]}><View style={turn && { transform: [{ rotate: '180deg' }] }}><Icon name="back" size={18} color={c.fg} /></View></Pressable>;
  return (
    <View style={[s.top, phone && { paddingHorizontal: 6 }, phone && tabs && { flexWrap: 'wrap', rowGap: 4, paddingVertical: 4 }]}>
      {tabs && <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2 }}>{tabs.map(([id, label]) => <Pressable key={id} accessibilityRole="tab" aria-selected={tab === id} accessibilityState={{ selected: tab === id }} onPress={() => onTab(id)} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, tab === id && { backgroundColor: c.goldWash }]}><Text maxFontSizeMultiplier={1.3} style={[s.tabText, tab === id && { color: c.gold }]}>{label}</Text></Pressable>)}</View>}
      {list.length > 0 && <View style={[s.scene, phone && tabs && { flex: 0, flexGrow: 1, flexBasis: canEdit && p.ui.undo ? '80%' : '100%' }]}>{step(-1, 'Scene before')}<Pick bare label="Scene" value={list[i].number} options={list.map((b) => [b.number, sceneName(b)])} onChange={onScene} style={{ marginTop: 0, flex: 1, maxWidth: 380 }} />{step(1, 'Next scene', true)}</View>}
      {canEdit && p.ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${p.ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.step, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}
      {canEdit && !phone && <T kind="small" accessibilityLiveRegion="polite" style={{ minWidth: 48 }}>{p.ui.clash ? 'Not saved' : savedWord(p)}</T>}
    </View>
  );
}
/** A number that goes up and down by a step. */
export function Stepper({ label, shown, onStep, less = `Less ${label.toLowerCase()}`, more = `More ${label.toLowerCase()}`, style }) {
  const b = (by, name, icon) => <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => onStep(by)} style={({ hovered }) => [s.pm, hovered && { backgroundColor: c.raised }]}>{icon === 'plus' ? <Icon name="plus" size={18} color={c.fg} /> : <View style={{ width: 12, height: 2, backgroundColor: c.fg }} />}</Pressable>;
  return <View style={style}><Text style={s.label}>{label}</Text><View style={s.steps}>{b(-1, less)}<Text accessibilityLiveRegion="polite" numberOfLines={1} style={s.num}>{shown}</Text>{b(1, more, 'plus')}</View></View>;
}
export const Chip = ({ on, children, ...q }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(on) }} {...q} style={({ hovered }) => [s.chip, hovered && { borderColor: c.faint }, on && { backgroundColor: c.goldWash, borderColor: c.gold }, q.disabled && { opacity: 0.5 }]}><Text maxFontSizeMultiplier={1.3} style={[s.chipText, on && { color: c.gold }]}>{children}</Text></Pressable>;
export const Chips = ({ children, style }) => <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, style]}>{children}</View>;

const s = StyleSheet.create({
  top: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 }, tab: { minHeight: 40, paddingHorizontal: 12, borderRadius: 5, justifyContent: 'center' }, tabText: { fontFamily: f.mid, fontSize: 14, color: c.fg },
  scene: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 2 }, step: { width: 36, height: 44, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: f.mid, fontSize: 12.5, color: c.muted, marginBottom: 5 }, steps: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk }, pm: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 4 }, num: { flex: 1, textAlign: 'center', fontFamily: f.mid, fontSize: 14.5, color: c.fg },
  chip: { minHeight: 38, paddingHorizontal: 13, borderRadius: 19, borderWidth: 1, borderColor: c.line, justifyContent: 'center' }, chipText: { fontFamily: f.mid, fontSize: 13.5, color: c.fg },
});
