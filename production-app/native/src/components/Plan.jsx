// Logline, premise and beats (module 'story_plan'), in the order a story takes shape: what kind it is, the version being told, the
// logline, the premise, then the beats to write toward. Nothing has to be filled in, and nothing here is final.
import { Fragment, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GENRES, LIMITS, lineOf, listed, NAMES, PLAN_TYPES, SHAPES, stepsOf, undecided, words } from '../../../web/src/lib/storyPlan.js';
import { get, patch, post } from '../lib/api';
import { useAction, useDraft, useLayout, useLoad } from '../lib/hooks';
import { andList, makePlan, newBeat, putAfter, shift } from '../lib/plan';
import { savedWord } from '../lib/draft';
import { joinWords } from '../lib/story';
import { c, f, paper } from '../theme';
import { Icon } from './icons';
import Talk from './Talk';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

/** Kept above the panels, so folding a phone keeps what's being typed. Leaving the screen or the app saves it. */
/** `kept` is where a project keeps it, so its screens and its side panel all hold the same one. */
export const planFor = (itemId, kept = {}) => (kept[`plan:${itemId}`] ??= makePlan({ load: () => get(`/api/story/${itemId}/plan`), send: (b) => patch(`/api/story/${itemId}/plan`, b) }));
/** The same draft read from the panel beside the screen that opened it, which does the loading and the last save. */
export function usePlanBeside(itemId, kept) { const p = planFor(itemId, kept); const s = useDraft(p.d); return { ...s, ...p }; }
export function usePlan(itemId, kept) { const hold = useRef(null); hold.current ??= planFor(itemId, kept); return useOpen(hold.current); }
/** Loads a shared draft when its screen opens, and saves it on the way out. */
export function useOpen(p) {
  const s = useDraft(p.d);
  useEffect(() => {
    p.d.reload(); const go = () => { p.d.save(); };
    const sub = AppState.addEventListener('change', (now) => { if (now !== 'active') go(); }); if (Platform.OS === 'web') window.addEventListener('pagehide', go);
    return () => { sub.remove(); if (Platform.OS === 'web') window.removeEventListener('pagehide', go); go(); };
  }, [p]);
  return { ...s, ...p };
}

