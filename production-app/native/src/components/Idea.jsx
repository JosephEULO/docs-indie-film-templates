// One idea or imported script: a napkin to write on, saved as it's written, and the step that turns it into a project.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFonts } from 'expo-font';
import { Caveat_600SemiBold } from '@expo-google-fonts/caveat/600SemiBold';
import { patch, post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { joinWords, makeSaver, TYPES } from '../lib/story';
import { c, f } from '../theme';
import Talk from './Talk';
import { Btn, Choice, ErrorNote, Field, T } from './ui';

export const paper = { sheet: '#f7f2e4', card: '#f5efdf', fold: '#e3dbc7', ink: '#2b2417', faded: '#5f553f', gold: '#7a5200' };
/** The handwriting loads only with the first napkin, so no other screen waits for it. */
export const useHand = () => (useFonts({ Caveat_600SemiBold })[0] ? 'Caveat_600SemiBold' : f.body);

/** What's written, kept above the panels so it stays put while the layout around it changes. Leaving the screen or the app saves it. */
export function useIdea(item) {
  const hold = useRef(null); const [w, setW] = useState({ title: item.title, body: item.body, status: 'saved', theirs: null, why: '' });
  hold.current ??= makeSaver({ item, onChange: setW, send: (b) => patch(`/api/story/${item.id}`, b) });
  const it = hold.current;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (now) => { if (now !== 'active') it.flush(); });
    const leave = () => { it.flush(); }; if (Platform.OS === 'web') window.addEventListener('pagehide', leave);
    return () => { sub.remove(); if (Platform.OS === 'web') window.removeEventListener('pagehide', leave); it.flush(); };
  }, [it]);
  return { ...w, change: it.change, flush: it.flush, settle: it.settle, keep: (t) => { const { body } = it.now(); it.change({ body: body ? `${body}\n\n${t}` : t }); }, hear: (t) => it.change({ body: joinWords(it.now().body, t) }) };
}

export function Napkin({ item, idea, canEdit, noTitle }) {
  const hand = useHand(); const { height } = useWindowDimensions(); const script = item.kind === 'script';
  const said = { saved: 'Saved', waiting: 'Saving…', saving: 'Saving…', conflict: 'Not saved yet', error: `Not saved. ${idea.why}` }[idea.status];
  return (
    <View style={{ gap: 14 }}>
      <View style={s.napkin}>
        {!script && <View pointerEvents="none" style={s.fold} />}
        {!noTitle && <TextInput accessibilityLabel="Working title" maxLength={120} editable={canEdit} placeholder={canEdit ? 'Working title, if it has one' : 'No working title'} placeholderTextColor="#746a53" value={idea.title} onChangeText={(title) => idea.change({ title })} style={s.title} />}
        <TextInput accessibilityLabel={script ? 'Your notes on this script' : 'Your idea'} multiline scrollEnabled={Platform.OS === 'web'} maxLength={40000} editable={canEdit} placeholderTextColor="#746a53"
          placeholder={!canEdit ? 'Nothing here yet' : script ? 'Your notes on this script' : 'What do you want to make a story about?'} value={idea.body} onChangeText={(body) => idea.change({ body })}
          style={[s.words, { minHeight: script ? 130 : Math.max(120, Math.min(300, height * 0.34)) }, script ? { fontFamily: f.body, fontSize: 16, lineHeight: 24 } : { fontFamily: hand, fontSize: 27, lineHeight: 33 }]} />
        {canEdit && <View style={s.state}><Talk color={paper.faded} onText={idea.hear} /><View style={{ flex: 1 }} /><T kind="small" color={paper.faded} accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>{said}</T>{idea.status === 'error' && <Btn small onPress={idea.flush}>Try again</Btn>}</View>}
      </View>
      {idea.theirs && (
        <View accessibilityRole="alert" style={s.box}>
          <T kind="h2">{idea.theirs.updatedByName || 'Someone'} changed this while you were writing</T><T>{idea.theirs.body || 'They left it empty.'}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}><Btn main onPress={() => idea.settle(true)}>Keep mine</Btn><Btn onPress={() => idea.settle(false)}>Use theirs</Btn></View>
        </View>
      )}
    </View>
  );
}

/** Nothing here is required: a project can start with no title and no format, and both can be picked later. */
export function ToProject({ item, idea }) {
  const router = useRouter(); const [open, setOpen] = useState(false); const [title, setTitle] = useState(''); const [type, setType] = useState(''); const a = useAction();
  if (!open) return <Btn main onPress={() => { setTitle(idea.title); setOpen(true); }}>Turn this {item.kind === 'script' ? 'script' : 'idea'} into a project</Btn>;
  const make = () => a.run(async () => {
    await idea.flush();
    const r = await post(`/api/story/${item.id}/project`, { title: title.trim(), ...(type ? { type } : {}) }).catch((e) => { if (e.data?.code === 'already_project') return e.data; throw e; });
    router.replace(`/project/${r.id}/idea`);
  });
  return (
    <View style={[s.box, { width: '100%' }]}>
      <View><T kind="h2">Turn it into a project</T><T kind="small">You don't have to fill in either one.</T></View>
      <Field label="Working title" maxLength={120} value={title} onChangeText={setTitle} style={{ marginTop: 0 }} />
      <View style={{ gap: 5 }}><T kind="small">What it could be</T><Choice wrap label="What it could be" value={type} onChange={setType} options={[['', 'Decide later'], ...TYPES.map((t) => [t, t])]} /></View>
      <View style={{ flexDirection: 'row', gap: 8 }}><Btn main disabled={a.busy} onPress={make}>{a.busy ? 'Starting…' : 'Start the project'}</Btn><Btn quiet onPress={() => setOpen(false)}>Not yet</Btn></View>
      <ErrorNote error={a.error} />
    </View>
  );
}

export function Scenes({ item }) {
  const [open, setOpen] = useState(false); if (!item.scenes?.length) return null;
  return (
    <View style={[s.box, { gap: 4 }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 36, justifyContent: 'center' }}><T kind="strong">{open ? 'Hide' : 'Show'} the {item.sceneCount} scenes from {item.filename}</T></Pressable>
      {open && item.warnings?.length > 0 && <T kind="small">{item.warnings.join(' ')}</T>}
      {open && item.scenes.map((x, i) => <View key={i} style={s.scene}><T kind="small" style={{ width: 30 }}>{x.number}</T><View style={{ flex: 1 }}><T kind="strong">{x.heading}</T>{(x.summary || x.characters.length > 0) && <T kind="small">{x.summary || x.characters.join(', ')}</T>}</View></View>)}
    </View>
  );
}
const s = StyleSheet.create({
  napkin: { backgroundColor: paper.sheet, borderRadius: 4, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10, gap: 6, overflow: 'hidden' },
  fold: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, backgroundColor: paper.fold },
  title: { fontFamily: f.bold, fontSize: 17, minHeight: 40, color: paper.ink, borderRadius: 3, paddingHorizontal: 6, marginHorizontal: -6, outlineColor: paper.gold },
  words: { color: paper.ink, textAlignVertical: 'top', borderRadius: 3, paddingVertical: 4, paddingHorizontal: 6, marginHorizontal: -6, outlineColor: paper.gold, ...(Platform.OS === 'web' && { fieldSizing: 'content' }) },
  state: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  box: { backgroundColor: c.head, borderWidth: 1, borderColor: c.line, borderRadius: 6, padding: 16, gap: 12 },
  scene: { flexDirection: 'row', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.line },
});
