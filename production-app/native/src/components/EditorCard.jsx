// The Script Editor's tools, beside the page: scenes, comments, history, the title page, every file it can make, sending the scenes on
// to the breakdown, and what a producer locks once a script is being shot.
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { isShut } from '../../../web/src/lib/review.js';
import * as SP from '../../../web/src/lib/screenplay.js';
import { get, post } from '../lib/api';
import { many, when } from '../lib/calls';
import { KIND, openOn, sceneAt } from '../lib/editor';
import { useAction, useDraft, useLayout, useLoad } from '../lib/hooks';
import { printPage } from '../lib/print';
import { useKept } from '../lib/project';
import { saveFile } from '../lib/saveFile';
import { pagesOf } from '../lib/scenes';
import { useSession } from '../lib/session';
import { c, f } from '../theme';
import Beats from './Beats';
import { ScriptDone } from './Business';
import { Ask } from './DayExtras';
import Flag from './Flag';
import { LockTool, ReviewTool } from './Review';
import { Check, Pick } from './forms';
import { Avatar, Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export default function EditorCard({ x, open }) { const ed = x.kept[`editor:${open.id}`]; return ed ? <Tools x={x} ed={ed} open={open} /> : <Loading />; }

function Tools({ x, ed, open }) {
  const w = useDraft(ed); const { layout } = useLayout(); const n = [...openOn(w.comments).values()].reduce((a, b) => a + b, 0);
  // Where the tools lie over the page, picking something in it puts them away.
  const away = () => { if (layout !== 'desk' && layout !== 'two-pane') x.card.show(null); };
  const lockOn = x.modules.some((m) => m.id === 'review_lock' && m.on);
  const all = [...(w.beatsOn ? [['beats', 'Beats', Beats]] : []), ['scenes', 'Scenes', Scenes], ['comments', n ? `Comments (${n})` : 'Comments', Comments], ...(lockOn ? [['review', 'Review', ReviewTool], ['lock', 'Lock', LockTool]] : []), ['history', 'History', History], ['title', 'Title page', Title], ['export', 'Export', Export], ...(w.scriptOn && x.canEdit ? [['send', lockOn ? 'Breakdown' : 'Send to breakdown', Send]] : []), ...(x.isProducer && !lockOn ? [['shoot', 'Production', Production]] : []), ...(Platform.OS === 'web' ? [['keys', 'Keys', Keys]] : [])];
  const at = all.find(([k]) => k === open.tool) ?? all[0]; const Tool = at[2];
  return (
    <View>
      <View accessibilityRole="tablist" style={s.tabs}>{all.map(([k, l]) => <Pressable key={k} accessibilityRole="tab" aria-selected={k === at[0]} accessibilityState={{ selected: k === at[0] }} onPress={() => x.card.show({ id: ed.id, tool: k })} style={({ hovered }) => [s.tab, hovered && { backgroundColor: c.raised }, k === at[0] && { backgroundColor: c.goldWash }]}><Text style={[s.tabText, k === at[0] && { color: c.gold }]}>{l}</Text></Pressable>)}</View>
      <Tool key={at[0]} x={x} ed={ed} w={w} away={away} />
    </View>
  );
}

function Scenes({ ed, w, away }) {
  const [ask, setAsk] = useState(''); const here = sceneAt(w.els, w.focusId); const { scenes, pageCount } = w.info; const locked = w.meta.scenesLocked;
  return (
    <View>
      <T kind="small" style={{ marginBottom: 6 }}>{many(scenes.length, 'scene')}, about {many(pageCount, 'page')}</T>
      {!scenes.length && <T kind="small">Scenes show up here as you write headings like INT. KITCHEN - NIGHT.</T>}
      {scenes.map((q) => (
        <View key={q.id}>
          <Pressable accessibilityRole="button" aria-current={q.id === here ? 'true' : undefined} onPress={() => { ed.goTo(q.id); away(); }} style={({ hovered }) => [s.scene, hovered && { backgroundColor: c.raised }, q.id === here && { backgroundColor: c.goldWash }]}>
            <Text style={[s.sceneNo, q.id === here && { color: c.gold }]}>{q.number}</Text><Text numberOfLines={2} style={[s.sceneText, q.omitted && { color: c.faint }]}>{q.omitted ? 'Omitted' : q.heading || 'New scene'}</Text><T kind="small">{q.omitted ? `p. ${q.page}` : `${pagesOf(q.eighths)}, p. ${q.page}`}</T>
          </Pressable>
          {ed.canEdit && locked && q.id === here && !q.omitted && (ask === q.id ? <Ask title={`Omit scene ${q.number}?`} yes="Omit it" no="Keep it" onNo={() => setAsk('')} onYes={() => { ed.omit(q.id); setAsk(''); }}><T kind="small">Its lines come out, and a heading that says OMITTED keeps the number.</T></Ask> : <Btn small quiet onPress={() => setAsk(q.id)}>Omit this scene</Btn>)}
        </View>
      ))}
    </View>
  );
}

function Comments({ x, ed, w, away }) {
  const { me } = useSession(); const a = useAction(); const [show, setShow] = useState('open'); const [body, setBody, clearBody] = useKept(x, `comment:${ed.id}`, ''); const [reply, setReply] = useState(null); const [ask, setAsk] = useState(null);
  const line = w.els.find((e) => e.id === w.focusId); const roots = w.comments.filter((k) => !k.parent_id && (show === 'all' || !k.resolved_at)).reverse();
  return (
    <View style={{ gap: 12 }}>
      {ed.canSay && <View>
        <T kind="small">{line ? 'About this line' : 'Tap a line in the script, then write about it here.'}</T>{line && <Quote>{SP.displayText(line) || 'An empty line'}</Quote>}
        <Field bare label="Comment" value={body} onChangeText={setBody} multiline maxLength={2000} placeholder="What should change here?" style={{ marginTop: 8 }} /><Btn small main style={{ marginTop: 8 }} disabled={a.busy || !line || !body.trim()} onPress={() => a.run(async () => { await ed.comment(body); clearBody(); })}>Add the comment</Btn>
      </View>}
      <Choice label="Which comments" options={[['open', 'Open'], ['all', 'All']]} value={show} onChange={setShow} /><ErrorNote error={a.error} />
      {!roots.length && <T kind="small">{show === 'open' ? 'No open comments.' : 'No comments yet.'}</T>}
      {roots.map((k) => {
        const on = w.els.find((e) => e.id === k.element_id);
        return (
          <View key={k.id} style={s.thread}>
            <Pressable accessibilityRole="button" disabled={!on} onPress={() => { ed.goTo(k.element_id); away(); }}><Quote>{on ? SP.displayText(on) || k.quote : k.hidden ? 'A line' : `${k.quote || 'A line'} (no longer in the script)`}</Quote></Pressable>
            {[k, ...w.comments.filter((r) => r.parent_id === k.id)].map((r) => (r.hidden ? <T key={r.id} kind="small">A comment from someone you blocked.</T> : (
              <View key={r.id} style={{ flexDirection: 'row', gap: 9 }}><Avatar name={r.author_name} size={26} />
                <View style={{ flex: 1 }}><T kind="small">{r.author_name}, {when(r.created_at)}</T><T>{r.body}</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {ed.canSay && (r.author_id === me?.id || x.isProducer) && (ask === r.id ? <Ask title={r.id === k.id ? 'Delete this and its replies?' : 'Delete this reply?'} yes="Delete it" no="Keep it" busy={a.busy} onNo={() => setAsk(null)} onYes={() => a.run(async () => { await ed.uncomment(r); setAsk(null); })} /> : <Btn small quiet style={s.in} accessibilityLabel={`Delete what ${r.author_name} wrote`} onPress={() => setAsk(r.id)}>Delete</Btn>)}
                    {r.author_id && r.author_id !== me?.id && <Flag kind="comment" id={r.id} what={`what ${r.author_name} wrote`} person={{ id: r.author_id, name: r.author_name }} onBlocked={ed.freshComments} />}
                  </View>
                </View></View>
            )))}
            {k.resolved_at && <T kind="small">Settled by {k.resolved_by_name}, {when(k.resolved_at)}</T>}
            {ed.canSay && (reply?.id === k.id ? <View style={{ gap: 8 }}><Field bare label="Reply" value={reply.body} multiline maxLength={2000} onChangeText={(v) => setReply({ id: k.id, body: v })} style={{ marginTop: 0 }} /><View style={s.line}><Btn small main disabled={a.busy || !reply.body.trim()} onPress={() => a.run(async () => { await ed.comment(reply.body, k.id); setReply(null); })}>Reply</Btn><Btn small quiet onPress={() => setReply(null)}>Cancel</Btn></View></View>
              : <View style={[s.line, s.in]}><Btn small quiet onPress={() => setReply({ id: k.id, body: '' })}>Reply</Btn><Btn small quiet disabled={a.busy} onPress={() => a.run(() => ed.settle(k))}>{k.resolved_at ? 'Open again' : 'Mark as settled'}</Btn></View>)}
          </View>
        );
      })}
    </View>
  );
}
const Quote = ({ children }) => <Text numberOfLines={3} style={s.quote}>{children}</Text>;

function History({ x, ed, w, away }) {
  const r = useLoad(() => get(`/api/editor/${ed.id}/versions`), [ed.id, w.meta.version]); const a = useAction(); const [label, setLabel] = useState(''); const [ask, setAsk] = useState(null); const act = (fn) => a.run(async () => { await fn(); setAsk(null); r.reload(); });
  return (
    <View style={{ gap: 10 }}>
      {ed.canSay && <View style={[s.line, { alignItems: 'flex-end' }]}><Field label="Save a version with a name" value={label} onChangeText={setLabel} maxLength={120} placeholder="Table read draft" style={{ flex: 1, minWidth: 150, marginTop: 0 }} /><Btn main style={{ alignSelf: 'flex-end' }} disabled={a.busy || !label.trim()} onPress={() => act(async () => { await ed.keep(label.trim()); setLabel(''); })}>Save</Btn></View>}
      <T kind="small">The app also keeps a copy every few saves, and before anything big changes. {x.isProducer ? 'Bringing one back keeps the script as it is now, too.' : 'A producer can bring one back.'}</T>
      {r.loading && !r.data && <Loading />}<ErrorNote error={r.error || a.error} />
      {r.data?.versions.map((v) => (
        <View key={v.id} style={s.item}>
          <T kind="strong">{v.label || KIND[v.kind]}</T><T kind="small">{v.label && v.label !== KIND[v.kind] ? `${KIND[v.kind]}, ` : ''}{when(v.created_at)}{v.created_by_name ? `, ${v.created_by_name}` : ''}</T>
          {ask === v.id ? <Ask title="Bring this version back?" yes="Bring it back" busy={a.busy} onNo={() => setAsk(null)} onYes={() => act(() => ed.restore(v))}><T kind="small">The script as it is now goes into History first, so nothing is lost.</T></Ask>
            : <View style={[s.line, s.in]}><Btn small quiet accessibilityLabel={`Look at ${v.label || KIND[v.kind]}`} disabled={a.busy} onPress={() => a.run(async () => { await ed.look(v); away(); })}>Look at it</Btn>{x.isProducer && !isShut(w.meta) && <Btn small quiet accessibilityLabel={`Bring back ${v.label || KIND[v.kind]}`} onPress={() => setAsk(v.id)}>Bring it back</Btn>}</View>}
        </View>
      ))}
    </View>
  );
}

function Title({ ed, w }) {
  const [name, setName] = useState(w.meta.title); const a = useAction(); useEffect(() => { setName(w.meta.title); }, [w.meta.title]);
  const rename = () => { const t = name.trim(); if (!t || t === w.meta.title) { setName(w.meta.title); return; } a.run(() => ed.rename(t)); };
  return (
    <View>
      <T kind="small">This goes on the first page of a PDF, Final Draft, Word and the other files.</T>
      {SP.TITLE_KEYS.map((k) => <Field key={k} label={SP.TITLE_LABELS[k]} value={w.tp[k]} editable={ed.canEdit} multiline={k === 'contact'} maxLength={k === 'contact' ? 600 : 300} placeholder={{ credit: 'Written by', draftDate: 'First draft, December 2026', contact: 'Name, phone, email' }[k]} onChangeText={(v) => ed.title(k, v)} />)}
      {ed.canSay && <Field label="Name in this app" hint="What the script is called in the list. It isn't printed." value={name} maxLength={120} onChangeText={setName} onBlur={rename} onSubmitEditing={rename} style={{ marginTop: 24 }} />}<ErrorNote error={a.error} />
    </View>
  );
}

function Export({ ed, w }) {
  const a = useAction(); const [numbers, setNumbers] = useState(true); const [color, setColor] = useState(false); const [said, say] = useState('');
  const run = (id) => a.run(async () => {
    say(''); const o = SP.exportDoc(id, ed.doc(), { title: w.meta.title, revisionSets: w.meta.revision?.sets || [], scenesLocked: w.meta.scenesLocked, comments: w.comments, colorPages: color, sceneNumbers: numbers });
    if (id === 'pdf') await printPage(o.data); else say((await saveFile(o.filename, o.data, o.mime)) && `${o.filename} is saved.`);
  });
  const pdf = SP.EXPORTS[0];
  return (
    <View>
      <Btn main disabled={a.busy} onPress={() => run(pdf.id)}>Print or save as PDF</Btn>
      <Check label="Scene numbers on both sides" on={numbers} onChange={setNumbers} />{(w.meta.revision?.sets || []).length > 0 && <Check label="Tint the pages that carry revisions" on={color} onChange={setColor} />}
      <T kind="strong" style={{ marginTop: 12, marginBottom: 8 }}>For another app</T>
      {SP.EXPORTS.slice(1).map((e) => <Pressable key={e.id} accessibilityRole="button" disabled={a.busy} onPress={() => run(e.id)} style={({ hovered }) => [s.item, { marginHorizontal: -8, paddingHorizontal: 8 }, hovered && { backgroundColor: c.raised }]}><T kind="strong" color={c.gold}>{e.label}</T><T kind="small">{e.note}</T></Pressable>)}
      {said ? <T kind="small" color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 8 }}>{said}</T> : null}<ErrorNote error={a.error} />
      <T kind="small" style={{ marginTop: 14 }}>WriterDuet keeps its own .wdz format private. It opens the Final Draft and Fountain files fine.</T>
    </View>
  );
}