/** A project's story, wherever it's opened. A project made without an idea can start its story here. */
export function WithStory({ x, title, part = 'plan', children }) {
  const at0 = `/api/projects/${x.project.id}/${part}`; const r = useLoad(() => get(at0), [at0]); const a = useAction(); const [id, setId] = useState(null); const at = id ?? r.data?.item?.id;
  if (at) return children(at);
  return (
    <View style={{ padding: 24, gap: 12, maxWidth: 560 }}>
      {!r.data ? (r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />) : (
        <><T kind="title" accessibilityRole="header">{title}</T><T>This project didn't start from an idea here, so there's nothing to build on yet. Start its story and it gets a card in your studio's Story Department too.</T>
          {r.data.canEdit && <Btn main disabled={a.busy} onPress={() => a.run(async () => setId((await post(at0)).item.id))}>Start this story</Btn>}<ErrorNote error={a.error} /></>
      )}
    </View>
  );
}
export const ProjectPlan = ({ x }) => <WithStory x={x} title="Logline, premise and beats">{(id) => <OnProject key={id} id={id} x={x} />}</WithStory>;
function OnProject({ id, x }) {
  const p = usePlan(id, x.kept); const router = useRouter(); const type = p.all?.plan.type;
  // The type belongs to the project, so the Inspector beside this shows the new one.
  const had = useRef(null); useEffect(() => { if (p.loading || type === undefined) return; if (had.current !== null && had.current !== type) x.reload(); had.current = type; }, [type, p.loading]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <Plan p={p} quote onIdea={() => router.navigate(x.to('idea'))} onBoard={x.has('board') ? () => router.navigate(x.to('board')) : null} end={x.has('editor') ? <><T>When the beats hold up, start on the script.</T><Btn onPress={() => router.navigate(x.to('editor'))}>Open the Script Editor</Btn></> : null} />;
}

export default function Plan({ p, quote, onIdea, onBoard, end }) {
  const { layout } = useLayout(); const scroll = useRef(null); const spots = useRef({}); const [gone, setGone] = useState(null); const [fresh, setFresh] = useState(null);
  if (!p.now) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const { now, all } = p; const { item, canEdit, canType } = all; const { change } = p.d; const script = item.kind === 'script';
  const pad = layout === 'compact' ? 14 : layout === 'short' ? 18 : 24; const steps = stepsOf(now, script ? 'x' : item.body); const { clash } = p.ui; const beats = listed(now.beats); const aside = now.beats.length - beats.length;
  const spot = (id) => ({ collapsable: false, ref: (el) => { spots.current[id] = el; } });
  // Measured when a step is pressed, because everything above moves as they write. The beats start where the part before them ends.
  const goTo = (id) => {
    if (id === 'idea') return onIdea(); const el = spots.current[id === 'beats' ? 'upTo' : id]; const inside = scroll.current?.getInnerViewRef?.();
    if (el && inside) el.measureLayout(inside, (_x, y, _w, h) => scroll.current?.scrollTo({ y: Math.max(0, id === 'beats' ? y + h : y - 14), animated: true }), () => {});
  };
  const setBeat = (id, b) => change((s) => ({ beats: s.beats.map((y) => (y.id === id ? { ...y, ...b } : y)) }));
  const add = (after, text = '') => { const b = newBeat('', text); if (!text) setFresh(b.id); change((s) => ({ beats: after ? putAfter(s.beats, after, b) : [...s.beats, b] })); };
  const drop = (b, n) => { setGone(b.text.trim() ? { b, n, after: beats[n - 1]?.id, before: beats[n + 1]?.id } : null); change((s) => ({ beats: s.beats.filter((y) => y.id !== b.id) })); };
  const back = () => { change((s) => ({ beats: gone.after ? putAfter(s.beats, gone.after, gone.b) : [gone.b, ...s.beats] })); setGone(null); };
  const open = beats.map((b, i) => (undecided(b) ? i + 1 : 0)).filter(Boolean); const full = beats.length >= LIMITS.beats;
  const wrap = { width: '100%', maxWidth: 860, alignSelf: 'center', paddingHorizontal: pad };
  return (
    <ScrollView ref={scroll} stickyHeaderIndices={[2]} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: layout === 'compact' ? 14 : 22, paddingBottom: 48 }}>
      <View style={[wrap, { gap: 12 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}><View style={{ flex: 1 }}><T kind="title" accessibilityRole="header">Logline, premise and beats</T><T kind="small">{lineOf(now) || 'Fill in what you know. The rest can wait, and all of it can change.'}</T></View>{canEdit && <T kind="small" accessibilityLiveRegion="polite">{clash ? 'Not saved yet' : savedWord(p)}</T>}</View>
        <View style={s.steps}>
          {steps.map((x) => (
            <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`${x.label}, ${x.count || (x.done ? 'written' : 'not yet')}`} onPress={() => goTo(x.id)} style={({ hovered }) => [s.step, hovered && { backgroundColor: c.raised }]}>
              <View style={[s.tick, x.done && { backgroundColor: c.gold, borderColor: c.gold }]}>{x.done && <Icon name="done" size={11} color={c.goldInk} />}</View><Text maxFontSizeMultiplier={1.4} style={[s.stepText, x.done && { color: c.fg }]}>{x.label}{x.count ? ` ${x.count}` : ''}</Text>
            </Pressable>
          ))}
        </View>
        {p.saveError && !clash && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
        {clash && <Clash clash={clash} settle={p.settle} />}
        {quote && <Quote item={item} onIdea={onIdea} />}
      </View>

      <View {...spot('upTo')} style={[wrap, { gap: 34, paddingTop: 26, paddingBottom: 24 }]}>
        <View {...spot('genre')} style={s.part}>
          <Head title="What kind of story is it?" say="Pick up to three, or leave it open until you know." />
          <Genres value={now.genres} canEdit={canEdit} onChange={(genres) => change({ genres })} />
          <Shape now={now} canEdit={canEdit} canType={canType} change={change} />
        </View>
        <View {...spot('angle')} style={s.part}>
          <Head title="Which version are you telling?" say="One idea can go several ways. Say which one you want to make." />
          <Words label="The version you're telling" value={now.angle} max={LIMITS.angle} canEdit={canEdit} onChange={(angle) => change({ angle })} hint="It's about the captain, not the passengers. She could stop any time she wants to." min={66} />
        </View>
        <View {...spot('logline')} style={s.part}>
          <Head title="Logline" say="One or two sentences: who it's about, what they want, and what stands in the way. Everything you write after this leans on it." />
          <Logline now={now} canEdit={canEdit} change={change} />
        </View>
        <View {...spot('premise')} style={s.part}>
          <Head title="Premise" say="The whole story in a paragraph: how it starts, what changes, and where it ends." />
          <Words label="Premise" value={now.premise} max={LIMITS.premise} canEdit={canEdit} onChange={(premise) => change({ premise })} hint="Tell it the way you'd tell a friend." min={110} />
        </View>
      </View>

      <View style={s.pinned}>
        <View style={[wrap, s.pinnedIn]}><T kind="h2" accessibilityRole="header">Beats</T>{now.logline.trim() ? <T kind="small" numberOfLines={layout === 'short' ? 1 : 2} accessibilityLabel={`Your logline: ${now.logline}`} style={{ flex: 1 }}>{now.logline.trim()}</T> : null}</View>
      </View>
      <View style={[wrap, { gap: 12, paddingTop: 12 }]}>
        <T style={{ maxWidth: 620 }}>What happens, in order. These are the mile markers you write toward. A beat earns its place by moving the story forward or by showing us who someone is, and one beat can cover several scenes.</T>
        {!beats.length && canEdit && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Btn main onPress={() => add()}>Write the first beat</Btn>
            {(now.type === 'Short' || now.type === 'Music video' ? ['short', 'three'] : ['three', 'short']).map((k) => <Btn key={k} onPress={() => change({ beats: SHAPES[k].hints.map((h) => newBeat(h)) })}>{SHAPES[k].label}</Btn>)}
          </View>
        )}
        {!beats.length && !canEdit && <T kind="small">No beats yet.</T>}
        {beats.map((b, i) => <Fragment key={b.id}>{gone && canEdit && gone.before === b.id && <Gone n={gone.n} back={back} />}<Beat b={b} n={i + 1} last={i === beats.length - 1} canEdit={canEdit} narrow={layout === 'compact'} focus={fresh === b.id} full={full} set={(x) => setBeat(b.id, x)} move={(by) => change((s0) => ({ beats: shift(s0.beats, b.id, by) }))} add={() => add(b.id)} drop={() => drop(b, i)} /></Fragment>)}
        {gone && canEdit && !beats.some((b) => b.id === gone.before) && <Gone n={gone.n} back={back} />}
        {beats.length > 0 && canEdit && !full && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}><Btn onPress={() => add()}>Add a beat</Btn><Talk color={c.fg} line={c.line} onText={(t) => add(null, t)} /></View>}
        {open.length > 0 && <T kind="small" style={{ maxWidth: 620 }}>{open.length > 1 ? `Beats ${andList(open)} don't` : `Beat ${open[0]} doesn't`} say yet whether {open.length > 1 ? 'they move' : 'it moves'} the story or {open.length > 1 ? 'show' : 'shows'} us who someone is. If a beat does neither, ask whether it belongs.</T>}
        {aside > 0 && <T kind="small">{aside === 1 ? 'One more beat is' : `${aside} more beats are`} on the story board, parked or in an episode.</T>}
        {onBoard && <View style={{ flexDirection: 'row' }}><Btn onPress={onBoard}>{beats.length ? 'See them on the story board' : 'Open the story board'}</Btn></View>}
        {end && <View style={{ gap: 8, marginTop: 18, alignItems: 'flex-start' }}>{end}</View>}
      </View>
    </ScrollView>
  );
}

