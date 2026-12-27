// The panel beside Script & Breakdown: one scene, what it needs, and its page of the script.
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { del, post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { useKept } from '../lib/project';
import { CATS, needsOf, pageOf, pagesOf } from '../lib/scenes';
import { c } from '../theme';
import { Suggested } from './Breakdown';
import { Pick } from './forms';
import { Icon } from './icons';
import { SceneLook } from './VisionParts';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

const mono = Platform.select({ ios: 'Courier', android: 'monospace', default: '"Courier Prime", "Courier New", Courier, monospace' });

export default function SceneCard({ x, open }) {
  const { canEdit, work, changed, card } = x; const a = useAction(); const [cat, setCat] = useState('props'); const [label, setLabel, clear] = useKept(x, `tag:${open.id}`, '');
  const all = work.data?.scenes; if (!all) return <Loading />;
  const at = all.findIndex((z) => z.id === open.id); const z = all[at]; if (!z) return <T>That scene isn't in this draft.</T>;
  const needs = needsOf(z); const go = (n) => { const to = all[n]; if (to) card.show({ id: to.id, number: to.number }); };
  const add = () => a.run(async () => { await post(`/api/scenes/${z.id}/items`, { category: cat, label }); clear(); changed(); });
  return (
    <View style={{ gap: 16 }}>
      <View><T kind="h2">{z.heading}</T><T kind="small">{pagesOf(z.eighths)} {z.eighths > 8 ? 'pages' : 'page'}</T></View>
      <SceneLook looks={work.data.looks} number={z.number} />
      {work.data.found && <Suggested x={x} found={work.data.found} z={z} />}
      <View style={{ gap: 12 }}>
        <T kind="strong" accessibilityRole="header">What it needs</T>
        {needs.map((g) => (
          <View key={g.id} style={{ gap: 6 }}><T kind="small">{g.label}</T>
            <View style={s.chips}>{g.items.map((i) => (
              <View key={i.id} style={s.chip}><T style={{ flexShrink: 1 }}>{i.label}</T>
                {canEdit && <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${i.label}`} hitSlop={{ top: 6, bottom: 6, right: 8 }} disabled={a.busy} onPress={() => a.run(async () => { await del(`/api/breakdown/${i.id}`); changed(); })} style={s.off}><Icon name="close" size={14} color={c.muted} /></Pressable>}</View>))}</View>
          </View>
        ))}
        {!needs.length && <T kind="small">Nothing tagged yet.</T>}
        {canEdit && (
          <View style={s.add}>
            <Pick label="Kind" value={cat} options={CATS} onChange={setCat} style={{ marginTop: 0 }} />
            <Field label="What the scene needs" value={label} onChangeText={setLabel} maxLength={80} returnKeyType="done" submitBehavior="submit" onSubmitEditing={() => { if (label.trim() && !a.busy) add(); }} style={{ marginTop: 0 }} />
            <Btn disabled={a.busy || !label.trim()} onPress={add}>Tag it</Btn>
          </View>
        )}
        <ErrorNote error={a.error} />
      </View>
      {z.body ? (
        <View style={s.page} accessibilityLabel={`Scene ${z.number} from the script`}>
          {pageOf(z.body).map((p, i) => (p.kind === 'speech'
            ? <View key={i}><Text selectable style={[s.type, { marginLeft: '34%' }]}>{p.who}</Text><Text selectable style={[s.type, { marginLeft: '17%', marginRight: '13%' }]}>{p.text}</Text></View>
            : <Text key={i} selectable style={[s.type, p.kind === 'heading' && { fontWeight: '700' }]}>{p.text}</Text>))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Btn small disabled={at === 0} onPress={() => go(at - 1)}>Scene before</Btn><Btn small disabled={at === all.length - 1} onPress={() => go(at + 1)}>Next scene</Btn>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, chip: { flexDirection: 'row', alignItems: 'center', minHeight: 34, maxWidth: '100%', paddingHorizontal: 11, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.head },
  off: { marginLeft: 6, marginRight: -6, width: 26, height: 32, alignItems: 'center', justifyContent: 'center' },
  add: { gap: 10, backgroundColor: c.head, borderRadius: 6, padding: 12 },
  page: { backgroundColor: '#f6f1e4', borderRadius: 3, paddingVertical: 20, paddingHorizontal: 18, gap: 14 }, type: { fontFamily: mono, fontSize: 13.5, lineHeight: 19, color: '#26221b' },
});
