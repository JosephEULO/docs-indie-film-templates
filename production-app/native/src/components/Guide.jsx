// The guide's place beside an idea (module 'story_guide'). A reply can carry `source` (the method and who wrote it), `explain`,
// `question` and `keep` (words it suggests). The source comes first, and nothing goes on the page unless the writer presses Keep it.
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { joinWords } from '../lib/story';
import { c, f } from '../theme';
import Talk from './Talk';
import { Btn, ErrorNote, T } from './ui';

/** The conversation lives with the screen, not the panel, so closing the panel or folding the phone doesn't lose it. */
export function useGuide(itemId, onKeep) {
  const [talk, setTalk] = useState([]); const [text, setText] = useState(''); const a = useAction();
  const send = () => { const t = text.trim(); if (!t || a.busy) return; a.run(async () => {
    const mine = [...talk, { me: true, text: t }]; setTalk(mine); setText('');
    try { const r = await post(`/api/story/${itemId}/guide`, { text: t, turn: talk.filter((x) => x.me).length }); setTalk([...mine, r.reply]); } catch (e) { setTalk(talk); setText(t); throw e; }
  }); };
  const decide = (n, kept) => { if (kept) onKeep(talk[n].keep); setTalk(talk.map((x, i) => (i === n ? { ...x, decided: kept ? 'On your page' : 'Left out' } : x))); };
  return { talk, text, setText, send, decide, busy: a.busy, error: a.error };
}

export default function Guide({ item, guide, g, style }) {
  const box = useRef(null); const script = item.kind === 'script'; const ready = guide.connected;
  return (
    <View style={[{ flex: 1 }, style]}>
      <ScrollView ref={box} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 9 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => g.talk.length && box.current?.scrollToEnd({ animated: true })} aria-live="polite">
        {guide.sample && <T kind="small">This is a sample conversation.</T>}
        <View style={s.say}><T>{script ? 'What would you like to look at in this script first?' : 'What do you want to make a story about?'}</T><T>Tell me any way you like. The {script ? 'story' : 'idea'} is yours. I explain, I suggest, and you decide what goes on the page.</T></View>
        {g.talk.map((m, n) => (m.me ? <View key={n} style={[s.say, s.me]}><T>{m.text}</T></View> : (
          <View key={n} style={s.say}>
            {m.source && <T kind="small" color={c.gold} style={{ fontFamily: f.bold }}>{m.source}</T>}
            {m.explain && <T>{m.explain}</T>}{m.question && <T>{m.question}</T>}
            {m.keep && <><View style={s.keep}><T>{m.keep}</T></View>{m.decided ? <T kind="small">{m.decided}</T> : <View style={{ flexDirection: 'row', gap: 8 }}><Btn small main onPress={() => g.decide(n, true)}>Keep it</Btn><Btn small onPress={() => g.decide(n, false)}>Not this one</Btn></View>}</>}
          </View>)))}
      </ScrollView>
      <View style={s.ask}>
        {!ready && <T kind="small">The guide isn't connected yet, so it can't answer. Nothing is sent anywhere.</T>}
        <TextInput accessibilityLabel="Talk to your guide" placeholder={ready ? 'Tell your guide' : 'Not connected yet'} placeholderTextColor={c.faint} multiline maxLength={4000} editable={ready} value={g.text} onChangeText={g.setText}
          onKeyPress={(e) => { const k = e.nativeEvent; if (k.key === 'Enter' && k.shiftKey === false && !k.isComposing) { e.preventDefault(); g.send(); } }} style={s.input} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Talk disabled={!ready} color={c.fg} line={c.line} onText={(t) => g.setText((x) => joinWords(x, t))} /><View style={{ flex: 1 }} /><Btn main disabled={!ready || g.busy || !g.text.trim()} onPress={g.send}>Send</Btn></View>
        <ErrorNote error={g.error} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  say: { borderRadius: 6, padding: 12, gap: 8, backgroundColor: c.raised },
  me: { backgroundColor: c.goldWash, marginLeft: 28 },
  keep: { borderRadius: 4, padding: 10, backgroundColor: c.desk },
  ask: { padding: 12, gap: 8, borderTopWidth: 1, borderTopColor: c.line },
  input: { minHeight: 64, maxHeight: 140, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, color: c.fg, padding: 10, fontFamily: f.body, fontSize: 16, lineHeight: 21, textAlignVertical: 'top' },
});
