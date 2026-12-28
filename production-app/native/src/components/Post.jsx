// The edit, following DaVinci's own pages: the cuts and the two locks (module 'cuts'), effects and titles ('effects'), color ('color') and
// sound ('sound'). The work happens in DaVinci. These say where it stands and hold what it needs. All four share one sheet, so a cut, a shot
// or a song opens in the same panel whichever of them you're on.
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { strToU8, zipSync } from 'fflate';
import { linkOf } from '../../../web/src/lib/casting.js';
import { grade, hex, PATCHES, rgb, waysFor } from '../../../web/src/lib/lut.js';
import * as P from '../../../web/src/lib/postPlan.js';
import { get, put } from '../lib/api';
import { savedWord } from '../lib/draft';
import { useDraft, useLayout } from '../lib/hooks';
import { cutLine, doneWord, lutOf, makePost, short, songWord, STATE } from '../lib/post';
import { useSession } from '../lib/session';
import { saveFile } from '../lib/saveFile';
import { c, f } from '../theme';
import { Tag } from './CastParts';
import { Row, Top } from './Footage';
import { Icon } from './icons';
import { Clash, useOpen } from './Plan';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

export const postFor = (x) => (x.kept[`post:${x.project.id}`] ??= makePost(x.project.id, { get, put }));
export const usePostBeside = (x) => { const p = postFor(x); return { ...useDraft(p.d), ...p }; };
const ROOMS = { cuts: Cuts, effects: Effects, color: Color, sound: Sound };

