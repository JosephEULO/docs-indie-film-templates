// The project's own dates, laid out like clips on a timeline: a track for each page, months along the top, and a gold line on today.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { scheduleOf } from '../lib/schedule';
import { c, f } from '../theme';
import { T } from './ui';

const TRACKS = [['prep', 'Prep'], ['shoot', 'Shoot'], ['post', 'Post'], ['delivery', 'Delivery']];
export default function Schedule({ project, narrow }) {
  const [w, setW] = useState(0); const names = narrow ? 62 : 104;
  const plan = scheduleOf(project);
  if (!plan) return <View style={s.empty}><T kind="small" color={c.fg}>No shoot dates yet.</T><T kind="small" style={{ flexShrink: 1 }}>Once {project ? project.title : 'a project'} has shoot dates, its schedule shows here.</T></View>;
  return (
    <View style={{ height: 24 + 32 * 4 + 1, flexDirection: 'row' }}>
      <View style={{ width: names }}>
        <View style={s.ruler} />
        {TRACKS.map(([t, l]) => <View key={t} style={s.track}><View style={[s.dot, { backgroundColor: c[t] }]} /><Text numberOfLines={1} style={s.name}>{l}</Text></View>)}
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <View style={s.ruler}>{plan.ticks.map((t) => <Text key={t.at} numberOfLines={1} style={[s.tick, { left: t.x * w + 5 }]}>{t.label}</Text>)}</View>
        {TRACKS.map(([t, l]) => (
          <View key={t} style={[s.track, { backgroundColor: c.panel }]}>
            {plan.ticks.map((m) => <View key={m.at} style={[s.rule, { left: m.x * w }]} />)}
            {plan.clips.filter((x) => x.track === t).map((x) => {
              const wide = Math.max(6, x.w * w); const text = `${x.label}, ${x.days} day${x.days === 1 ? '' : 's'}`; const fits = wide > text.length * 6.6 + 14; const after = x.x * w + wide + text.length * 7 < w;
              return (
                <View key={x.label} style={[s.lane, { left: x.x * w }]} accessibilityLabel={text}>
                  <View style={[s.clip, { width: wide, backgroundColor: c[t] }]}>{fits && <Text numberOfLines={1} style={s.clipText}>{text}</Text>}</View>
                  {!fits && after && <Text numberOfLines={1} style={[s.clipText, { color: c.muted, marginLeft: 6 }]}>{text}</Text>}
                  {!fits && !after && <Text numberOfLines={1} style={[s.clipText, { color: c.muted, position: 'absolute', right: '100%', marginRight: 6, width: text.length * 7, textAlign: 'right' }]}>{text}</Text>}
                </View>
              );
            })}
          </View>
        ))}
        {plan.today !== null && <View pointerEvents="none" style={[s.head, { left: plan.today * w }]}><View style={s.flag} /></View>}
      </View>
    </View>
  );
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
