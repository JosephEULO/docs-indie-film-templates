// The project's own dates, laid out like clips on a timeline: a track for each page, months along the top, and a gold line on today.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { scheduleAll, scheduleOf } from '../lib/schedule';
import { c, f } from '../theme';
import { T } from './ui';

const TRACKS = [['prep', 'Prep'], ['shoot', 'Shoot'], ['post', 'Post'], ['delivery', 'Delivery']];
export default function Schedule({ project, narrow }) {
  const plan = scheduleOf(project);
  if (!plan) return <Empty say="No shoot dates yet." more={`Once ${project ? project.title : 'a project'} has shoot dates, its schedule shows here.`} />;
  return <Lanes rows={TRACKS.map(([t, name]) => ({ key: t, name, color: c[t], clips: plan.clips.filter((x) => x.track === t) }))} ticks={plan.ticks} today={plan.today} names={narrow ? 62 : 104} />;
}
/** A line for every project someone is on, the next to shoot at the top. Four fit; the rest scroll. */
export function AllSchedule({ projects, narrow, onOpen }) {
  const plan = scheduleAll(projects);
  if (!plan) return <Empty say="No shoot dates yet." more="Every project you're on gets a line here once it has them." />;
  return <Lanes rows={plan.rows.map((r) => ({ ...r, press: onOpen?.(r.key) }))} ticks={plan.ticks} today={plan.today} names={narrow ? 96 : 168} />;
}
const Empty = ({ say, more }) => <View style={s.empty}><T kind="small" color={c.fg}>{say}</T><T kind="small" style={{ flexShrink: 1 }}>{more}</T></View>;

export function Lanes({ rows, ticks, today, names, most = 4 }) {
  const [w, setW] = useState(0); const shown = Math.min(rows.length, most); const lanes = 32 * rows.length;
  return (
    <View style={{ height: 24 + 32 * shown + 1 }}>
      <View style={{ flexDirection: 'row' }}><View style={[s.ruler, { width: names }]} /><View style={[s.ruler, { flex: 1, overflow: 'hidden' }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>{ticks.map((t) => <Text key={t.at} numberOfLines={1} style={[s.tick, { left: t.x * w + 5 }]}>{t.label}</Text>)}</View></View>
      <ScrollView scrollEnabled={rows.length > shown} contentContainerStyle={{ flexDirection: 'row', height: lanes }}>
        <View style={{ width: names }}>{rows.map((r) => <Name key={r.key} {...r} />)}</View>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          {rows.map((r) => (
            <View key={r.key} style={[s.track, { backgroundColor: c.panel }]}>
              {ticks.map((m) => <View key={m.at} style={[s.rule, { left: m.x * w }]} />)}
              {r.clips.map((x, i) => {
                // A clip's words go inside it when they fit, else beside it where nothing else sits.
                const wide = Math.max(6, x.w * w); const text = `${x.label}, ${x.days} day${x.days === 1 ? '' : 's'}`; const fits = wide > text.length * 6.6 + 14; const room = (r.clips[i + 1]?.x ?? 1) * w; const after = x.x * w + wide + text.length * 7 < room; const before = !i && x.x * w > text.length * 7 + 12;
                return (
                  <View key={x.label} style={[s.lane, { left: x.x * w }]} accessibilityLabel={`${r.name}: ${text}`}>
                    <View style={[s.clip, { width: wide, backgroundColor: c[x.track] }]}>{fits && <Text numberOfLines={1} style={s.clipText}>{text}</Text>}</View>
                    {!fits && after && <Text numberOfLines={1} style={[s.clipText, { color: c.muted, marginLeft: 6 }]}>{text}</Text>}
                    {!fits && !after && before && <Text numberOfLines={1} style={[s.clipText, { color: c.muted, position: 'absolute', right: '100%', marginRight: 6, width: text.length * 7, maxWidth: text.length * 7, textAlign: 'right' }]}>{text}</Text>}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      {today !== null && <View pointerEvents="none" style={{ position: 'absolute', left: names, right: 0, top: 0, bottom: 0, overflow: 'hidden' }}><View style={[s.head, { left: today * w }]}><View style={s.flag} /></View></View>}
    </View>
  );
}
function Name({ name, color, press }) {
  const row = <>{color && <View style={[s.dot, { backgroundColor: color }]} />}<Text numberOfLines={1} style={s.name}>{name}</Text></>;
  return press ? <Pressable accessibilityRole="link" onPress={press} style={({ hovered }) => [s.track, hovered && { backgroundColor: c.raised }]}>{row}</Pressable> : <View style={s.track}>{row}</View>;
}
const s = StyleSheet.create({
  empty: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  ruler: { height: 24, backgroundColor: c.head },
  tick: { position: 'absolute', top: 5, fontFamily: f.mid, fontSize: 11, color: c.muted },
  track: { height: 32, borderBottomWidth: 1, borderBottomColor: c.desk, flexDirection: 'row', alignItems: 'center', backgroundColor: c.head },
  dot: { width: 3, height: 32 },
  name: { fontFamily: f.mid, fontSize: 12, color: c.muted, marginLeft: 8, flex: 1 },
  lane: { position: 'absolute', top: 3, bottom: 3, flexDirection: 'row', alignItems: 'center' },
  clip: { height: 25, borderRadius: 3, justifyContent: 'center', paddingHorizontal: 7, overflow: 'hidden' },
  clipText: { fontFamily: f.mid, fontSize: 11.5, color: '#fff' },
  rule: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: c.line, opacity: 0.7 },
  head: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: c.gold, alignItems: 'center' },
  flag: { width: 10, height: 10, backgroundColor: c.gold, borderBottomLeftRadius: 5, borderBottomRightRadius: 5 },
});