export default function Post({ x, room }) {
  const p = useOpen(postFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); const scroll = useRef(null); const { now, all, ui } = p;
  if (!now || !all) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const pad = layout === 'compact' ? 16 : 20; const Room = ROOMS[room];
  return (
    <View key="post" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 20 }}>
        <View style={s.bar}>{ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={p.undo} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}<T kind="small" accessibilityLiveRegion="polite">{ui.clash ? 'Not saved' : savedWord(p)}</T></View>
        {p.saveError && !ui.clash && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
        {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={P.NAMES} own={[]} />}
        <Room x={x} p={p} now={now} all={all} roomy={Math.min(wide, 980) - pad * 2 >= 560} wide={wide} />
      </View></ScrollView>}
    </View>
  );
}
const H = ({ children, say }) => <View style={{ gap: 1, marginBottom: 4 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small" style={{ maxWidth: 600 }}>{say}</T> : null}</View>;
const Cell = ({ icon, words }) => <View style={s.face}>{words ? <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.faceText}>{words}</Text> : <Icon name={icon} size={18} color={c.muted} />}</View>;

/** The way through post, with where the film is. */
function Way({ rows, x }) {
  const at = rows.findIndex((r) => r.state !== 'done' && r.state !== 'skip'); const tap = { picture: () => x.card.show({ kind: 'lock', id: 'picture' }), final: () => x.card.show({ kind: 'lock', id: 'final' }), effects: () => x.go('effects'), color: () => x.go('color'), sound: () => x.go('sound') };
  return <View>{rows.map((r, i) => { const done = r.state === 'done'; const here = i === at; const go = tap[r.id]; const words = [r.say, r.on && short(r.on), !done && r.due && `planned for ${short(r.due)}`].filter(Boolean).join(', ').replace(/^p/, 'P'); return (
    <Pressable key={r.id} disabled={!go} accessibilityRole={go ? 'button' : undefined} accessibilityLabel={[r.name, done ? 'Done' : here ? 'You\'re here' : '', words].filter(Boolean).join('. ')} onPress={go} style={({ hovered }) => [s.way, hovered && go && { backgroundColor: c.head }]}>
      <View style={{ width: 24, alignSelf: 'stretch', alignItems: 'center' }}>{i > 0 && <View style={[s.wire, { top: -9, height: 13 }, i <= at || at < 0 ? { backgroundColor: c.ok } : null]} />}<View style={[s.knot, done && { backgroundColor: c.ok, borderColor: c.ok }, here && { borderColor: c.gold, backgroundColor: c.goldWash }]}>{done ? <Icon name={['picture', 'final'].includes(r.id) ? 'done' : 'done'} size={13} color={c.goldInk} /> : null}</View></View>
      <View style={{ flex: 1, minWidth: 0 }}><T kind={here ? 'strong' : 'body'} color={done || here ? c.fg : c.muted}>{r.name}</T>{words ? <T kind="small">{words}</T> : null}</View>{go ? <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="back" size={15} color={c.faint} /></View> : null}
    </Pressable>); })}</View>;
}

function Cuts({ x, p, now, all, roomy }) {
  const { me } = useSession();  const rows = P.stepsOf(now, all); const cut = P.currentCut(now); const [at, setAt] = useState(''); const [text, setText] = useState(''); const picture = P.lockOf(now, 'picture'); const secs = P.secsFrom(at); const notes = cut ? P.notesOn(now, cut.id) : []; const open = notes.filter((n) => !n.done);
  const add = () => { const n = P.blank('cuts', { kind: P.nextKind(now), on: new Date().toISOString().slice(0, 10) }); p.act({ cuts: [...now.cuts, n], latest: n.id }, 'adding a cut'); x.card.show({ kind: 'cut', id: n.id }); }; const say = () => { p.act({ notes: [...now.notes, P.blank('notes', { cut: cut.id, at: secs, text: text.trim(), by: me?.name ?? '' })] }, 'adding a note'); setAt(''); setText(''); };
  return (
    <>
      <Top title="Cuts & locks" say="Export each cut from DaVinci, put it somewhere private, and add its link. Everyone watches the same one."><Btn main={!cut} onPress={add}>{cut ? 'Add the next cut' : 'Add your first cut'}</Btn></Top>
      <View style={roomy ? { flexDirection: 'row', gap: 28 } : { gap: 24 }}>
        <View style={roomy ? { width: 250 } : null}><Way rows={rows} x={x} /></View>
        <View style={[{ gap: 22 }, roomy && { flex: 1, minWidth: 0 }]}>
          {cut ? <View style={s.now}><View style={{ gap: 2 }}><T kind="small" color={c.gold}>The current cut</T><T kind="h2" accessibilityRole="header">{P.cutName(now, cut)}</T>{cutLine(cut) ? <T kind="small">{cutLine(cut)}</T> : null}{cut.note ? <T style={{ marginTop: 4 }}>{cut.note}</T> : null}</View>
            <View style={s.line}>{linkOf(cut.link) ? <Btn main small accessibilityRole="link" onPress={() => Linking.openURL(linkOf(cut.link))}>Watch it</Btn> : <Btn small onPress={() => x.card.show({ kind: 'cut', id: cut.id })}>Add its link</Btn>}<Btn small quiet onPress={() => x.card.show({ kind: 'cut', id: cut.id })}>Open</Btn></View></View> : <T style={{ maxWidth: 520 }}>{x.has('footage') ? 'The first cut from your footage is where this starts.' : 'Most films go from an assembly cut with everything in it, to one or two rough cuts, to a fine cut.'}</T>}
          {cut && <View style={{ gap: 6 }}><H say={picture ? 'The picture is locked, so a new note means opening it again.' : 'The time first, then what you\'d change.'}>Notes{open.length ? `, ${open.length} open` : ''}</H>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}><Field label="At" value={at} placeholder="4:09" maxLength={8} onChangeText={setAt} style={{ marginTop: 0, width: 78 }} /><Field label="Note" value={text} maxLength={P.LIMITS.note} placeholder="Hold on her face longer" onChangeText={setText} onSubmitEditing={() => text.trim() && (!at || secs !== null) && say()} style={{ marginTop: 0, flex: 1 }} /><Btn disabled={!text.trim() || Boolean(at && secs === null)} onPress={say} style={{ alignSelf: 'flex-end' }}>Add</Btn></View>{at && secs === null ? <T kind="small" color={c.bad}>Write the time like 4:09 or 1:04:09.</T> : null}
            <View>{notes.map((n) => <Note key={n.id} n={n} p={p} />)}</View></View>}
          {now.cuts.length > 1 && <View><H>Earlier cuts</H>{[...now.cuts].reverse().filter((k) => k.id !== cut?.id).map((k) => <Row key={k.id} x={x} roomy={false} open={{ kind: 'cut', id: k.id }} title={P.cutName(now, k)} say={cutLine(k)} />)}</View>}
        </View>
      </View>
    </>
  );
}
export function Note({ n, p }) {
  const set = (done) => p.act(P.setIn(p.d.get().now, 'notes', n.id, { done }), done ? 'finishing a note' : 'opening a note again');
  return <View style={s.noteRow}><Pressable accessibilityRole="checkbox" aria-checked={n.done} accessibilityState={{ checked: n.done }} accessibilityLabel={`${n.text}, done`} onPress={() => set(!n.done)} style={s.tickBox}><View style={[s.tick, n.done && { backgroundColor: c.gold, borderColor: c.gold }]}>{n.done && <Icon name="done" size={15} color={c.goldInk} />}</View></Pressable>{n.at !== null && <Text maxFontSizeMultiplier={1.4} style={s.time}>{P.clockOf(n.at)}</Text>}<View style={{ flex: 1, minWidth: 0, paddingVertical: 11 }}><T color={n.done ? c.muted : c.fg}>{n.text}</T>{n.by ? <T kind="small">{n.by}</T> : null}</View><Pressable accessibilityRole="button" accessibilityLabel={`Take off the note ${n.text}`} hitSlop={6} onPress={() => p.act(P.dropIn(p.d.get().now, 'notes', n.id), 'taking off a note')} style={s.x}><Icon name="close" size={14} color={c.faint} /></Pressable></View>;
}