function Send({ x, ed, w }) {
  const a = useAction(); const [ask, setAsk] = useState(false); const [sent, setSent] = useState(null); const n = w.info.scenes.filter((q) => !q.omitted).length;
  const go = () => a.run(async () => { await ed.flush(); const scenes = SP.toBreakdownScenes(ed.doc(), w.meta.scenesLocked); const r = await post(`/api/projects/${x.project.id}/script`, { filename: `${w.meta.title} (Script Editor)`, format: 'script editor', pageCount: w.info.pageCount, warnings: [], scenes }); setSent(r.scenes); setAsk(false); });
  return (
    <View style={{ gap: 10 }}>
      <T>Send this script's scenes to Script & Breakdown, where the shot list and the call sheets pick them up.</T>
      <T kind="small">What you tagged there (props, wardrobe, cast and the rest) stays with the scene that has the same number. {w.meta.scenesLocked ? 'Scene numbers are locked, so the tags stay put as scenes come and go.' : 'Scene numbers aren\'t locked yet, so if a scene is added or cut, the tags after it move with the number.'}</T>
      {ask ? <Ask title={`Send ${many(n, 'scene')}?`} yes="Send them" busy={a.busy} onNo={() => setAsk(false)} onYes={go}><T kind="small">They replace the scenes in Script & Breakdown.</T></Ask> : <Btn main={sent === null} disabled={!n} onPress={() => { setSent(null); setAsk(true); }}>Send to Script & Breakdown</Btn>}
      {!n && <T kind="small">Write a scene heading first, like INT. KITCHEN - NIGHT.</T>}{sent !== null && <View style={{ gap: 6 }}><T color={c.ok} accessibilityLiveRegion="polite">Sent {many(sent, 'scene')}.</T><Btn small onPress={() => x.go('script')}>Open Script & Breakdown</Btn></View>}<ErrorNote error={a.error} />
      <ScriptDone x={x} />
    </View>
  );
}

