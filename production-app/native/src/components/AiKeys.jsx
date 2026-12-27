// Someone's own AI key for the story guide: which service answers, putting a key in, changing it and taking it out. A key is typed here
// by the person it belongs to and never shown again.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SERVICES, serviceOf } from '../../../web/src/lib/guide.js';
import { del, get, post, put } from '../lib/api';
import { dayOf } from '../lib/account';
import { useAction, useLoad } from '../lib/hooks';
import { c } from '../theme';
import { A } from './forms';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const useAiKeys = (on) => useLoad(() => (on ? get('/api/me/ai') : Promise.resolve(null)), [on]);
const WRONG = { key: (n) => `${n} didn't accept this key. Put in a new one.`, credit: (n) => `Your ${n} account has run out of credit. Add some on ${n}'s own site.` };
/** One line for the dashboard: who answers, or that nobody can yet. */
export function aiLine(keys) { const k = keys.find((x) => x.inUse); if (!k) return { say: 'Your story guide needs a key from Claude, Gemini or OpenAI. Your own account there pays for what you ask.', act: 'Add your AI key' }; const { name } = serviceOf(k.service); return k.trouble ? { bad: true, say: WRONG[k.trouble]?.(name) ?? '', act: 'Look at your AI key' } : { say: `${name} answers your story guide, on your own account.`, act: 'Change your AI key' }; }

export default function AiKeys({ r }) {
  const [pick, setPick] = useState(null); const [key, setKey] = useState(''); const [adding, setAdding] = useState(false); const [out, setOut] = useState(''); const [said, say] = useState(''); const a = useAction(); const keys = r.data?.keys;
  if (!keys) return r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn small onPress={r.reload}>Try again</Btn></View> : <Loading />;
  const left = SERVICES.filter((x) => !keys.some((k) => k.service === x.id)); const at = pick ?? left[0]?.id ?? 'claude'; const { name, keys: page, maker } = serviceOf(at); const open = adding || !keys.length; const had = keys.some((k) => k.service === at);
  const did = (words) => { say(words); r.reload(); };
  const add = () => a.run(async () => { const x = await put(`/api/me/ai/${at}`, { key: key.trim() }); setKey(''); setAdding(false); setPick(null); did(x.unchecked ? `Your ${name} key is in, but ${name} didn't answer when we checked it. Try it with your guide.` : `${name} accepted your key. Your guide is ready.`); });
  return (
    <View style={{ gap: 18 }}>
      {keys.length > 0 && <View>{keys.map((k) => { const n = serviceOf(k.service).name; return (
        <View key={k.service} style={s.row}>
          <View style={{ flex: 1, minWidth: 170, gap: 2 }}><T kind="strong">{n}</T><T kind="small">Ends in {k.last4}, added {dayOf(k.addedAt)}</T>{k.trouble ? <T kind="small" color={c.bad}>{WRONG[k.trouble]?.(n)}</T> : k.inUse ? <T kind="small" color={c.ok}>Answers your guide</T> : null}</View>
          {out === k.service ? <View style={s.acts}><Btn small style={{ borderColor: c.bad }} disabled={a.busy} onPress={() => a.run(async () => { await del(`/api/me/ai/${k.service}`); setOut(''); did(`Your ${n} key is gone from the app. You can also switch it off on ${n}'s own page.`); })}>Yes, take it out</Btn><Btn small quiet onPress={() => setOut('')}>Leave it in</Btn></View>
            : <View style={s.acts}>{!k.inUse && <Btn small disabled={a.busy} accessibilityLabel={`Use ${n}`} onPress={() => a.run(async () => { await post(`/api/me/ai/${k.service}/use`); did(`${n} answers your guide now.`); })}>Use this one</Btn>}<Btn small quiet accessibilityLabel={`Change your ${n} key`} onPress={() => { say(''); setPick(k.service); setAdding(true); }}>Change</Btn><Btn small quiet accessibilityLabel={`Take out your ${n} key`} onPress={() => setOut(k.service)}>Take out</Btn></View>}
        </View>); })}</View>}
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}
      {open ? (
        <View style={s.form}>
          <View style={{ gap: 5 }}><T kind="small">Which one do you use?</T><Choice wrap label="AI service" value={at} onChange={(v) => { setPick(v); setKey(''); }} options={SERVICES.map((x) => [x.id, x.name])} /></View>
          <T>Make a key on <A href={page}>{maker === name ? `${name}'s own page` : `${maker}'s page for ${name}`}</A>, then paste it here. It's separate from a {name} chat plan, and {maker} bills your account there for what the guide uses.</T>
          <Field label={had ? `Your new ${name} key` : `Your ${name} key`} value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false} maxLength={400} style={{ marginTop: 0 }} hint="Only you can use it, and nobody can read it here again, you included." />
          <T kind="small">When you ask your guide something, your question and the idea or script you have open go to {maker}, under your account and its terms.</T>
          <View style={s.acts}><Btn main disabled={a.busy || !key.trim()} onPress={add}>{a.busy ? 'Checking…' : had ? 'Change it' : 'Add it'}</Btn>{keys.length > 0 && <Btn quiet onPress={() => { setAdding(false); setKey(''); setPick(null); }}>Never mind</Btn>}</View>
        </View>
      ) : left.length > 0 && <Btn small onPress={() => { say(''); setAdding(true); setPick(left[0].id); }}>Add another service</Btn>}
      <ErrorNote error={a.error} />
    </View>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.soft }, acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }, form: { gap: 14, maxWidth: 520 } });