function Effects({ x, p, now, all, roomy }) {
  const waiting = P.effectsWaiting(now, all); const titles = P.titlesOf(now); const add = (more, say = 'adding a shot') => { const n = P.blank('shots', more); p.act({ shots: [...p.d.get().now.shots, n] }, say); return n; }; const order = (all.scenes ?? []).map((q) => q.number); const list = [...now.shots].sort((a, b) => (order.indexOf(a.scene) + 1 || 1e6) - (order.indexOf(b.scene) + 1 || 1e6));
  return (
    <>
      <Top title="Effects & titles" say={doneWord([...now.shots, ...titles]) || 'After the picture is locked, so no shot is worked on and then cut.'}><Btn main={!list.length} onPress={() => x.card.show({ kind: 'shot', id: add().id })}>Add a shot</Btn></Top>
      {waiting.length > 0 && <View style={s.now}><View style={{ gap: 2 }}><T kind="strong">Your breakdown has {waiting.length === 1 ? 'one effect' : `${waiting.length} effects`} that {waiting.length === 1 ? 'isn\'t' : 'aren\'t'} on this list</T><T kind="small">{waiting.slice(0, 6).map((e) => `Scene ${e.scene}: ${e.what}`).join('. ')}{waiting.length > 6 ? `, and ${waiting.length - 6} more` : ''}</T></View><Btn small onPress={() => p.act({ shots: [...now.shots, ...waiting.map((e) => P.blank('shots', { scene: e.scene, what: e.what }))] }, 'adding the breakdown\'s effects')}>Add {waiting.length === 1 ? 'it' : 'them'}</Btn></View>}
      <View><H>Shots</H>{list.length ? list.map((q) => <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'shot', id: q.id }} face={<Cell words={q.scene || '?'} />} label={[q.scene && `Scene ${q.scene}`, q.what].filter(Boolean).join('. ')} title={q.what || 'Say what it is'} say={q.scene ? `Scene ${q.scene}` : 'No scene yet'} more={q.who} tag={STATE[q.state]} />) : <T kind="small">A sign to paint out, a phone screen to fill, a muzzle flash. Fusion, inside DaVinci, does most of these.</T>}</View>
      <View><H>Titles</H>{titles.map((t) => <Row key={t.id} x={x} roomy={roomy} open={{ kind: 'title', id: t.id }} title={t.what || t.name || 'A title'} say={t.words.split('\n')[0]} more="" tag={STATE[t.state]} />)}<Btn small quiet style={{ marginLeft: -12, marginTop: 4 }} onPress={() => { const n = P.blank('titles', { what: 'New title' }); p.act({ titles: [...now.titles, n] }, 'adding a title'); x.card.show({ kind: 'title', id: n.id }); }}>Add a title</Btn></View>
    </>
  );
}

