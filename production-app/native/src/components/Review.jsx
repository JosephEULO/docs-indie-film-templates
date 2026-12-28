// Reviewing and locking a script (module 'review_lock'), beside the page. The review sits next to the writing, so they fix a thing, look at
// the note, and send it again. It never changes a word itself. The lock is the writer's, and there's no taking it off.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { METHODS } from '../../../web/src/lib/guide.js';
import { FITS, isShut, NOTES, SCORED, verdictOf } from '../../../web/src/lib/review.js';
import * as SP from '../../../web/src/lib/screenplay.js';
import { when } from '../lib/calls';
import { sceneAt } from '../lib/editor';
import { useAction } from '../lib/hooks';
import { gone, howFar } from '../lib/review';
import { c, f } from '../theme';
import { ScriptDone } from './Business';
import { Ask } from './DayExtras';
import { Check, Pick } from './forms';
import { Btn, ErrorNote, Loading, T } from './ui';

const ANY = [['', 'The one that fits it best'], ...Object.entries(METHODS)];
const H = (p) => <T kind="h2" accessibilityRole="header" {...p} />;
const Swatch = ({ name }) => <View style={[s.swatch, { backgroundColor: SP.revisionTint(name), borderColor: SP.revisionInk(name) }]} />;

/** The panel's facts, loaded once for the script and kept with it. */
function useReviewOf(ed, w) { const a = useAction(); const load = () => a.run(ed.loadReview); useEffect(() => { if (!w.review) load(); }, [ed]);   // eslint-disable-line react-hooks/exhaustive-deps
  return w.review ? null : a.error ? <View style={{ gap: 10 }}><ErrorNote error={a.error} /><Btn small onPress={load}>Try again</Btn></View> : <Loading />; }

export function ReviewTool({ x, ed, w, away }) {
  const wait = useReviewOf(ed, w); const router = useRouter(); const [seen, setSeen] = useState(null); const [method, setMethod] = useState(null); const [drop, setDrop] = useState(false); const a = useAction(); const had = useRef(undefined);
  if (wait) return wait; const { reviews, guide, canReview, asks, storyOn } = w.review;
  if (!canReview) return <T>Reviews are for the people writing the script. A producer can make you an editor if you write in it.</T>;
  if (!guide.on) return <T>A review uses the story guide, and that's switched off for this project. A producer can switch it on under Modules.</T>;
  if (had.current === undefined) had.current = reviews[0]?.id ?? null;
  const at = Math.max(0, reviews.findIndex((r) => r.id === seen)); const r = reviews[at]; const before = reviews[at + 1]; const busy = w.reviewing === 'script'; const way = method ?? reviews[0]?.method ?? ''; const go = () => { setSeen(null); ed.askReview('script', way); };
  const here = sceneAt(w.els, w.focusId); const scene = w.info.scenes.find((q) => q.id === here && !q.omitted); const written = w.info.scenes.some((q) => !q.omitted); const shut = isShut(w.meta);
  const to = (n) => { const id = [...w.info.numbers].find(([, v]) => v === n)?.[0]; return id && !w.els.find((e) => e.id === id)?.omitted ? () => { ed.goTo(id); away(); } : null; };
  const failed = w.trouble && !w.reviewing && (w.trouble.about === 'script' ? 'script' : 'scene');
  const trouble = (what) => failed === what && <View style={{ gap: 8 }}><ErrorNote error={w.trouble} />{/^ai_(key|credit|no_key|rights|model)$/.test(w.trouble.data?.code ?? '') && <Btn small onPress={() => router.push('/account/ai')}>Open your AI key</Btn>}</View>;
  return (
    <View style={{ gap: 14 }}>
      {guide.sample && <T kind="small">These sample reviews were written by hand. No AI read this script.</T>}
      {w.check && <SceneCheck k={w.check} ed={ed} to={to(w.check.number)} />}
      {!r && <View style={{ gap: 6 }}><H>When your draft is done</H><T>Have the whole script read. You get a score, what's working, what isn't, and how to strengthen it. Fix what you agree with, then send it again, as often as you like.</T></View>}
      {r && <Score r={r} before={before} latest={at === 0} changed={at === 0 && w.meta.version > r.version} />}
      {!guide.connected ? <View style={s.card}><T kind="strong">A review runs on your own AI account</T><T>Add a key from Claude, Gemini or OpenAI, whichever you use. Until then your script isn't sent anywhere.</T><Btn main onPress={() => router.push('/account/ai')}>Add your AI key</Btn></View> : at === 0 && (
        <View style={{ gap: 8 }}>
          <Pick label="Judge it by" value={way} options={ANY} onChange={setMethod} disabled={busy} />
          <Btn main disabled={Boolean(w.reviewing) || !written} onPress={go}>{r ? 'Review it again' : 'Review my draft'}</Btn>
          {busy ? <View style={s.busy} accessibilityLiveRegion="polite"><ActivityIndicator size="small" color={c.gold} /><T kind="small" style={{ flex: 1 }}>Reading the whole script. This can take a few minutes, and you can keep writing.</T></View> : r && r.id !== had.current ? <T kind="small" accessibilityLiveRegion="polite">Your new score is {r.score}. It's at the top, and the notes are below.</T> : !written ? <T kind="small">Write a scene first, with a heading like INT. KITCHEN - NIGHT.</T> : null}
        </View>)}
      {trouble('script')}
      {r && <Report r={r} to={to} />}
      {reviews.length > 1 && <View style={s.part}><H>{at ? 'All your reviews' : 'Earlier reviews'}</H>{reviews.map((q, i) => (i !== at) && <Pressable key={q.id} accessibilityRole="button" onPress={() => setSeen(q.id)} style={({ hovered }) => [s.row, hovered && { backgroundColor: c.raised }]}><Text style={s.old}>{q.score}</Text><T style={{ flex: 1 }}>{i === 0 ? 'The latest, ' : ''}{when(q.askedAt)}{q.askedByName ? `, ${q.askedByName}` : ''}</T></Pressable>)}</View>}
      {r && (r.mine || w.review.isWriter) && (drop ? <Ask title="Take this review away?" yes="Take it away" no="Keep it" busy={a.busy} onNo={() => setDrop(false)} onYes={() => a.run(async () => { await ed.dropReview(r.id); setDrop(false); setSeen(null); })}><T kind="small">Nobody can see it after that. The script stays as it is.</T></Ask> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setDrop(true)}>Take this review away</Btn>)}
      <ErrorNote error={a.error} />
      {guide.connected && !shut && (
        <View style={s.part}>
          <H>One scene at a time</H>
          <T kind="small">{storyOn ? 'See whether a scene fits the story path you set down in your beats.' : 'See whether a scene fits the story so far.'}</T>
          <Btn small disabled={Boolean(w.reviewing) || !scene} onPress={() => ed.askReview(scene.id)}>{w.reviewing && !busy ? 'Reading the scene' : scene ? `Check scene ${scene.number}` : 'Tap a scene to check it'}</Btn>
          {trouble('scene')}
          <Check label="Ask me each time I finish a scene" on={asks} disabled={a.busy} onChange={(v) => a.run(() => ed.asks(v))} />
        </View>)}
    </View>
  );
}

