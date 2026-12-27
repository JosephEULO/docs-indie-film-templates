// The story guide beside an idea, a script or a plan (module 'story_guide'). It names the method and explains it before it asks, and
// nothing it suggests goes on the page unless the writer presses Keep it. It answers on the writer's own AI key; without one it says so.
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { METHODS, openers, PARTS, serviceOf } from '../../../web/src/lib/guide.js';
import { get, post } from '../lib/api';
import { wentTo } from '../lib/guide';
import { useAction } from '../lib/hooks';
import { joinWords } from '../lib/story';
import { c, f } from '../theme';
import Talk from './Talk';
import { Btn, ErrorNote, T } from './ui';

/**
 * The conversation lives with the screen, not the panel, so closing the panel or folding the phone doesn't lose it. `keep` puts a
 * suggestion on the page and answers false when there's no room. `settle` saves what they've written first, so the guide reads it.
 */
export function useGuide(itemId, { keep, settle, place = 'idea' }) {
  const [talk, setTalk] = useState([]); const [text, setText] = useState(''); const a = useAction(); const live = useRef(talk); const put = (t) => { live.current = t; setTalk(t); };
  const say = (words) => { const t = words.trim(); if (!t || a.busy) return; const was = live.current; put([...was, { me: true, text: t }]); setText(''); a.run(async () => {
    try { await settle?.(); const r = await post(`/api/story/${itemId}/guide`, { talk: live.current, place }); put([...live.current, { ...r.reply, decided: [] }]); } catch (e) { put(live.current.slice(0, was.length)); setText((now) => now || t); throw e; }
  }); };
  const decide = (n, i, kept) => { const ok = !kept || keep(live.current[n].suggestions[i]) !== false; put(live.current.map((m, x) => (x === n ? { ...m, decided: Object.assign([...m.decided], { [i]: !ok ? 'full' : kept ? 'kept' : 'left' }) } : m))); };
  return { talk, text, setText, place, say, send: () => say(text), decide, again: () => put([]), busy: a.busy, error: a.error };
}

export default function Guide({ item, guide, g, style }) {
  const box = useRef(null); const router = useRouter(); const script = item.kind === 'script'; const [service, setService] = useState(guide.service ?? null); const ready = guide.sample || Boolean(service); const name = serviceOf(service)?.name;
  // They may have just added a key, changed it or taken it out on the other screen.
  useFocusEffect(useCallback(() => { let on = true; get('/api/me/ai').then((r) => on && setService(r.keys.find((k) => k.inUse)?.service ?? null), () => {}); return () => { on = false; }; }, []));
  const toKeys = () => router.push('/account/ai'); const code = g.error?.data?.code; const fresh = !g.talk.length;
  // An answer is read from its start, so what they just said goes to the top. Keeping a suggestion doesn't move anything.
  const said = useRef(0); const seen = useRef(g.talk.length); const mine = g.talk.reduce((at, m, n) => (m.me ? n : at), -1);
  const follow = () => { if (seen.current === g.talk.length) return; seen.current = g.talk.length; box.current?.scrollTo({ y: Math.max(0, said.current - 9), animated: true }); };
  return (
    <View style={[{ flex: 1 }, style]}>
      <ScrollView ref={box} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 9 }} keyboardShouldPersistTaps="handled" onContentSizeChange={follow} aria-live="polite">
        {guide.sample && <T kind="small">This is a sample conversation, written by hand.</T>}
        <View style={s.say}><T>{script ? 'What would you like to look at in this script first?' : g.place === 'plan' ? 'Where are you with this story?' : 'What do you want to make a story about?'}</T><T>Tell me any way you like. The {script || g.place === 'plan' ? 'story' : 'idea'} is yours. I explain, I suggest, and you decide what goes on the page.</T></View>
        {!ready && <View style={[s.say, { borderWidth: 1, borderColor: c.gold, backgroundColor: 'transparent' }]}><T kind="strong">The guide answers on your own AI account</T><T>Add a key from Claude, Gemini or OpenAI, whichever you use. Until then it can't answer, and nothing you write is sent anywhere.</T><Btn main onPress={toKeys}>Add your AI key</Btn></View>}
        {ready && fresh && <View style={{ gap: 7 }}>{openers({ script, place: g.place }).map((o) => <Btn key={o} small disabled={g.busy} onPress={() => g.say(o)} style={{ maxWidth: '100%', paddingVertical: 7 }}>{o}</Btn>)}</View>}
        {g.talk.map((m, n) => (m.me ? <View key={n} style={[s.say, s.me]} onLayout={n === mine ? (e) => { said.current = e.nativeEvent.layout.y; } : undefined}><T>{m.text}</T></View> : <Reply key={n} m={m} last={n === g.talk.length - 1 && !g.busy} place={g.place} onPick={(x) => g.say(`Let's go with "${x}".`)} onDecide={(i, kept) => g.decide(n, i, kept)} />))}
        {g.busy && <View style={[s.say, { flexDirection: 'row', alignItems: 'center' }]} accessibilityLabel="Your guide is reading"><ActivityIndicator size="small" color={c.gold} /><T kind="small">Reading and thinking. This can take a minute.</T></View>}
      </ScrollView>
      <View style={s.ask}>
        {g.error && !g.busy && <View style={{ gap: 6 }}><ErrorNote error={g.error} />{['ai_key', 'ai_rights', 'ai_no_key', 'ai_credit', 'ai_model'].includes(code) && <Btn small onPress={toKeys}>Look at your AI key</Btn>}</View>}
        <TextInput accessibilityLabel="Talk to your guide" placeholder={ready ? 'Tell your guide' : 'Add a key first'} placeholderTextColor={c.faint} multiline maxLength={4000} editable={ready} value={g.text} onChangeText={g.setText}
          onKeyPress={(e) => { const k = e.nativeEvent; if (k.key === 'Enter' && k.shiftKey === false && !k.isComposing) { e.preventDefault(); g.send(); } }} style={s.input} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Talk disabled={!ready} color={c.fg} line={c.line} onText={(t) => g.setText((x) => joinWords(x, t))} /><View style={{ flex: 1 }} />{!fresh && !g.busy && <Btn quiet small onPress={g.again} style={{ alignSelf: 'center' }}>Start over</Btn>}<Btn main disabled={!ready || g.busy || !g.text.trim()} onPress={g.send}>Send</Btn></View>
        {ready && <T kind="small">{name && !guide.sample ? `Answers come from ${name}, on your account. ` : ''}The app doesn't keep this conversation, only what you put on your page.</T>}
      </View>
    </View>
  );
}