const Gone = ({ n, back }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T kind="small" accessibilityLiveRegion="polite">Beat {n + 1} is out.</T><Btn small onPress={back}>Put it back</Btn></View>;
export const Head = ({ title, say }) => <View style={{ gap: 2 }}><T kind="h2" accessibilityRole="header">{title}</T><T kind="small" style={{ maxWidth: 620 }}>{say}</T></View>;
/** What they wrote first, close at hand while they work it out. */
function Quote({ item, onIdea }) {
  const [open, setOpen] = useState(false); const script = item.kind === 'script'; const said = item.body.trim();
  if (script && !said) return <View style={s.quote}><T>{item.filename}, {item.sceneCount} scenes</T></View>;
  if (!said) return null;
  return (
    <View style={s.quote}>
      <T kind="small">{script ? `Your notes on ${item.filename}` : 'What you wrote first'}</T><T numberOfLines={open ? undefined : 3}>{open ? said : said.replace(/\n\s*\n/g, '\n')}</T>
      <View style={{ flexDirection: 'row', gap: 8, marginLeft: -12 }}>{said.length > 160 && <Btn small quiet onPress={() => setOpen(!open)}>{open ? 'Show less' : 'Show all of it'}</Btn>}{onIdea && <Btn small quiet onPress={onIdea}>Open the {script ? 'script' : 'idea'}</Btn>}</View>
    </View>
  );
}

export function Words({ label, value, max, canEdit, onChange, hint, min, style }) {
  if (!canEdit) return <T color={value ? c.fg : c.muted}>{value || 'Nothing here yet.'}</T>;
  return (
    <View style={{ gap: 8 }}>
      <TextInput accessibilityLabel={label} multiline scrollEnabled={Platform.OS === 'web'} maxLength={max} value={value} onChangeText={onChange} placeholder={hint} placeholderTextColor={c.faint} style={[s.words, { minHeight: min }, style]} />
      <View style={{ flexDirection: 'row' }}><Talk color={c.fg} line={c.line} onText={(t) => onChange(joinWords(value, t).slice(0, max))} /></View>
    </View>
  );
}

function Genres({ value, canEdit, onChange }) {
  const [own, setOwn] = useState(''); const mine = value.filter((g) => !GENRES.includes(g)); const full = value.length >= LIMITS.genres;
  if (!canEdit) return <T color={value.length ? c.fg : c.muted}>{value.length ? andList(value) : 'Not decided yet.'}</T>;
  const flip = (g) => onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g]);
  const put = () => { const g = own.trim(); if (!g || full) return; const known = GENRES.find((x) => x.toLowerCase() === g.toLowerCase()) ?? g; if (!value.some((x) => x.toLowerCase() === known.toLowerCase())) onChange([...value, known]); setOwn(''); };
  return (
    <View style={{ gap: 10 }}>
      <View style={s.chips}>
        {[...GENRES, ...mine].map((g) => { const on = value.includes(g); const off = full && !on; return (
          <Pressable key={g} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: off }} aria-checked={on} disabled={off} onPress={() => flip(g)} style={({ hovered }) => [s.chip, on ? { backgroundColor: c.goldWash, borderColor: c.gold } : hovered && { backgroundColor: c.raised }, off && { opacity: 0.45 }]}><Text style={[s.chipText, on && { color: c.gold, fontFamily: f.bold }]}>{g}</Text></Pressable>); })}
      </View>
      {!full && <View style={{ flexDirection: 'row', gap: 8, maxWidth: 420 }}><Field bare label="Another genre, in your own words" placeholder="Something else" maxLength={LIMITS.genre} value={own} onChangeText={setOwn} onSubmitEditing={put} style={{ marginTop: 0, flex: 1 }} /><Btn disabled={!own.trim()} onPress={put}>Add</Btn></View>}
    </View>
  );
}

