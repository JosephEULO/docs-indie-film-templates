// The Script Editor: the project's scripts, starting a new one, and the page you write on. The page is a list of lines, each its own text
// box, so a full-length script stays quick on a phone. What the lines do is in lib/editor.js; the tools beside the page are EditorCard.jsx.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { del, get, patch, post, put } from '../lib/api';
import { useOneOrder, useTie } from '../lib/beside';
import { many, when } from '../lib/calls';
import { useDrop } from '../lib/drop';
import { hereLine, makeEditor, STATUS } from '../lib/editor';
import { useAction, useDraft, useLayout, useLoad } from '../lib/hooks';
import { FORMATS, pickScript, readDoc, SORTED } from '../lib/pickScript';
import { useSession } from '../lib/session';
import { isShut } from '../../../web/src/lib/review.js';
import * as SP from '../../../web/src/lib/screenplay.js';
import { c, f } from '../theme';
import { goToBeat, Strip, TwoOrders } from './Beats';
import { ScriptDone } from './Business';
import { Tag } from './CastParts';
import { Ask } from './DayExtras';
import EditorPage from './EditorPage';
import { Icon } from './icons';
import { SceneAsk } from './Review';
import { usePlan } from './Plan';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export default function Editor({ x }) {
  const { doc } = useLocalSearchParams(); const { layout } = useLayout();
  if (doc) return <Open key={doc} x={x} id={doc} />;
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 40 }}><Scripts x={x} /></ScrollView>;
}
/** The color a set of revisions is marked in. */
export const Rev = ({ name, children }) => <View style={s.rev}><View style={[s.swatch, { backgroundColor: SP.revisionTint(name), borderColor: SP.revisionInk(name) }]} /><T kind="small">{children ?? name}</T></View>;

function Scripts({ x }) {
  const { project, canEdit, card } = x; const router = useRouter(); const r = useLoad(() => get(`/api/projects/${project.id}/editor`), [project.id]); const go = (id) => router.push(`${x.to('editor')}?doc=${id}`);
  useEffect(() => { card.show(null); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!r.data) return r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />;
  const { docs, scriptOn, scriptScenes } = r.data;
  return (
    <View style={{ gap: 18, maxWidth: 820 }}>
      <T kind="title" accessibilityRole="header">Script Editor</T>
      {!docs.length && <T style={{ maxWidth: 520 }}>Write the screenplay here, and it flows into the breakdown, the shot list and the call sheets.</T>}
      <View>{docs.map((d) => (
        <Pressable key={d.id} accessibilityRole="link" onPress={() => go(d.id)} style={({ hovered }) => [s.doc, hovered && { backgroundColor: c.head }]}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200 }}><T kind="strong">{d.title}</T><T kind="small">{many(d.pageCount, 'page')}, {many(d.sceneCount, 'scene')}. Saved {when(d.updatedAt)}{d.updatedByName ? ` by ${d.updatedByName}` : ''}</T></View>
          {d.revision.active && <Rev name={d.revision.current} />}{d.lockedAt ? <Tag tone="info">Locked</Tag> : d.scenesLocked && <Tag tone="info">Scenes locked</Tag>}
        </Pressable>))}</View>
      {canEdit && <Start x={x} from={scriptOn ? scriptScenes : 0} first={!docs.length} go={go} />}
      <ScriptDone x={x} />
    </View>
  );
}

function Start({ x, from, first, go }) {
  const { project } = x; const a = useAction(); const [title, setTitle] = useState('');
  const make = async (content, source, filename, note) => {
    const name = title.trim() || content?.titlePage?.title?.trim() || filename?.replace(/\.[^.]+$/, '') || project.title;
    const r = await post(`/api/projects/${project.id}/editor`, { title: name, content, source, filename }); if (note) x.kept[`note:${r.id}`] = note; go(r.id);
  };
  const bring = (file) => a.run(async () => { if (!file) return; const { doc, note } = await readDoc(file); await make(doc, 'import', file.name, note); });
  const scenes = () => a.run(async () => { const r = await get(`/api/projects/${project.id}/script`); const doc = SP.fromBreakdownScenes(r.scenes); doc.titlePage.title = title.trim() || project.title; await make(doc, 'breakdown', '', SORTED); });
  const spot = useDrop(true, bring);
  return (
    <View ref={spot} style={s.start}>
      <T kind="h2" accessibilityRole="header">{first ? 'Start the script' : 'Start another script'}</T>
      <Field label="Title" value={title} onChangeText={setTitle} placeholder={project.title} maxLength={120} style={{ maxWidth: 420 }} />
      <View style={s.ways}>
        <Btn main={first} disabled={a.busy} onPress={() => a.run(() => make(null, 'blank'))}>Blank page</Btn>
        <Btn disabled={a.busy} onPress={() => a.run(async () => bring(await pickScript()))}>{a.busy ? 'Working on it' : 'Bring in a file'}</Btn>
        {from > 0 && <Btn disabled={a.busy} onPress={scenes}>Use the {from} scenes in Script & Breakdown</Btn>}
      </View>
      <T kind="small">{Platform.OS === 'web' ? 'You can drop a file here too. ' : ''}{FORMATS} Final Draft, Fountain and backups keep every line exactly as it was.</T><ErrorNote error={a.error} />
    </View>
  );
}

