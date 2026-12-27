// The AI breakdown (module 'ai_breakdown') inside Script & Breakdown: having the script read, what it found in each scene with a yes and a
// no beside every line, and everything the film needs in one list. Nothing here becomes a tag by itself.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { byKind } from '../../../web/src/lib/breakdown.js';
import { post, put } from '../lib/api';
import { many } from '../lib/calls';
import { useAction } from '../lib/hooks';
import { CATS } from '../lib/scenes';
import { c, f } from '../theme';
import { Btn, ErrorNote, T } from './ui';

const needsKey = (e) => /^ai_(key|credit|no_key|rights|model)$/.test(e?.data?.code ?? '');
export const waitingIn = (ideas, number) => (ideas?.ideas ?? []).filter((i) => i.said === '' && (number === undefined || i.scene === number));

/** The box above the scenes: how much has been read, the button that reads the rest, and what's waiting for an answer. */
export function BreakItDown({ x, found }) {
  const { project, changed, card, work } = x; const router = useRouter(); const [run, setRun] = useState(null); const [error, setError] = useState(null); const here = useRef(true); const stop = useRef(false); useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const { guide, of, unread, changed: moved, canEdit } = found; const left = unread.length + moved.length; const waiting = waitingIn(found); if (!canEdit) return null;
  const read = async () => {
    setError(null); stop.current = false; let to = left; setRun({ of: left, done: 0 });
    // A few scenes at a time, so what's been read is kept if the app is closed halfway. A turn that gets nowhere ends it.
    try { while (to > 0 && here.current && !stop.current) { const r = await post(`/api/projects/${project.id}/breakdown`, {}); const next = r.unread.length + r.changed.length; if (here.current) { setRun((o) => o && { ...o, done: o.of - next }); changed(); } if (next >= to) break; to = next; } } catch (e) { if (here.current) setError(e); }
    if (here.current) setRun(null);
  };
  const first = () => { const n = work.data.scenes.find((z) => waiting.some((i) => i.scene === z.number)); if (n) card.show({ id: n.id, number: n.number }); };
  const all = of - unread.length;
  return (
    <View style={s.box}>
      <T kind="h2" accessibilityRole="header">Break it down with AI</T>
      {guide.sample && <T kind="small">These sample suggestions were written by hand. No AI read this script.</T>}
      {!guide.on ? <T>This uses the story guide, and that's switched off for this project. A producer can switch it on under Modules.</T>
        : !guide.connected ? <><T>It runs on your own AI account. Add a key from Claude, Gemini or OpenAI, and until then your script isn't sent anywhere. You can always tag scenes yourself.</T><Btn main onPress={() => router.push('/account/ai')}>Add your AI key</Btn></>
        : run ? (
          <View style={{ gap: 10 }} accessibilityLiveRegion="polite">
            <View style={s.row}><ActivityIndicator size="small" color={c.gold} /><T style={{ flexShrink: 1 }}>{run.done ? `${run.done} of ${many(run.of, 'scene')} read` : `Reading ${many(run.of, 'scene')}`}. You can start on the ones that are done.</T></View>
            <View style={s.bar}><View style={[s.fill, { width: `${Math.max(3, (run.done / run.of) * 100)}%` }]} /></View><Btn small quiet style={{ marginLeft: -12 }} onPress={() => { stop.current = true; }}>Stop here</Btn>
          </View>)
        : (
          <>
            <T style={{ maxWidth: 620 }}>{!all ? 'It reads each scene, suggests what it needs, and points out what would be hard to get, with a way around it. Nothing is tagged until you say yes.' : moved.length ? `${many(moved.length, 'scene')} changed since ${moved.length === 1 ? 'it was' : 'they were'} read.` : unread.length ? `${all} of ${many(of, 'scene')} read.` : waiting.length ? `Every scene has been read. ${many(waiting.length, 'suggestion')} in ${many(new Set(waiting.map((i) => i.scene)).size, 'scene')} ${waiting.length === 1 ? 'is' : 'are'} waiting for a yes or a no.` : 'Every scene has been read, and you\'ve answered everything it found.'}</T>
            <View style={s.row}>{left > 0 && <Btn main={!waiting.length} onPress={read}>{!all ? 'Break it down' : moved.length && !unread.length ? `Read ${moved.length === 1 ? 'it' : 'them'} again` : 'Read the rest'}</Btn>}{waiting.length > 0 && <Btn main onPress={first}>Go through them</Btn>}</View>
          </>)}
      {error && <View style={{ gap: 8 }}><ErrorNote error={error} />{needsKey(error) && <Btn small onPress={() => router.push('/account/ai')}>Open your AI key</Btn>}</View>}
    </View>
  );
}