function Shape({ now, canEdit, canType, change }) {
  const series = now.type === 'Series'; const num = (k, label) => <Num key={k} label={label} value={now[k]} onChange={(v) => change({ [k]: v })} />;
  if (!canEdit) return lineOf({ ...now, genres: [] }) ? <T>{lineOf({ ...now, genres: [] })}</T> : null;
  return (
    <View style={{ gap: 12 }}>
      {canType ? <View style={{ gap: 5 }}><T kind="small">What it could be</T><Choice wrap label="What it could be" value={now.type} onChange={(type) => change({ type })} options={[['', 'Not sure yet'], ...PLAN_TYPES.map((t) => [t, t])]} /></View>
        : <T kind="small">{now.type ? `This project is a ${now.type.toLowerCase()}.` : 'This project has no type yet.'} A producer can change that.</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{series && num('episodes', 'Episodes, first season')}{num('minutes', series ? 'Minutes an episode' : 'Minutes, about')}</View>
    </View>
  );
}
function Num({ label, value, onChange }) {
  const [t, setT] = useState(value ? String(value) : ''); useEffect(() => { setT((x) => ((Number(x) || null) === value ? x : value ? String(value) : '')); }, [value]);
  return <Field label={label} inputMode="numeric" maxLength={3} value={t} onChangeText={(v) => { const d = v.replace(/\D/g, ''); setT(d); onChange(Number(d) || null); }} style={{ marginTop: 0, width: 160 }} />;
}

function Logline({ now, canEdit, change }) {
  const n = words(now.logline); const { tries } = now; const text = now.logline.trim();
  const keep = (list) => list.filter((t, i) => t && list.indexOf(t) === i).slice(0, LIMITS.tries);
  if (!canEdit) return <Text maxFontSizeMultiplier={1.5} style={[s.logline, !text && { color: c.muted }]}>{text || 'Not written yet.'}</Text>;
  return (
    <View style={{ gap: 10 }}>
      <TextInput accessibilityLabel="Logline" multiline scrollEnabled={Platform.OS === 'web'} maxLength={LIMITS.logline} maxFontSizeMultiplier={1.5} value={now.logline} onChangeText={(logline) => change({ logline })} placeholder="When something happens to someone, they have to do something hard before it's too late." placeholderTextColor={c.faint} style={[s.words, s.logline, s.loglineBox]} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Talk color={c.fg} line={c.line} onText={(t) => change((x) => ({ logline: joinWords(x.logline, t).slice(0, LIMITS.logline) }))} />
        {text && tries.length < LIMITS.tries ? <Btn onPress={() => change({ tries: keep([text.replace(/\s+/g, ' '), ...tries]), logline: '' })}>Keep it and try another</Btn> : null}
        {n > 0 && <T kind="small">{n} {n === 1 ? 'word' : 'words'}{n > 50 ? '. Most loglines say it in under 50.' : ''}</T>}
      </View>
      {tries.length > 0 && (
        <View style={{ gap: 0 }}>
          <T kind="small" style={{ marginBottom: 4 }}>Others you wrote</T>
          {tries.map((t) => (
            <View key={t} style={s.try}><T style={{ flex: 1, minWidth: 200 }}>{t}</T><View style={{ flexDirection: 'row', gap: 4 }}><Btn small onPress={() => change({ logline: t, tries: keep([text.replace(/\s+/g, ' '), ...tries].filter((x) => x !== t)) })}>Use this one</Btn><Tool name="close" label="Remove this logline" onPress={() => change({ tries: tries.filter((x) => x !== t) })} /></View></View>
          ))}
        </View>
      )}
    </View>
  );
}

const Tool = ({ name, label, onPress, disabled, turn, color = c.muted }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} style={({ hovered }) => [s.tool, hovered && !disabled && { backgroundColor: 'rgba(120,110,90,.18)' }, disabled && { opacity: 0.3 }]}><View style={turn && { transform: [{ rotate: turn }] }}><Icon name={name} size={18} color={color} /></View></Pressable>
);
/** An index card. */
function Beat({ b, n, last, canEdit, narrow, focus, full, set, move, add, drop }) {
  const mark = (k, label) => (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: b[k], disabled: !canEdit }} aria-checked={b[k]} disabled={!canEdit} onPress={() => set({ [k]: !b[k] })} style={s.mark}>
      <View style={[s.box, b[k] && { backgroundColor: paper.ink, borderColor: paper.ink }]}>{b[k] && <Icon name="done" size={12} color={paper.sheet} />}</View><Text style={[s.markText, b[k] && { color: paper.ink, fontFamily: f.bold }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={s.card} aria-label={`Beat ${n}`}>
      <View style={s.cardTop}><Text maxFontSizeMultiplier={1.4} style={s.num}>{n}</Text>{b.hint ? <Text style={s.hint}>{b.hint}</Text> : <View style={{ flex: 1 }} />}
        {canEdit && <View style={{ flexDirection: 'row', marginRight: -6 }}><Tool name="back" turn="90deg" color={paper.soft} label={`Move beat ${n} up`} disabled={n === 1} onPress={() => move(-1)} /><Tool name="back" turn="-90deg" color={paper.soft} label={`Move beat ${n} down`} disabled={last} onPress={() => move(1)} /><Tool name="plus" color={paper.soft} label={`Add a beat after beat ${n}`} disabled={full} onPress={add} /><Tool name="close" color={paper.soft} label={`Take out beat ${n}`} onPress={drop} /></View>}</View>
      <View style={s.rule} />
      {canEdit ? <TextInput autoFocus={focus} accessibilityLabel={`Beat ${n}${b.hint ? `, ${b.hint}` : ''}`} multiline scrollEnabled={Platform.OS === 'web'} maxLength={LIMITS.beat} value={b.text} onChangeText={(text) => set({ text })} placeholder="What happens?" placeholderTextColor="#7d745f" style={s.beat} /> : <Text style={s.beat}>{b.text || 'Not written yet'}</Text>}
      {(canEdit || b.moves || b.reveals) && <View style={[s.marks, narrow && { gap: 2 }]}>{(canEdit || b.moves) && mark('moves', 'Moves the story')}{(canEdit || b.reveals) && mark('reveals', 'Shows who they are')}</View>}
    </View>
  );
}