/** The number, the word for it, and what it was before. The bars are the four parts it's the average of. */
function Score({ r, before, latest, changed }) {
  const v = verdictOf(r.score); const far = howFar(r.score, before?.score);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: 14 }}>
        <Text accessibilityLabel={`${r.score} out of 100`} maxFontSizeMultiplier={1.3} style={s.score}>{r.score}</Text>
        <View style={{ flex: 1, minWidth: 130, paddingBottom: 7 }}><T kind="strong">{v.name}</T>{far && <T kind="small" color={far.up ? c.ok : far.same ? undefined : c.bad}>{far.words}</T>}</View>
      </View>
      <T>{v.means}</T>
      <T kind="small">{latest ? 'Read' : 'An earlier review, read'} {when(r.askedAt)}{r.askedByName ? ` for ${r.askedByName}` : ''}{METHODS[r.method] ? `. Judged by ${METHODS[r.method]}` : ''}.{changed ? ' The script has changed since.' : ''}</T>
      {r.sum ? <T>{r.sum}</T> : null}
      <View style={{ gap: 12 }}>{Object.entries(SCORED).map(([k, name]) => { const now = r.scores[k]; const was = before?.scores[k]?.score; return (
        <View key={k} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><T kind="strong" style={{ flex: 1 }}>{name}</T>{was !== undefined && was !== now.score && <T kind="small">was {was}</T>}<T kind="strong">{now.score}</T></View>
          <View accessible={false} style={s.track}><View style={[s.fill, { width: `${now.score}%` }]} />{was !== undefined && was !== now.score && <View style={[s.was, { left: `${was}%` }]} />}</View>
          <T kind="small">{now.why}</T>
        </View>); })}</View>
      <T kind="small">The score is the average of the four.</T>
    </View>
  );
}