/** In a scene's panel: what was found there, with a yes and a no for each. */
export function Suggested({ x, found, z }) {
  const a = useAction(); const router = useRouter(); const mine = found.ideas.filter((i) => i.scene === z.number); const things = mine.filter((i) => i.kind !== 'flag'); const flags = mine.filter((i) => i.kind === 'flag'); const { canEdit, guide, unread, changed } = found; const fresh = unread.includes(z.number); const at = `/api/projects/${x.project.id}/breakdown`;
  const say = (list, yes) => a.run(async () => { await put(at, { ids: list.map((i) => i.id), yes }); x.changed(); }); const groups = CATS.map(([id, label]) => [label, things.filter((i) => i.kind === id)]).filter(([, l]) => l.length);
  const again = canEdit && guide.on && guide.connected && (fresh || changed.includes(z.number)); if (!mine.length && !again) return null;
  const all = x.work.data.scenes; const here = all.findIndex((y) => y.id === z.id); const next = [...all.slice(here + 1), ...all.slice(0, here)].find((y) => waitingIn(found, y.number).length);
  return (
    <View style={waitingIn(found, z.number).length || again ? s.found : { gap: 14 }}>
      {things.length > 0 && (
        <View style={{ gap: 10 }}>
          <T kind="strong" accessibilityRole="header">Suggested for this scene</T>
          {groups.map(([label, list]) => (
            <View key={label} style={{ gap: 4 }}><T kind="small">{label}</T>
              {list.map((i) => (
                <View key={i.id} style={s.idea}><View style={{ flex: 1, minWidth: 0 }}><T>{i.label}</T>{i.have ? <T kind="small" color={c.ok}>On your list: {i.have}</T> : null}</View>
                  {canEdit && <><Yes name={i.label} busy={a.busy} onPress={() => say([i], true)} /><No name={i.label} busy={a.busy} onPress={() => say([i], false)} /></>}</View>))}
            </View>))}
          {canEdit && things.length > 1 && <Btn small disabled={a.busy} onPress={() => say(things, true)}>{`Yes to all ${things.length}`}</Btn>}
        </View>)}
      {flags.map((i) => (
        <View key={i.id} style={s.flag}>
          <T kind="strong">{i.said ? 'Still to work out: ' : 'Hard to get: '}{i.label}</T><T>{i.why}</T>{i.instead ? <T><Text style={{ fontFamily: f.bold }}>Another way: </Text>{i.instead}</T> : null}
          {canEdit && (i.said ? <Btn small disabled={a.busy} onPress={() => say([i], true)}>It's sorted</Btn> : <View style={s.row}><Btn small disabled={a.busy} onPress={() => say([i], true)}>We can get it</Btn><Btn small disabled={a.busy} onPress={() => say([i], false)}>We can't</Btn></View>)}
        </View>))}
      {again && <Btn small disabled={a.busy} onPress={() => a.run(async () => { await post(at, { scene: z.number }); x.changed(); })}>{a.busy ? 'Reading this scene' : fresh ? 'Have AI read this scene' : 'It changed, so read it again'}</Btn>}
      {!waitingIn(found, z.number).length && next && !again && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.card.show({ id: next.id, number: next.number })}>Go to the next one waiting</Btn>}
      <ErrorNote error={a.error} />{needsKey(a.error) && <Btn small onPress={() => router.push('/account/ai')}>Open your AI key</Btn>}
    </View>
  );
}
const Yes = ({ name, busy, onPress }) => <Pressable accessibilityRole="button" accessibilityLabel={`Yes, ${name}`} disabled={busy} onPress={onPress} style={({ hovered }) => [s.yes, hovered && { backgroundColor: c.gold }, busy && { opacity: 0.6 }]}>{({ hovered }) => <Text style={[s.yesText, hovered && { color: c.goldInk }]}>Yes</Text>}</Pressable>;
const No = ({ name, busy, onPress }) => <Pressable accessibilityRole="button" accessibilityLabel={`No, ${name}`} disabled={busy} onPress={onPress} style={({ hovered }) => [s.yes, { borderColor: c.line }, hovered && { backgroundColor: c.raised }, busy && { opacity: 0.6 }]}><Text style={[s.yesText, { color: c.muted }]}>No</Text></Pressable>;

