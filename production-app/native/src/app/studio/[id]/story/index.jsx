// The Story Department: one per studio. Napkin ideas ask for nothing, imported scripts are kept apart, and either can become a project.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { get, patch, post, PREVIEW } from '../../../../lib/api';
import { useAction, useLayout, useLoad } from '../../../../lib/hooks';
import { pickScript, readScript } from '../../../../lib/pickScript';
import { blankOf, dayOf, foldersOf, nameOf } from '../../../../lib/story';
import { studioBar } from '../../../../lib/youGot';
import { c, f } from '../../../../theme';
import { paper, useHand } from '../../../../components/Idea';
import { Btn, ErrorNote, Loading, T } from '../../../../components/ui';
import ListRow from '../../../../components/ListRow';
import PageBar from '../../../../components/PageBar';
import Workspace from '../../../../components/Workspace';

export default function Shelf() {
  const { id, folder } = useLocalSearchParams(); const router = useRouter(); const { layout } = useLayout(); const hand = useHand();
  const s = useLoad(() => get(`/api/studios/${id}/story`), [id]); const a = useAction(); const [room, setRoom] = useState(0); const drop = useRef(null);
  // Coming back from an idea shows it as it is now.
  const first = useRef(true); const { reload } = s; useFocusEffect(useCallback(() => { if (first.current) first.current = false; else reload(); }, [reload]));
  const at = (x) => `/studio/${id}/story/${x}`; const back = { to: `/studio/${id}`, label: 'Back to the studio' };
  const bring = (file) => a.run(async () => { if (file) router.push(at((await post(`/api/studios/${id}/story`, await readScript(file))).id)); });
  const latest = useRef(bring); latest.current = bring;
  const shown = folder === 'scripts' || (folder === 'away' && s.data?.away.length) ? folder : 'napkins'; const canEdit = Boolean(s.data?.canEdit);
  useEffect(() => {   // on a Mac a script can be dropped straight onto the folder
    const el = Platform.OS === 'web' && shown === 'scripts' && canEdit ? drop.current : null; if (!el) return undefined;
    const over = (e) => e.preventDefault(); const letGo = (e) => { e.preventDefault(); latest.current(e.dataTransfer.files[0]); };
    el.addEventListener('dragover', over); el.addEventListener('drop', letGo); return () => { el.removeEventListener('dragover', over); el.removeEventListener('drop', letGo); };
  }, [shown, canEdit]);
  if (!s.data) return <Workspace title="Story Department" back={back}>{s.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={s.error} /><Btn onPress={s.reload}>Try again</Btn></View> : <Loading />}</Workspace>;

  const { studio, napkins, pagesOn } = s.data; const folders = foldersOf(s.data); const here = folders.find((x) => x.id === shown); const blank = blankOf(napkins);
  const newIdea = () => a.run(async () => router.push(at(blank?.id ?? (await post(`/api/studios/${id}/story`, { kind: 'napkin' })).id)));
  const list = here.items.filter((i) => i !== blank); const cards = shown === 'napkins' && canEdit ? [{ id: 'new' }, ...list] : list;
  const beside = layout === 'desk' || layout === 'two-pane'; const pad = layout === 'compact' ? 16 : 24; const inner = room - pad * 2;
  const cols = !room ? 0 : shown === 'napkins' ? Math.max(2, Math.floor((inner + 14) / 194)) : Math.max(1, Math.floor((inner + 14) / 300)); const wide = (inner - 14 * (cols - 1)) / cols;
  const rows = folders.map((x) => <ListRow key={x.id} to={`/studio/${id}/story?folder=${x.id}`} replace on={x.id === shown} count={x.items.filter((i) => i !== blank).length}>{x.label}</ListRow>);

  const card = ({ item: i }) => (
    <View style={{ width: wide }}>
      {i.id === 'new' ? <Pressable accessibilityRole="button" disabled={a.busy} onPress={newIdea} style={({ hovered }) => [st.new, hovered && { borderColor: c.gold }]}><T kind="strong" color={c.gold}>New idea</T><T kind="small" style={{ textAlign: 'center' }}>Say it or type it</T></Pressable>
        : shown === 'napkins' ? (
          <Pressable accessibilityRole="link" accessibilityLabel={nameOf(i)} onPress={() => router.push(at(i.id))} style={({ hovered }) => [st.nap, hovered && { backgroundColor: '#fffaf0' }]}>
            <View pointerEvents="none" style={[st.fold, { left: '50%', top: 0, bottom: 0, width: 1 }]} /><View pointerEvents="none" style={[st.fold, { top: '50%', left: 0, right: 0, height: 1 }]} />
            <Text numberOfLines={wide > 170 ? 5 : 4} maxFontSizeMultiplier={1.3} style={{ fontFamily: hand, fontSize: 21, lineHeight: 24, color: paper.ink }}>{i.title || i.body || 'Nothing on this one yet'}</Text>
            <Text style={[st.when, i.project && { color: paper.gold, fontFamily: f.bold }]}>{i.project ? 'Now a project' : dayOf(i.updatedAt)}</Text>
          </Pressable>
        ) : shown === 'scripts' ? (
          <Pressable accessibilityRole="link" onPress={() => router.push(at(i.id))} style={({ hovered }) => [st.script, hovered && { borderColor: c.faint }]}><T kind="strong">{nameOf(i)}</T><T kind="small">{i.sceneCount} scenes{i.pageCount ? `, ${i.pageCount} pages` : ''}</T><T kind="small">{i.project ? 'Now a project' : `Brought in ${dayOf(i.createdAt)}`}</T></Pressable>
        ) : (
          <View style={st.script}><T kind="strong">{nameOf(i)}</T><T kind="small">{i.kind === 'script' ? 'Imported script' : 'Napkin idea'}</T>{canEdit && <Btn small disabled={a.busy} style={{ marginTop: 6 }} onPress={() => a.run(async () => { await patch(`/api/story/${i.id}`, { away: false }); await s.reload(); })}>Bring back</Btn>}</View>
        )}
    </View>
  );
  const top = (
    <View style={{ gap: 14, marginBottom: 16 }}>
      <T kind="title" accessibilityRole="header">{here.label}</T><ErrorNote error={a.error} />
      {shown === 'scripts' && canEdit && (
        <View ref={drop} style={[st.drop, layout === 'compact' && { flexDirection: 'column', alignItems: 'flex-start' }]}>
          <View style={{ flexShrink: 1, gap: 4 }}><T kind="h2">Bring in a script you already wrote</T><T kind="small">Final Draft, Fountain, Highland, Fade In, Celtx, Word, RTF{Platform.OS === 'web' && !PREVIEW ? ', PDF' : ''} or plain text. It's read on your device, and its scenes are saved here.</T></View>
          <Btn main disabled={a.busy} onPress={() => a.run(async () => bring(await pickScript()))}>{a.busy ? 'Reading…' : 'Choose a file'}</Btn>
        </View>
      )}
      {!cards.length && !canEdit && <T kind="small">{shown === 'scripts' ? 'No scripts here yet.' : 'No ideas here yet.'}</T>}
    </View>
  );
  return (
    <Workspace title="Story Department" under={studio.name} back={{ ...back, label: `Back to ${studio.name}` }} left={beside ? { label: 'Folders', body: <View>{rows}</View> } : null}
      bar={pagesOn ? (x) => <PageBar current="story" to={studioBar(id, { story: true, list: s.data.listOn })} {...x} /> : null}>
      {!beside && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingTop: 6 }}>{rows}</ScrollView>}
      <View style={{ flex: 1 }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        {cols > 0 && <FlatList key={`${shown}-${cols}`} data={cards} numColumns={cols} keyExtractor={(i) => i.id} renderItem={card} ListHeaderComponent={top} columnWrapperStyle={cols > 1 ? { gap: 14 } : undefined} contentContainerStyle={{ padding: pad, paddingBottom: 40, gap: 14 }} />}
      </View>
    </Workspace>
  );
}
const st = StyleSheet.create({
  nap: { aspectRatio: 1, borderRadius: 3, padding: 14, justifyContent: 'space-between', gap: 8, overflow: 'hidden', backgroundColor: paper.card },
  new: { aspectRatio: 1, borderRadius: 3, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.faint, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 10 },
  fold: { position: 'absolute', backgroundColor: paper.fold },
  when: { fontFamily: f.mid, fontSize: 12, color: paper.faded },
  script: { flex: 1, gap: 4, padding: 15, borderWidth: 1, borderColor: c.line, borderLeftWidth: 5, borderLeftColor: '#e9e1cc', borderRadius: 5, backgroundColor: c.head },
  drop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, borderRadius: 6 },
});
