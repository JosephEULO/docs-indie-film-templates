// Shot List: one camera position to a setup, lettered A to K, and its shots in the order they're best filmed: cameras rolling together,
// over the shoulder, close-ups, then singles. A tap opens a setup or a shot in the panel.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { get, patch, post } from '../lib/api';
import { useAction, useLoad } from '../lib/hooks';
import { day as dayText } from '../lib/schedule';
import { grouped, LETTERS, setupLine, setupName, withCamera } from '../lib/scenes';
import { c, f } from '../theme';
import { Pick } from './forms';
import { Icon } from './icons';
import { SceneLook } from './VisionParts';
import { Btn, ErrorNote, Loading, T } from './ui';

export default function Shots({ x }) {
  const { project, canEdit, card, work, changed, kept } = x; const [room, setRoom] = useState(0); const a = useAction(); const spot = `day:${project.id}`;
  const days = useLoad(() => get(`/api/projects/${project.id}/callsheets`).then((d) => d.sheets).catch(() => []), [project.id]);   // with Call Sheets off there are no days to file under
  const [chosen, setChosen] = useState(kept[spot]); const sheets = days.data ?? [];
  if (!work.data || !days.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const all = work.data.setups; const loose = all.some((s) => !s.day_id); const at = chosen ?? (loose || !sheets.length ? '' : (sheets.find((d) => all.some((s) => s.day_id === d.id)) ?? sheets[0]).id);   // open on a day that has something on it
  const setups = all.filter((s) => (at ? s.day_id === at : !s.day_id)); const used = setups.map((s) => s.letter); const minutes = setups.reduce((n, s) => n + (s.est_minutes || 0), 0);
  const roomy = room >= 560; const act = (fn) => a.run(async () => { await fn(); changed(); });
  const add = () => act(async () => { const r = await post(`/api/projects/${project.id}/setups`, { dayId: at || null }); card.show({ setup: r.id, letter: r.letter }); });
  const cams = (z) => (
    <View style={{ flexDirection: 'row', gap: 4 }}>{['A', 'B', 'C'].map((n) => { const on = z.cameras.includes(n); return (
      <Pressable key={n} accessibilityRole="checkbox" accessibilityLabel={`Camera ${n} on ${z.code}`} aria-checked={on} accessibilityState={{ checked: on, disabled: !canEdit }} disabled={!canEdit || a.busy} hitSlop={{ top: 7, bottom: 7, left: 2, right: 2 }} onPress={() => act(() => patch(`/api/shots/${z.id}`, withCamera({ cameras: z.cameras, groupKind: z.group_kind }, n)))} style={[s.cam, on && { backgroundColor: c.goldWash, borderColor: c.gold }]}>
        <Text style={{ fontFamily: f.bold, fontSize: 12.5, color: on ? c.gold : c.faint }}>{n}</Text></Pressable>); })}</View>
  );
  const shot = (z, setup) => {
    const on = card.open?.id === z.id; const words = [z.description, z.movement].filter(Boolean).join('. ');
    return (
      <View key={z.id} style={[s.shot, on && { backgroundColor: c.goldWash }]}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={`${z.code} done`} aria-checked={z.done} accessibilityState={{ checked: z.done, disabled: !canEdit }} disabled={!canEdit || a.busy} hitSlop={10} onPress={() => act(() => patch(`/api/shots/${z.id}`, { done: !z.done }))} style={[s.tick, z.done && { backgroundColor: c.gold, borderColor: c.gold }]}>{z.done && <Icon name="done" size={15} color={c.goldInk} />}</Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${z.code}, ${z.size} ${words}`} accessibilityState={{ selected: on }} onPress={() => card.show({ id: z.id, setup: setup.id, letter: setup.letter, code: z.code })} style={{ flex: 1, minWidth: 0, flexDirection: roomy ? 'row' : 'column', columnGap: 14, minHeight: 38, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 10, minWidth: 170, alignItems: 'center' }}><T kind="strong" color={on ? c.gold : undefined} style={{ minWidth: 48 }}>{z.code}</T><T>{[z.size, z.lens].filter(Boolean).join(', ')}</T></View>
          <T kind="small" style={roomy && { flex: 1, alignSelf: 'center' }}>{words}</T>
        </Pressable>
        {cams(z)}
      </View>
    );
  };
  return (
    <View key="shots" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 20, maxWidth: 980 }}>
      <View style={{ gap: 12 }}>
        <View style={s.head}><T kind="title" accessibilityRole="header">Shot List</T>{canEdit && <Btn main={!setups.length} disabled={a.busy || used.length >= LETTERS.length} onPress={add}>New setup</Btn>}</View>
        {sheets.length > 0 && <Pick label="Shoot day" value={at} options={[['', 'Not on a day yet'], ...sheets.map((d) => [d.id, `Day ${d.day_number}${d.shoot_date ? `, ${dayText(d.shoot_date)}` : ''}`])]} onChange={(v) => { kept[spot] = v; setChosen(v); card.show(null); }} style={{ marginTop: 0, maxWidth: 300 }} />}
        {!sheets.length && <T kind="small" style={{ maxWidth: 620 }}>Once there's a call sheet for a shoot day, setups can be filed under that day.</T>}
        {setups.length > 0 && <T kind="small">{setups.length} of {LETTERS.length} setups used{minutes ? `, about ${minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60 ? `${minutes % 60} min` : ''}` : `${minutes} min`}`.trimEnd() : ''}.</T>}
        <ErrorNote error={a.error || work.error} />
      </View>
      {!setups.length && <View style={{ gap: 6, maxWidth: 480 }}><T kind="h2">{at ? 'No setups on this day' : 'No setups yet'}</T><T>A setup is one camera position. Give it a letter, A to K, then list every shot you'll get from there before the camera moves.</T></View>}
      {setups.map((z) => {
        const on = card.open?.setup === z.id && !card.open.id;
        return (
          <View key={z.id} style={s.setup}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Setup ${z.letter}, ${setupName(z)}`} accessibilityState={{ selected: on }} onPress={() => card.show({ setup: z.id, letter: z.letter })} style={({ hovered }) => [s.top, (on || hovered) && { backgroundColor: on ? c.goldWash : c.raised }]}>
              <Text style={[s.letter, on && { color: c.gold }]}>{z.letter}</Text><View style={{ flex: 1 }}><T kind="strong">{setupName(z)}</T><T kind="small">{setupLine(z)}</T></View><SceneLook small looks={work.data.looks} number={z.scene_number} />
            </Pressable>
            {grouped(z.shots).map((g) => <View key={g.id}><T kind="small" style={s.group}>{g.label}</T>{g.shots.map((h) => shot(h, z))}</View>)}
            {canEdit && <Btn small quiet style={{ margin: 6 }} onPress={() => card.show({ setup: z.id, letter: z.letter, id: 'new' })}>Add a shot</Btn>}
          </View>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  setup: { borderWidth: 1, borderColor: c.line, borderRadius: 6, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 10, minHeight: 58, backgroundColor: c.head }, letter: { fontFamily: f.display, fontSize: 30, lineHeight: 34, minWidth: 22, color: c.fg },
  group: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 2 },
  shot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.soft },
  tick: { width: 22, height: 22, borderRadius: 4, borderWidth: 1, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
  cam: { width: 30, height: 30, borderRadius: 4, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
});