function Production({ ed, w }) {
  const a = useAction(); const { scenesLocked: locked, lockedAt: done, revision } = w.meta; const sets = revision?.sets || []; const [name, setName] = useState(null); const [fresh, setFresh] = useState(false); const [ask, setAsk] = useState(false); const color = (!done && name) || SP.nextRevisionName(sets);
  return (
    <View style={{ gap: 8 }}>
      <T kind="h2" accessibilityRole="header">Scene numbers</T>
      <T kind="small">{locked ? 'Locked. New scenes get a letter, like 12A, and a scene that\'s cut stays as OMITTED.' : 'They count up as you write. Lock them once the breakdown, the shot list or the schedule use them.'}</T>
      {done ? null : ask ? <Ask title="Unlock the scene numbers?" yes="Unlock them" no="Keep them locked" busy={a.busy} onNo={() => setAsk(false)} onYes={() => a.run(async () => { await ed.lock(false); setAsk(false); })}><T kind="small">Scenes are counted again from 1, and the OMITTED headings go.</T></Ask> : <Btn small disabled={a.busy} onPress={() => (locked ? setAsk(true) : a.run(() => ed.lock(true)))}>{locked ? 'Unlock scene numbers' : 'Lock scene numbers'}</Btn>}
      <T kind="h2" accessibilityRole="header" style={{ marginTop: 18 }}>Colored revisions</T>
      {revision?.active ? <><T>{revision.current} revisions are on. Each line that changes gets a mark in the margin.</T><Btn small disabled={a.busy} onPress={() => a.run(ed.stopRevising)}>Stop marking changes</Btn></> : <T kind="small">Once a script is out, each round of changes gets the next color, so everyone can see what's new.</T>}
      {!done && <Pick label={revision?.active ? 'Next color' : 'Color'} value={color} options={SP.REVISION_NAMES.slice(1).map((n) => [n, n])} onChange={setName} />}{sets.length > 0 && <Check label="Take off the marks from earlier rounds" on={fresh} onChange={setFresh} />}
      <Btn small disabled={a.busy} onPress={() => a.run(async () => { await ed.revise(color, fresh); setName(null); setFresh(false); })}>Start {color} revisions</Btn>
      {sets.length > 0 && <View style={{ marginTop: 6 }}>{sets.map((q, i) => <T key={i} kind="small">{q.name}: started {when(q.startedAt)}{q.startedBy ? ` by ${q.startedBy}` : ''}</T>)}</View>}<ErrorNote error={a.error} />
    </View>
  );
}

const MOD = Platform.OS === 'web' && /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || '') ? 'Cmd' : 'Ctrl';
const KEYS = [['Enter', 'Next line. On an empty line, change what it is'], ['Shift and Enter', 'Another line of the same kind'], ['Tab', 'Change the kind of line, or take a name'], ['Shift and Tab', 'Change it the other way'], ['Ctrl and 1 to 8', SP.TYPES.map((t) => SP.TYPE_LABELS[t]).join(', ')], [`${MOD} and Z`, 'Undo. Add Shift to redo'], [`${MOD} and S`, 'Save now'], ['Up and Down', 'Move between lines, or through names']];
const Keys = () => <View>{KEYS.map(([k, v]) => <View key={k} style={s.item}><T kind="strong">{k}</T><T kind="small">{v}</T></View>)}<T kind="small" style={{ marginTop: 10 }}>Typing INT. or EXT. in an action line makes a scene heading. An opening bracket in dialogue makes an aside.</T></View>;

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginHorizontal: -6, marginBottom: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.line }, tab: { minHeight: 34, paddingHorizontal: 9, borderRadius: 4, justifyContent: 'center' }, tabText: { fontFamily: f.mid, fontSize: 13, color: c.fg },
  scene: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 6, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 4 }, sceneNo: { width: 30, fontFamily: f.bold, fontSize: 13, color: c.muted }, sceneText: { flex: 1, fontFamily: f.mid, fontSize: 13.5, lineHeight: 18, color: c.fg },
  quote: { fontFamily: f.script, fontSize: 14, lineHeight: 19, color: c.muted, borderLeftWidth: 2, borderLeftColor: c.line, paddingLeft: 10, marginTop: 4 }, thread: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, in: { marginLeft: -12 }, item: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.soft },
});