export function Clash({ clash, settle, names = NAMES, own = ['angle', 'logline', 'premise'] }) {
  const [busy, setBusy] = useState(false); const pick = async (mine) => { setBusy(true); await settle(mine); setBusy(false); };
  const show = clash.fields.filter((k) => own.includes(k));
  return (
    <View accessibilityRole="alert" style={s.clash}>
      <T kind="h2">{clash.by || 'Someone'} changed the {andList(clash.fields.map((k) => names[k]))} while you were writing</T>
      {show.map((k) => <View key={k}><T kind="small">Their {names[k]}</T><T>{clash.theirs[k] || 'They left it empty.'}</T></View>)}
      {!show.length && <T>Everything else you both wrote is already together. Pick whose {andList(clash.fields.map((k) => names[k]))} to keep.</T>}
      <View style={{ flexDirection: 'row', gap: 8 }}><Btn main disabled={busy} onPress={() => pick(true)}>Keep mine</Btn><Btn disabled={busy} onPress={() => pick(false)}>Use theirs</Btn></View>
    </View>
  );
}

const grow = Platform.OS === 'web' ? { fieldSizing: 'content' } : null;
const s = StyleSheet.create({
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginHorizontal: -8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 36, paddingHorizontal: 8, borderRadius: 5 },
  tick: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: f.mid, fontSize: 13, color: c.muted },
  quote: { gap: 4, borderRadius: 5, padding: 14, paddingBottom: 8, backgroundColor: c.head },
  part: { gap: 12 },
  words: { backgroundColor: c.desk, borderWidth: 1, borderColor: c.line, borderRadius: 5, color: c.fg, paddingHorizontal: 14, paddingVertical: 12, fontFamily: f.body, fontSize: 16, lineHeight: 24, textAlignVertical: 'top', outlineColor: c.gold, ...grow },
  logline: { fontFamily: f.display, fontSize: 25, lineHeight: 33, color: c.fg },
  loglineBox: { minHeight: 122, paddingVertical: 16, paddingHorizontal: 18 },
  try: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 5, borderWidth: 1, borderColor: c.line, justifyContent: 'center' }, chipText: { fontFamily: f.mid, fontSize: 14, color: c.fg },
  pinned: { backgroundColor: c.panel, paddingTop: 8, zIndex: 2 },
  pinnedIn: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 46, paddingVertical: 6 },
  card: { backgroundColor: paper.sheet, borderRadius: 4, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42 },
  num: { fontFamily: f.display, fontSize: 20, color: paper.ink, minWidth: 20 }, hint: { flex: 1, fontFamily: f.mid, fontSize: 13, color: paper.soft },
  rule: { height: 1, backgroundColor: '#e2b7a8', marginHorizontal: -14 },
  beat: { fontFamily: f.body, fontSize: 16, lineHeight: 24, color: paper.ink, minHeight: 58, paddingVertical: 9, paddingHorizontal: 4, marginHorizontal: -4, borderRadius: 3, textAlignVertical: 'top', outlineColor: '#7a5200', ...grow },
  marks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingRight: 6 }, markText: { fontFamily: f.mid, fontSize: 13.5, color: paper.soft },
  box: { width: 19, height: 19, borderRadius: 3, borderWidth: 1.5, borderColor: paper.soft, alignItems: 'center', justifyContent: 'center' },
  tool: { width: 38, height: 40, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  clash: { backgroundColor: c.head, borderWidth: 1, borderColor: c.gold, borderRadius: 6, padding: 16, gap: 12 },
});