function Point({ scene, to, children }) {
  const go = scene && to(scene);
  return <View style={s.point}>{scene ? go ? <Pressable accessibilityRole="button" accessibilityLabel={`Go to scene ${scene}`} hitSlop={8} onPress={go} style={({ hovered }) => [s.sceneTag, hovered && { backgroundColor: c.goldWash }]}><Text style={s.sceneText}>Scene {scene}</Text></Pressable> : <T kind="small">{gone(scene)}</T> : null}{children}</View>;
}
function Report({ r, to }) {
  return (
    <View style={{ gap: 14 }}>
      {r.since ? <View style={s.part}><H>Since last time</H><T>{r.since}</T></View> : null}
      {r.notes.map((n) => <View key={n.part} style={s.part}><H>{NOTES[n.part]}</H>{n.points.map((p, i) => <Point key={i} to={to} scene={p.scene}><T>{p.text}</T></Point>)}</View>)}
      {r.tropes.length > 0 && <View style={s.part}><H>Tropes, and how to make them yours</H>{r.tropes.map((t, i) => <Point key={i} to={to} scene={t.scene}><T kind="strong">{t.trope}</T><T>{t.yours}</T></Point>)}</View>}
      <T kind="small">These are notes, not orders. It's your story, and you decide what changes.</T>
    </View>
  );
}

function SceneCheck({ k, ed, to }) {
  return (
    <View style={s.card} accessibilityLiveRegion="polite">
      <T kind="small">Scene {k.number}</T><T kind="strong" color={k.fits === 'yes' ? c.ok : k.fits === 'no' ? c.bad : c.gold}>{FITS[k.fits]}</T>
      {k.story || k.beat ? <T kind="small">{[k.story && `Serves ${k.story}`, k.beat && `${k.story ? 'the' : 'The'} beat: ${k.beat}`].filter(Boolean).join(', ')}</T> : null}
      <T>{k.why}</T>{k.fixes.map((x) => <View key={x} style={{ flexDirection: 'row', gap: 9 }}><View style={s.dot} /><T style={{ flex: 1 }}>{x}</T></View>)}
      {k.tropes.map((t) => <View key={t.trope}><T kind="strong">{t.trope}</T><T>{t.yours}</T></View>)}
      <View style={s.line}>{to && <Btn small onPress={to}>Go to scene {k.number}</Btn>}<Btn small quiet onPress={ed.dropCheck}>Done with this</Btn></View>
    </View>
  );
}

/** A line under the page when a scene looks finished. It takes no focus, covers nothing and waits. */
export function SceneAsk({ ed, w, open }) {
  const q = w.finished && w.info.scenes.find((x) => x.id === w.finished); if (!q || w.reviewing || w.conflict) return null;
  return (
    <View style={s.askBar} accessibilityLiveRegion="polite">
      <T kind="small" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 210, color: c.fg }}>Would you like scene {q.number} checked, to see if it fits your story path?</T>
      <View style={s.line}><Btn small onPress={() => { ed.askReview(q.id); open(); }}>Check it</Btn><Btn small quiet onPress={ed.later}>Not now</Btn><Btn small quiet onPress={() => ed.asks(false).catch(() => ed.later())}>Stop asking</Btn></View>
    </View>
  );
}