const Jobs = ({ x, p, now, prefix, roomy }) => <View><H>What's left</H>{P.jobsIn(now, prefix).map((j) => <Row key={j.id} x={x} roomy={roomy} open={{ kind: 'job', id: j.id }} title={j.name || 'Name this job'} say={j.say} more={j.who} tag={STATE[j.state]} />)}<Btn small quiet style={{ marginLeft: -12, marginTop: 4 }} onPress={() => { const id = `${prefix}+${P.newId('')}`; p.act(P.setIn(now, 'jobs', id, { name: 'New job' }), 'adding a job'); x.card.show({ kind: 'job', id }); }}>Add a job</Btn></View>;

/** The same everyday things before and after a look: skin from deep to pale, sky, leaves, a lamp, night and a white wall. */
export function Swatches({ look, amount, tall = 40 }) {
  const strip = (paint, label) => <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', height: tall }}>{PATCHES.map(([n, h]) => <View key={n} style={{ flex: 1, backgroundColor: paint(h) }} />)}</View>;
  return <View style={{ borderRadius: 4, overflow: 'hidden', gap: 2 }}>{strip((h) => h, `As shot: ${PATCHES.map(([n]) => n.toLowerCase()).join(', ')}`)}{strip((h) => hex(grade(rgb(h), look, amount)), 'The same with this look on')}</View>;
}
function Color({ x, p, now, all, wide }) {
  const looks = P.looksFor(now, all); const picked = looks.filter((l) => l.pick); const [said, say] = useState(''); const film = all.film.title;
  const down = async () => { const files = {}; for (const l of picked) { const [name, text] = lutOf(film, l, l.pick); files[name] = strToU8(text); } say(await saveFile(`${film.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Film'} looks.zip`, zipSync(files, { level: 6 }), 'application/zip')); };
  return (
    <>
      <Top title="Color" say="Each look in the director's vision book, turned into a LUT your colorist can put on in DaVinci. Pick one of three ways, or make it your own. It's where the grade starts, and matching the shots comes after.">{picked.length > 1 && <Btn main onPress={down}>Save all {picked.length} LUTs</Btn>}</Top>
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}
      {looks.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{looks.map((l) => { const w = l.pick ?? waysFor(l)[1]; const on = x.card.open?.kind === 'look' && x.card.open.id === l.id; return (
        <Pressable key={l.id} accessibilityRole="button" accessibilityLabel={`${l.name || 'A look'}. ${l.pick ? l.pick.name : 'Not picked yet'}`} onPress={() => x.card.show({ kind: 'look', id: l.id })} style={({ hovered }) => [s.look, wide >= 720 ? { flexBasis: '46%', maxWidth: '49%' } : { flexBasis: '100%' }, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}>
          <Swatches look={w.look} amount={w.amount} /><View style={{ gap: 6, padding: 12 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}><T kind="h2" style={{ flex: 1 }}>{l.name || 'A look without a name'}</T><Tag tone={l.pick ? 'ok' : ''}>{l.pick ? l.pick.name : 'Not picked yet'}</Tag></View>{l.scenes.length > 0 && <T kind="small">{l.scenes.length === 1 ? 'Scene' : 'Scenes'} {l.scenes.join(', ')}</T>}{l.feel ? <T numberOfLines={2}>{l.feel}</T> : null}{l.colors.length > 0 && <View accessible={false} style={{ flexDirection: 'row', height: 10, borderRadius: 3, overflow: 'hidden' }}>{l.colors.map((q, i) => <View key={i} style={{ flex: 1, backgroundColor: q }} />)}</View>}</View>
        </Pressable>); })}</View>
        : <View style={{ gap: 10 }}><T style={{ maxWidth: 560 }}>{all.looks === null ? 'Looks come from the director\'s vision book, which is switched off for this film.' : 'There are no looks in the vision book yet. Give one a name, a few colors and how it should feel, and it shows up here.'}</T>{x.has('vision') && <Btn main onPress={() => x.go('vision')}>Open the vision book</Btn>}</View>}
      {looks.length > 0 && <T kind="small" style={{ maxWidth: 600 }}>In DaVinci, open Project Settings, then Color Management, then Open LUT Folder, and put the files there. Turn your camera's own picture into Rec.709 first, then put the look after it.</T>}
      <Jobs x={x} p={p} now={now} prefix="color" roomy={wide >= 600} />
    </>
  );
}

function Sound({ x, p, now, all, roomy }) {
  const songs = P.songsOf(now, all); const open = now.lines.filter((l) => !l.done).length; const add = (list, say) => { const n = P.blank(list); p.act({ [list]: [...now[list], n] }, say); x.card.show({ kind: { lines: 'line', music: 'song' }[list], id: n.id }); }; const bad = songs.filter((m) => !m.clear).length;
  return (
    <>
      <Top title="Sound" say="The last part of the edit, done on DaVinci's Fairlight page. Keep dialogue, music and effects on their own tracks all the way, so you can give anyone the version they need." />
      <Jobs x={x} p={p} now={now} prefix="sound" roomy={roomy} />
      <View><View style={s.head}><View style={{ flex: 1 }}><H say="Lines the actor says again to the picture, because the take can't be cleaned up.">Lines to record again{open ? `, ${open} to go` : ''}</H></View><Btn small onPress={() => add('lines', 'adding a line')}>Add a line</Btn></View>{now.lines.map((l) => <Row key={l.id} x={x} roomy={roomy} open={{ kind: 'line', id: l.id }} title={l.words || 'Write the line'} say={[l.who, l.scene && `Scene ${l.scene}`].filter(Boolean).join(', ')} more={l.why} tag={l.done ? STATE.done : STATE['']} />)}</View>
      <View><View style={s.head}><View style={{ flex: 1 }}><H say={bad ? `${bad === 1 ? 'One piece needs' : `${bad} pieces need`} its rights before the film can be shown anywhere.`.replace('pieces need its', 'pieces need their') : 'Every piece needs its rights on paper before the film can be shown anywhere.'}>Music</H></View><Btn small onPress={() => add('music', 'adding music')}>Add music</Btn></View>{songs.map((m) => <Row key={m.id} x={x} roomy={roomy} open={{ kind: 'song', id: m.id }} title={m.title || 'No title yet'} say={[m.from, m.scene && `Scene ${m.scene}`].filter(Boolean).join(', ')} tag={songWord(m)} />)}</View>
    </>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, minHeight: 32, marginBottom: -14 }, undo: { width: 36, height: 32, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  face: { width: 40, height: 40, borderRadius: 5, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }, faceText: { fontFamily: f.display, fontSize: 18, color: c.fg }, now: { gap: 12, padding: 14, borderRadius: 6, backgroundColor: c.head },
  way: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingVertical: 6, borderRadius: 5 }, knot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.line, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center', marginTop: 'auto', marginBottom: 'auto' }, wire: { position: 'absolute', width: 2, backgroundColor: c.line },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, borderTopWidth: 1, borderTopColor: c.soft }, tickBox: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }, tick: { width: 22, height: 22, borderRadius: 5, borderWidth: 1, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' }, time: { fontFamily: f.mid, fontSize: 13.5, lineHeight: 20, color: c.gold, marginTop: 11, minWidth: 40, fontVariant: ['tabular-nums'] }, x: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  look: { flexGrow: 1, flexShrink: 1, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head, overflow: 'hidden' },
});