/** The order is the rule: where it comes from, what that means for this story, the ways to go, words to keep, and only then a question. */
function Reply({ m, last, place, onPick, onDecide }) {
  return (
    <View style={s.say}>
      {m.methods?.length > 0 && <View>{m.methods.map((k) => <T key={k} kind="small" color={c.gold} style={{ fontFamily: f.bold }}>{METHODS[k]}</T>)}</View>}
      {m.explain ? <T>{m.explain}</T> : null}
      {m.choices?.map((x) => (
        <View key={x.title} style={s.card}><T kind="strong">{x.title}</T>{x.method && !m.methods.includes(x.method) ? <T kind="small" color={c.gold}>{METHODS[x.method]}</T> : null}<T>{x.why}</T>{last && <Btn small onPress={() => onPick(x.title)} accessibilityLabel={`Go with ${x.title}`}>Go with this one</Btn>}</View>
      ))}
      {m.report?.map((r) => <View key={r.part} style={{ gap: 4 }}><T kind="strong">{PARTS[r.part]}</T>{r.points.map((p, i) => <View key={i} style={{ flexDirection: 'row', gap: 9 }}><View style={s.dot} /><T style={{ flex: 1 }}>{p}</T></View>)}</View>)}
      {m.suggestions?.map((x, i) => {
        const did = m.decided[i];
        return (
          <View key={i} style={{ gap: 7 }}>
            <View style={s.keep}><T>{x.text}</T></View>
            {did === 'kept' || did === 'left' ? <T kind="small" accessibilityLiveRegion="polite" color={did === 'kept' ? c.ok : undefined}>{did === 'kept' ? wentTo(x.goes, place) : 'Left out'}</T>
              : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Btn small main onPress={() => onDecide(i, true)}>Keep it</Btn><Btn small onPress={() => onDecide(i, false)}>Not this one</Btn></View>}
            {did === 'full' && <T kind="small" color={c.bad}>There's no room left there. Take something out, then keep it.</T>}
          </View>
        );
      })}
      {m.question ? <T>{m.question}</T> : null}
      {m.reminder ? <T kind="small">{m.reminder}</T> : null}
    </View>
  );
}
const s = StyleSheet.create({
  say: { borderRadius: 6, padding: 12, gap: 9, backgroundColor: c.raised },
  me: { backgroundColor: c.goldWash, marginLeft: 28 },
  card: { borderRadius: 4, borderWidth: 1, borderColor: c.line, padding: 10, gap: 6 },
  keep: { borderRadius: 4, padding: 10, backgroundColor: c.desk },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.faint, marginTop: 8 },
  ask: { padding: 12, gap: 8, borderTopWidth: 1, borderTopColor: c.line },
  input: { minHeight: 64, maxHeight: 140, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, color: c.fg, padding: 10, fontFamily: f.body, fontSize: 16, lineHeight: 21, textAlignVertical: 'top' },
});