// --- the lock --------------------------------------------------------------------------------------------------------------------
export function LockTool({ x, ed, w }) {
  const wait = useReviewOf(ed, w); const router = useRouter(); const a = useAction(); const [ask, setAsk] = useState(false); const [other, setOther] = useState(false);
  if (wait) return wait; const v = w.review; const { lockedAt, revision } = w.meta; const sets = revision?.sets ?? []; const next = SP.nextRevisionName(sets); const low = (n) => n.toLowerCase();
  if (!lockedAt) return (
    <View style={{ gap: 12 }}>
      <H>Lock the script</H>
      <T>Lock it when the words are final and everyone can start planning from them.</T>
      <View style={{ gap: 6 }}>{['What\'s on the page becomes the White draft.', 'Scene numbers stay as they are for good. A new scene gets a letter, like 12A.', 'Every change after that comes in as colored pages: Blue first, then Pink, Yellow and on.', 'There\'s no unlocking it.'].map((t) => <View key={t} style={{ flexDirection: 'row', gap: 9 }}><View style={s.dot} /><T style={{ flex: 1 }}>{t}</T></View>)}</View>
      <View style={s.part}>
        <T kind="small">The writer</T><T kind="strong">{v.writer?.name ?? 'Nobody on the team yet'}</T>
        {v.canName && (other || !v.writer ? <Pick label="Who's the writer?" value={v.writer?.id ?? ''} options={v.people.map((p) => [p.id, p.name])} disabled={a.busy} onChange={(id) => a.run(async () => { await ed.nameWriter(id); setOther(false); })} /> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setOther(true)}>Someone else wrote it</Btn>)}
      </View>
      {!v.isWriter ? <T>{v.writer ? `Only the writer locks a script, so this one is up to ${v.writer.name}.` : 'Only the writer locks a script, so a producer says who that is first.'}</T>
        : ask ? <Ask title={`Lock ${w.meta.title}?`} yes="Lock it" no="Keep writing" busy={a.busy} onNo={() => setAsk(false)} onYes={() => a.run(async () => { await ed.lockScript(); setAsk(false); })}><T kind="small">{w.info.scenes.filter((q) => !q.omitted).length} scenes, about {w.info.pageCount} {w.info.pageCount === 1 ? 'page' : 'pages'}. You can't undo this. Later changes go in as colored pages.</T></Ask>
        : <Btn main disabled={!w.info.scenes.length} onPress={() => setAsk(true)}>Lock the script</Btn>}
      <ErrorNote error={a.error} />
    </View>
  );
  const now = revision.active ? revision.current : null; const last = sets.at(-1)?.name ?? 'White';
  return (
    <View style={{ gap: 12 }}>
      <H>{now ? `${now} pages are open` : `Locked, on the ${last} draft`}</H>
      <T>{now ? `Each line that changes gets a mark in the margin. Close the round when the ${low(now)} pages are ready to go out.` : `Nobody can change a word until a round of colored pages is opened. The next color is ${next}.`}</T>
      {v.canColor ? now ? <Btn main disabled={a.busy} onPress={() => a.run(ed.stopRevising)}>Close the {low(now)} pages</Btn> : <Btn main disabled={a.busy} onPress={() => a.run(() => ed.revise(null, false))}>Open {low(next)} pages</Btn> : !now && <T kind="small">The writer or a producer opens a round.</T>}
      <ErrorNote error={a.error} />
      <View style={s.part}>
        <H>The drafts so far</H>
        <View style={s.set}><Swatch name="White" /><View style={{ flex: 1 }}><T kind="strong">White</T><T kind="small">Locked {when(lockedAt)}{v.lockedByName ? ` by ${v.lockedByName}` : ''}</T></View></View>
        {sets.map((q) => <View key={q.startedAt + q.name} style={s.set}><Swatch name={q.name} /><View style={{ flex: 1 }}><T kind="strong">{q.name}</T><T kind="small">Opened {when(q.startedAt)}{q.startedBy ? ` by ${q.startedBy}` : ''}{q.finishedAt ? `, closed ${when(q.finishedAt)}` : ''}</T></View></View>)}
        <T kind="small">History keeps each one as it went out.</T>
      </View>
      {x.modules.some((m) => m.id === 'script_registry' && m.on) && ed.canSay && <View style={s.part}><H>Protect it</H><T>Hold a table read, and get this draft a dated certificate.</T><Btn small onPress={() => router.push(`/project/${x.project.id}/registry`)}>Protect & register</Btn></View>}
      {w.scriptOn && ed.canSay && <View style={s.part}><H>What's next</H><T>Send the scenes to Script & Breakdown, so the shot list and the schedule use the same numbers.</T><Btn small onPress={() => x.card.show({ id: ed.id, tool: 'send' })}>Send to the breakdown</Btn></View>}
      <ScriptDone x={x} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { gap: 8, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.gold }, part: { gap: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.line },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10 }, line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  score: { fontFamily: f.display, fontSize: 62, lineHeight: 64, color: c.gold }, old: { width: 34, fontFamily: f.display, fontSize: 20, lineHeight: 24, color: c.muted },
  track: { height: 6, borderRadius: 3, backgroundColor: c.line }, fill: { height: 6, borderRadius: 3, backgroundColor: c.gold }, was: { position: 'absolute', top: -3, width: 2, height: 12, backgroundColor: c.fg },
  point: { gap: 4, paddingBottom: 6 }, sceneTag: { alignSelf: 'flex-start', borderRadius: 4, borderWidth: 1, borderColor: c.line, paddingHorizontal: 8, paddingVertical: 3 }, sceneText: { fontFamily: f.bold, fontSize: 12.5, lineHeight: 17, color: c.gold },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 4 }, dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.faint, marginTop: 8 },
  askBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: c.raised, borderTopWidth: 1, borderTopColor: c.line },
  set: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, swatch: { width: 14, height: 14, borderRadius: 3, borderWidth: 1, marginTop: 4 },
});