/** Everything the film needs, a kind at a time, each with the scenes it's in. */
export function Everything({ x, scenes, found, roomy }) {
  const groups = byKind(scenes, CATS); const { card } = x; const stuck = found.ideas.filter((i) => i.kind === 'flag' && i.said === 'no'); const at = new Map(scenes.map((z) => [z.number, z]));
  if (!groups.length) return <T>Nothing is tagged yet.</T>;
  return (
    <View style={{ gap: 24 }}>
      {stuck.length > 0 && (
        <View><View style={s.kind}><T kind="h2" accessibilityRole="header">Still to work out</T><T kind="small">{stuck.length}</T></View>
          {stuck.map((i) => { const z = at.get(i.scene); return <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={`${i.label}, scene ${i.scene}`} disabled={!z} onPress={() => card.show({ id: z.id, number: z.number })} style={({ hovered }) => [s.thing, { gap: 2 }, hovered && { backgroundColor: c.raised }]}><T kind="strong">{i.label}, scene {i.scene}</T>{i.instead ? <T kind="small">{i.instead}</T> : null}</Pressable>; })}
        </View>)}
      {groups.map((g) => (
        <View key={g.id}><View style={s.kind}><T kind="h2" accessibilityRole="header">{g.label}</T><T kind="small">{g.list.length}</T></View>
          {g.list.map((i) => (
            <View key={i.name} style={[s.thing, roomy ? { flexDirection: 'row', alignItems: 'center' } : null]}><T style={roomy ? { flex: 1 } : null}>{i.name}</T>
              <View style={[s.row, { gap: 6 }, roomy && { flex: 1.2 }]}>{i.scenes.map((z) => <Pressable key={z.id} accessibilityRole="button" accessibilityLabel={`Scene ${z.number}, ${z.heading}`} hitSlop={5} onPress={() => card.show({ id: z.id, number: z.number })} style={({ hovered }) => [s.num, (hovered || card.open?.id === z.id) && { borderColor: c.gold }]}><Text maxFontSizeMultiplier={1.3} style={s.numText}>{z.number}</Text></Pressable>)}</View></View>))}
        </View>))}
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 10, padding: 16, borderRadius: 6, backgroundColor: c.head, maxWidth: 760 }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, bar: { height: 6, borderRadius: 3, backgroundColor: c.desk, overflow: 'hidden' }, fill: { height: 6, borderRadius: 3, backgroundColor: c.gold },
  found: { gap: 14, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.gold, backgroundColor: c.goldWash }, idea: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }, flag: { gap: 6, padding: 12, borderRadius: 5, backgroundColor: c.panel, borderWidth: 1, borderColor: c.line },
  yes: { minWidth: 48, height: 38, borderRadius: 5, borderWidth: 1, borderColor: c.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }, yesText: { fontFamily: f.bold, fontSize: 14, color: c.gold },
  kind: { flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingBottom: 4 }, thing: { gap: 6, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.soft }, num: { minWidth: 34, height: 30, borderRadius: 4, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }, numText: { fontFamily: f.display, fontSize: 14, color: c.fg },
});