function Open({ x, id }) {
  const { me } = useSession(); const spot = `editor:${id}`; const router = useRouter();
  const r = useLoad(async () => { const had = x.kept[spot]; if (had?.unsaved()) return had; const first = await get(`/api/editor/${id}`); if (first.beatsOn) first.story = (await get(`/api/projects/${x.project.id}/plan`)).item?.id ?? null; x.kept[spot] = makeEditor({ id, first, canEdit: x.canEdit, name: me?.name, api: { get, put, post, patch, del } }); return x.kept[spot]; }, [id]);
  if (r.data) return <Desk x={x} ed={r.data} />;
  return <View style={{ padding: 24, gap: 12, flex: 1 }}>{r.error ? <><ErrorNote error={r.error} /><View style={s.ways}><Btn onPress={r.reload}>Try again</Btn><Btn quiet onPress={() => router.navigate(x.to('editor'))}>All scripts</Btn></View></> : <Loading />}</View>;
}

/** With a story behind it, the script opens beside its beats (module 'beat_script'). */
function Desk({ x, ed }) { const { story } = useDraft(ed); return story ? <Beside key={story} x={x} ed={ed} story={story} /> : <Writing x={x} ed={ed} />; }
function Beside({ x, ed, story }) {
  const p = usePlan(story, x.kept); const w = useDraft(ed); const tie = useTie(p, w); useOneOrder(tie, ed, w); const { beat, write } = useLocalSearchParams(); const router = useRouter(); const ready = Boolean(tie) && !p.loading;
  // The board sends someone here for one beat's pages, or to write them.
  useEffect(() => { if (!ready || !beat) return; if (tie.run(beat)) goToBeat(tie, ed, beat); else if (write && tie.known.has(beat)) ed.tie.write(beat, tie.order, tie.known); else ed.tie.pick(beat); router.setParams({ beat: undefined, write: undefined }); }, [ready, beat]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <Writing x={x} ed={ed} tie={tie} />;
}

function Writing({ x, ed, tie }) {
  const w = useDraft(ed); const { layout } = useLayout(); const router = useRouter(); const a = useAction(); const [ask, setAsk] = useState(''); const noteAt = `note:${ed.id}`; const [note, setNote] = useState(x.kept[noteAt]); const tool = useRef(ed.get().beatsOn ? 'beats' : 'scenes');
  const desk = layout === 'desk'; const narrow = layout === 'compact'; const can = ed.can(); const { conflict, meta } = w; const who = conflict?.updatedByName || 'Someone else'; const rev = meta.revision?.active ? meta.revision.current : null; const lockOn = x.modules.some((m) => m.id === 'review_lock' && m.on); const shut = isShut(meta); const last = meta.revision?.sets.at(-1)?.name ?? 'White';
  const open = (t = tool.current) => { tool.current = t; x.card.show({ id: ed.id, tool: t }); };
  useEffect(() => { if (desk) open(); else x.card.show(null); }, [desk, ed]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (lockOn && !ed.get().review) ed.loadReview().catch(() => {}); }, [ed, lockOn]);   // the panel says so if this didn't work
  useEffect(() => {
    ed.start(); const out = AppState.addEventListener('change', (v) => { if (v !== 'active' && ed.unsaved()) ed.flush(); });
    const warn = (e) => { if (ed.unsaved()) { e.preventDefault(); e.returnValue = ''; } }; if (Platform.OS === 'web') window.addEventListener('beforeunload', warn);
    return () => { ed.leave(); out.remove(); if (Platform.OS === 'web') window.removeEventListener('beforeunload', warn); };
  }, [ed]);
  const tap = (name, icon, on, go) => <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ disabled: !on }} disabled={!on} onPress={go} style={({ hovered }) => [s.tap, hovered && { backgroundColor: c.raised }, !on && { opacity: 0.35 }]}><Icon name={icon} size={19} color={c.fg} /></Pressable>;
  const settle = (how) => a.run(async () => { setAsk(''); await ed.resolve(how); });
  return (
    <View style={{ flex: 1 }}>
      <View style={s.bar}>
        <Pressable accessibilityRole="link" accessibilityLabel="All scripts" onPress={() => router.navigate(x.to('editor'))} style={({ hovered }) => [s.tap, hovered && { backgroundColor: c.raised }]}><Icon name="back" size={19} color={c.muted} /></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={s.name}>{meta.title}</Text>
          <Text numberOfLines={1} accessibilityLiveRegion="polite" style={[s.state, ['conflict', 'error', 'offline'].includes(w.status) && { color: c.bad }]}>{w.said || (w.presence.length > 0 && w.status === 'saved' ? hereLine(w.presence) : STATUS[w.status])}</Text></View>
        {!narrow && rev && <Rev name={rev}>{rev} {meta.lockedAt ? 'pages' : 'revisions'}</Rev>}{!narrow && (meta.lockedAt ? shut && <Rev name={last}>Locked, {last}</Rev> : meta.scenesLocked && <Tag tone="info">Scenes locked</Tag>)}
        {ed.canEdit && !w.looking && <>{tap('Undo', 'undo', can.undo, ed.undo)}{tap('Redo', 'redo', can.redo, ed.redo)}</>}
        {!desk && <Btn small style={{ alignSelf: 'center' }} onPress={() => open()}>Tools</Btn>}
      </View>
      {conflict && (
        <View accessibilityRole="alert" style={s.note}>
          {ask ? (
            <Ask title={ask === 'theirs' ? `Load ${who}'s version and drop yours?` : `Save yours over ${who}'s?`} yes={ask === 'theirs' ? 'Drop mine' : 'Save mine'} no="Go back" busy={a.busy} onNo={() => setAsk('')} onYes={() => settle(ask)}><T kind="small">{ask === 'theirs' ? 'What you wrote since the last save is lost.' : 'Theirs stays in History, so a producer can bring it back.'}</T></Ask>
          ) : <><T kind="strong">{who} saved a newer version.</T><T kind="small">What you wrote is safe here. Pick how to bring the two together.</T><View style={s.ways}><Btn small main disabled={a.busy} onPress={() => settle('merge')}>Combine both</Btn><Btn small onPress={() => setAsk('mine')}>Keep mine</Btn><Btn small quiet onPress={() => setAsk('theirs')}>Use theirs</Btn></View></>}
        </View>
      )}
      {!conflict && w.newer && <View style={s.note}><T kind="small">{w.newer.name || 'A teammate'} saved changes while you were typing.</T><Btn small onPress={() => ed.save({ manual: true })}>Save and combine</Btn></View>}
      {w.looking && <View style={s.note}><T kind="strong">{w.looking.row.label}</T><T kind="small">Saved {when(w.looking.row.created_at)}. This is how the script was then.</T><Btn small main onPress={ed.stopLooking}>Back to the script</Btn></View>}
      {note && !w.looking && <View style={s.note}><T kind="small">{note}</T><Btn small quiet style={{ marginLeft: -12 }} onPress={() => { delete x.kept[noteAt]; setNote(null); }}>Got it</Btn></View>}
      {shut && !w.looking && ed.canSay && <View style={[s.note, s.across]}><T kind="small" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220 }}>This script is locked on the {last} draft. Changes go in as colored pages.</T>{lockOn && <Btn small style={{ alignSelf: 'center' }} onPress={() => open('lock')}>Lock and colors</Btn>}</View>}
      {!ed.canSay && !w.looking && <View style={s.note}><T kind="small">You can read this script and its comments. A producer can make you an editor if you need to write in it.</T></View>}
      {w.error && <View style={s.note}><ErrorNote error={w.error} /><Btn small onPress={() => ed.save({ manual: true })}>Try again</Btn></View>}<ErrorNote error={a.error} />
      {tie && !w.looking && <><TwoOrders tie={tie} ed={ed} x={x} /><Strip tie={tie} ed={ed} open={() => open('beats')} /></>}
      <EditorPage ed={ed} w={w} tie={w.looking ? null : tie} onBeat={(b) => { ed.tie.pick(b); open('beats'); }} onComments={(line) => { ed.focus(line); open('comments'); }} />
      {!w.looking && <SceneAsk ed={ed} w={w} open={() => open('review')} />}
    </View>
  );
}
const s = StyleSheet.create({
  doc: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 4, minHeight: 60, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderTopWidth: 1, borderTopColor: c.soft },
  rev: { flexDirection: 'row', alignItems: 'center', gap: 7 }, swatch: { width: 13, height: 13, borderRadius: 3, borderWidth: 1 },
  start: { gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line }, ways: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 50, paddingHorizontal: 6, backgroundColor: c.head, borderBottomWidth: 1, borderBottomColor: c.desk },
  tap: { width: 40, height: 40, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: f.bold, fontSize: 15, lineHeight: 20, color: c.fg }, state: { fontFamily: f.body, fontSize: 12.5, lineHeight: 17, color: c.muted },
  across: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }, note: { gap: 6, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: c.raised, borderBottomWidth: 1, borderBottomColor: c.line },
});
