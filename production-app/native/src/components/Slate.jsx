// The slate (module 'slate'): the shot list with its takes, and a full-screen slate to hold in front of the camera. The scene, the shot and
// who's in it come from the shot list, so on set only the take number moves, and it moves by itself. It works with no signal.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MARKS, nameOf, partsOf, standing, takesCsv, takesOf } from '../../../web/src/lib/slate.js';
import { get, put } from '../lib/api';
import { clock, many } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { useDraft } from '../lib/hooks';
import { readKept, writeKept } from '../lib/keep';
import { saveFile } from '../lib/saveFile';
import { day as dayText } from '../lib/schedule';
import { dayNow, makeSlate, sentWord, shotsOf, takeLine } from '../lib/slate';
import { c, f } from '../theme';
import { Pick, Pop } from './forms';
import { Icon } from './icons';
import { Chip, Chips, Stepper } from './PrevisParts';
import SlateFace from './SlateFace';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export const slateFor = (x) => (x.kept[`slate:${x.project.id}`] ??= makeSlate(x.project.id, { get, put, keep: { read: readKept, write: writeKept } }));
const timeOf = (iso) => { const d = new Date(iso); return clock(d.getHours() * 60 + d.getMinutes()); };

export default function Slate({ x }) {
  const d = slateFor(x); const s = useDraft(d); const [up, setUp] = useState(false); const [open, setOpen] = useState(null); const [adding, setAdding] = useState(false); const [said, say] = useState(''); const first = useRef(true);
  useEffect(() => {
    d.load(); const sub = AppState.addEventListener('change', (now) => { if (now === 'active') d.send(); }); const back = () => d.send(); if (Platform.OS === 'web') window.addEventListener('online', back);
    return () => { sub.remove(); if (Platform.OS === 'web') window.removeEventListener('online', back); d.stop(); };
  }, [d]);
  const { all, takes, on } = s; useEffect(() => { if (all && first.current) { first.current = false; if (!on.day || !all.days.some((q) => q.id === on.day)) d.put({ day: dayNow(all, todayIs()) }); } }, [all]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!all) return s.loading ? <Loading /> : <View style={{ gap: 12 }}><ErrorNote error={s.error} /><Btn onPress={d.load}>Try again</Btn></View>;
  const days = all.days.filter((q) => all.setups.some((z) => z.day_id === q.id)); const onDay = days.some((q) => q.id === on.day) ? on.day : ''; const shots = shotsOf(all, onDay); const live = standing(takes); const word = sentWord(s); const left = shots.filter((h) => !h.done).length;
  const start = (h) => { d.put({ shotId: h.id, scene: h.scene, shot: h.shot }); setUp(true); }; const at = shots.find((h) => h.id === on.shotId) ?? shots.find((h) => !h.done) ?? shots[0];
  const loose = [...new Map(live.filter((t) => !shots.some((h) => h.scene === t.scene && h.shot === t.shot) && (!onDay || t.day === onDay)).map((t) => [nameOf(t), t])).values()];
  const row = (h, key) => {
    const mine = takesOf(live, h); const good = mine.filter((t) => t.mark === 'good').length; const name = nameOf(h); const shown = open === name;
    return (
      <View key={key} style={s2.shot}>
        <View style={s2.line}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Slate ${name}`} onPress={() => start(h)} style={({ hovered }) => [s2.main, hovered && { backgroundColor: c.head }]}><Text style={[s2.code, h.done && { color: c.muted }]}>{name}</Text><View style={{ flex: 1, minWidth: 0 }}><T>{[h.size, h.description].filter(Boolean).join('. ') || 'Not on the shot list'}</T>{h.done ? <T kind="small" color={c.ok}>Got it</T> : null}</View></Pressable>
          {mine.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${many(mine.length, 'take')}`} accessibilityState={{ expanded: shown }} aria-expanded={shown} onPress={() => setOpen(shown ? null : name)} style={({ hovered }) => [s2.takes, hovered && { backgroundColor: c.raised }]}><T kind="small" color={c.fg}>{many(mine.length, 'take')}{good ? `, ${good} good` : ''}</T><View style={{ transform: [{ rotate: shown ? '90deg' : '-90deg' }] }}><Icon name="back" size={14} color={c.muted} /></View></Pressable>}
        </View>
        {shown && mine.map((t) => <Take key={t.id} t={t} d={d} />)}
      </View>
    );
  };
  return (
    <View key="slate" style={{ gap: 18, maxWidth: 860 }}>
      <View style={s2.top}><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 2 }}><T kind="title" accessibilityRole="header">Slate</T><T kind="small" style={{ maxWidth: 560 }}>{shots.length ? `${left ? `${many(left, 'shot')} to get` : 'Every shot is done'}. Tap one to slate it, hold the screen in front of the camera, then tap to clap.` : 'Shots come from the Shot List, with their names on them already.'}</T></View>
        {at ? <Btn main onPress={() => start(at)}>Slate {nameOf(at)}</Btn> : x.has('shots') ? <Btn main onPress={() => x.go('shots')}>Open the Shot List</Btn> : null}</View>
      {word ? <View style={s2.sent}><View style={[s2.dot, { backgroundColor: s.waiting.length ? '#f2b66a' : c.ok }]} /><T kind="small" accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>{word}</T>{s.waiting.length > 0 && s.offline && <Btn small quiet onPress={d.send}>Try now</Btn>}</View> : null}<ErrorNote error={s.error} />
      {days.length > 0 && <Pick label="Shoot day" value={onDay} options={[...days.map((q) => [q.id, `Day ${q.day}${q.date ? `, ${dayText(q.date)}` : ''}`]), ['', 'Every shot']]} onChange={(day) => d.put({ day })} style={{ marginTop: 0, maxWidth: 300 }} />}
      {[...new Map(shots.map((h) => [h.setupId, h])).values()].map((z) => <View key={z.setupId}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 2 }}>Setup {z.setup}</T><T kind="small" style={{ marginBottom: 4 }}>{[z.scene_number && `Scene ${z.scene_number}`, z.about].filter(Boolean).join('. ')}</T>{shots.filter((h) => h.setupId === z.setupId).map((h) => row(h, h.id))}</View>)}
      {loose.length > 0 && <View><T kind="h2" accessibilityRole="header">Not on the shot list</T>{loose.map((t) => row({ ...t, id: '', done: false, description: '' }, nameOf(t)))}</View>}
      <View style={s2.line}><Btn onPress={() => setAdding(true)}>Slate a shot that isn't listed</Btn>{live.length > 0 && <Btn onPress={async () => say(await saveFile(`${all.title.replace(/[^\w ]+/g, '').trim() || 'film'} takes.csv`, takesCsv(live)))}>Save the takes as a spreadsheet</Btn>}{said ? <T kind="small">{said}</T> : null}</View>
      {adding && <Extra onClose={() => setAdding(false)} onGo={(p) => { setAdding(false); d.put({ shotId: '', ...p }); setUp(true); }} />}
      {up && <SlateFace d={d} s={s} shots={shots} onClose={() => { setUp(false); d.send(); }} />}
    </View>
  );
}
/** One take in the list: what it was, whether it's any good, and fixing it afterwards. */
function Take({ t, d }) {
  const [open, set] = useState(false); const line = takeLine(t);
  return (
    <View style={s2.take}>
      <View style={s2.line}><Text style={s2.no}>{t.take}</Text><View style={{ flex: 1, minWidth: 90 }}><T kind="small" color={c.fg}>{timeOf(t.at)}</T>{line ? <T kind="small">{line}</T> : null}</View><Chips>{MARKS.map(([k, l]) => <Chip key={k} on={t.mark === k} accessibilityLabel={`Take ${t.take}, ${l.toLowerCase()}`} onPress={() => d.edit(t.id, { mark: t.mark === k ? '' : k })}>{k === 'good' ? 'Good' : l}</Chip>)}</Chips><Btn small quiet style={{ alignSelf: 'center' }} accessibilityLabel={`Change take ${t.take}`} onPress={() => set(!open)}>{open ? 'Close' : 'Change'}</Btn></View>
      {open && <View style={{ gap: 12, paddingVertical: 10 }}><Stepper label="Take" shown={String(t.take)} onStep={(by) => d.edit(t.id, { take: Math.max(1, t.take + by) })} /><Field label="Note" value={t.note} maxLength={300} onChangeText={(note) => d.edit(t.id, { note })} style={{ marginTop: 0, maxWidth: 420 }} /><Btn small quiet style={{ marginLeft: -12 }} onPress={() => d.edit(t.id, { gone: true })}>That wasn't a take, so take it off</Btn></View>}
    </View>
  );
}
function Extra({ onClose, onGo }) {
  const [name, set] = useState(''); const p = partsOf(name.trim().toUpperCase());
  return <Pop pad title="A shot that isn't listed" onClose={onClose}><View style={{ gap: 12 }}><Field label="What to call it" value={name} maxLength={20} autoCapitalize="characters" autoCorrect={false} placeholder="2B-4" hint="The scene and setup, a dash, then the shot number." onChangeText={set} style={{ marginTop: 0 }} /><Btn main disabled={!name.trim()} onPress={() => onGo(p)}>Slate it</Btn></View></Pop>;
}
const s2 = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, sent: { flexDirection: 'row', alignItems: 'center', gap: 8 }, dot: { width: 8, height: 8, borderRadius: 4 },
  shot: { borderTopWidth: 1, borderTopColor: c.soft }, main: { flexGrow: 1, flexShrink: 1, flexBasis: 200, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 8, paddingHorizontal: 8 }, code: { fontFamily: f.display, fontSize: 22, color: c.fg, minWidth: 58 }, takes: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 10, borderRadius: 5 },
  take: { marginLeft: 12, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: c.line, paddingVertical: 5 }, no: { fontFamily: f.display, fontSize: 19, color: c.gold, minWidth: 28 },
});
