// Script & Breakdown: bring in a draft in any script format, then see every scene and what it needs. A tap opens a scene in the panel.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { post } from '../lib/api';
import { useDrop } from '../lib/drop';
import { useAction } from '../lib/hooks';
import { FORMATS, pickScript, readScript } from '../lib/pickScript';
import { draftLine, needsOf, pagesOf, stripOf } from '../lib/scenes';
import { c } from '../theme';
import { BreakItDown, Everything, waitingIn } from './Breakdown';
import { ScriptDone } from './Business';
import { Btn, Choice, ErrorNote, Loading, T } from './ui';

export default function Script({ x }) {
  const { project, canEdit, card, work, changed } = x; const [room, setRoom] = useState(0); const [said, say] = useState(''); const [view, setView] = useState('scenes'); const a = useAction();
  const bring = (file) => a.run(async () => {
    if (!file) return; say(''); const r = await post(`/api/projects/${project.id}/script`, await readScript(file));
    card.show(null); changed(); say(`${r.scenes} ${r.scenes === 1 ? 'scene' : 'scenes'} brought in.`);
  });
  const drop = useDrop(canEdit && Boolean(work.data), bring);
  if (!work.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const { script, scenes, found } = work.data; const roomy = room >= 560;
  const choose = <Btn main={!script} disabled={a.busy} onPress={() => a.run(async () => bring(await pickScript()))}>{a.busy ? 'Reading…' : script ? 'Upload a new draft' : 'Choose a file'}</Btn>;
  return (
    <View key="script" ref={drop} onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 18, maxWidth: 980 }}>
      <View style={{ gap: 8 }}>
        <View style={s.head}><T kind="title" accessibilityRole="header">Script & Breakdown</T>{canEdit && script && choose}</View>
        {script && <T>{script.filename}. {draftLine(script, scenes)}.</T>}
        {script && canEdit && <T kind="small" style={{ maxWidth: 620 }}>A new draft keeps what you've tagged on scenes with the same number.</T>}
        {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}
        {script?.warnings?.length > 0 && <T kind="small" color="#f2b66a">{script.warnings.join(' ')}</T>}
      </View>
      {!script && (canEdit
        ? <View style={s.drop}><T kind="h2">Bring in your script</T><T kind="small" style={{ maxWidth: 520 }}>{FORMATS} It's read on your device, and only its scenes are saved.</T>{choose}</View>
        : <T>No script yet.</T>)}
      <ErrorNote error={a.error || work.error} />
      {scenes.length > 0 && <ScriptDone x={x} />}
      {scenes.length > 0 && found && <BreakItDown x={x} found={found} />}
      {scenes.length > 0 && found && <View style={{ maxWidth: 380 }}><Choice label="Show" options={[['scenes', 'Scene by scene'], ['all', 'Everything it needs']]} value={view} onChange={setView} /></View>}
      {scenes.length > 0 && found && view === 'all' && <Everything x={x} scenes={scenes} found={found} roomy={roomy} />}
      {scenes.length > 0 && !(found && view === 'all') && (
        <View>
          <T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>Scenes</T>
          {scenes.map((z) => {
            const on = card.open?.id === z.id; const needs = needsOf(z).flatMap((g) => g.items.map((i) => i.label)).join(', '); const waits = waitingIn(found, z.number).length;
            return (
              <Pressable key={z.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => card.show({ id: z.id, number: z.number })} style={({ hovered }) => [s.row, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>
                <View style={[s.strip, { backgroundColor: stripOf(z) }]} />
                <T kind="h2" color={on ? c.gold : undefined} style={{ minWidth: 30 }}>{z.number}</T>
                <View style={{ flex: 1.6, minWidth: 0 }}><T kind="strong">{z.heading}</T>{z.summary ? <T kind="small" numberOfLines={2}>{z.summary}</T> : null}{!roomy && needs ? <T kind="small" numberOfLines={1} color={c.faint}>{needs}</T> : null}</View>
                {roomy && <T kind="small" numberOfLines={2} style={{ flex: 1 }}>{needs}</T>}
                {waits > 0 && <View accessibilityLabel={`${waits} suggested`} style={s.waits}><T kind="small" color={c.gold}>{waits} new</T></View>}
                <T kind="small" style={{ minWidth: 36, textAlign: 'right' }}>{pagesOf(z.eighths)}</T>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  drop: { gap: 12, alignItems: 'flex-start', borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, borderRadius: 6, padding: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 9, paddingRight: 8, borderBottomWidth: 1, borderBottomColor: c.soft },
  waits: { borderRadius: 4, borderWidth: 1, borderColor: c.gold, paddingHorizontal: 7, paddingVertical: 2 },
  strip: { width: 6, alignSelf: 'stretch', borderRadius: 1 },
});
