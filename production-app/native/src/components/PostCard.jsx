// The panel beside the edit: a cut, a lock, an effects shot, a title, a job, a line to record again, a piece of music, or a look for color.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import { cleanLook, LEVELS, waysFor } from '../../../web/src/lib/lut.js';
import * as P from '../../../web/src/lib/postPlan.js';
import { post } from '../lib/api';
import { todayIs } from '../lib/dates';
import { useAction } from '../lib/hooks';
import { cutLine, lutOf, short, songWord } from '../lib/post';
import { saveFile } from '../lib/saveFile';
import { c } from '../theme';
import { Fold, Tag } from './CastParts';
import { Check, DayField, Pick } from './forms';
import { Chip, Chips, Stepper } from './PrevisParts';
import { Note, Swatches, usePostBeside } from './Post';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const postTitle = (o) => ({ cut: 'Cut', lock: 'Lock', shot: 'Effects shot', title: 'Title', job: 'Job', line: 'Line to record', song: 'Music', look: 'Look' })[o.kind];
export default function PostCard({ x, open }) {
  const p = usePostBeside(x); if (!p.now || !p.all) return <Loading />; const { now, all } = p; const gone = <T>That isn't here any more.</T>; const { id } = open; const q = { x, p, now, all };
  if (open.kind === 'cut') { const k = now.cuts.find((y) => y.id === id); return k ? <Cut key={id} {...q} k={k} /> : gone; } if (open.kind === 'lock') return <Lock key={id} {...q} id={id} />;
  if (open.kind === 'shot') { const k = now.shots.find((y) => y.id === id); return k ? <Shot key={id} {...q} k={k} /> : gone; } if (open.kind === 'title') { const k = P.titlesOf(now).find((y) => y.id === id); return k ? <Title key={id} {...q} k={k} /> : gone; }
  if (open.kind === 'job') { const k = [...P.jobsIn(now, 'sound'), ...P.jobsIn(now, 'color')].find((y) => y.id === id); return k ? <Job key={id} {...q} k={k} /> : gone; } if (open.kind === 'line') { const k = now.lines.find((y) => y.id === id); return k ? <Line key={id} {...q} k={k} /> : gone; }
  if (open.kind === 'song') { const k = P.songsOf(now, all).find((y) => y.id === id); return k ? <Song key={id} {...q} k={k} /> : gone; } const k = P.looksFor(now, all).find((y) => y.id === id); return k ? <Look key={id} {...q} k={k} /> : gone;
}
const H = ({ children }) => <T kind="h2" accessibilityRole="header">{children}</T>; const F0 = { marginTop: 0 };
const Off = ({ children, onPress }) => <Btn small quiet style={{ marginLeft: -12 }} onPress={onPress}>{children}</Btn>;
const drop = (x, p, list, id, say) => { p.act(P.dropIn(p.d.get().now, list, id), say); x.card.show(null); };
const typing = (p, list, id) => (more) => p.d.change((n) => P.setIn(n, list, id, more)); const step = (p, list, id) => (more, say) => p.act(P.setIn(p.d.get().now, list, id, more), say);
const sceneList = (all, none = 'No scene') => [['', none], ...(all.scenes ?? []).map((q) => [q.number, `${q.number}. ${q.heading}`])];
const Scene = ({ all, value, onChange }) => ((all.scenes ?? []).length ? <Pick label="Scene" value={value} options={sceneList(all)} onChange={onChange} style={F0} /> : <Field label="Scene" value={value} maxLength={20} onChangeText={onChange} style={F0} />);
/** Somebody to do it, from the people on the film or typed. */
const Who = ({ all, value, onChange, label = 'Who\'s doing it' }) => { const near = (all.crew ?? []).filter((n) => n !== value).slice(0, 8); return <View style={{ gap: 8 }}><Field label={label} value={value} maxLength={P.LIMITS.name} onChangeText={onChange} style={F0} />{!value && near.length > 0 && <Chips>{near.map((n) => <Chip key={n} onPress={() => onChange(n)}>{n}</Chip>)}</Chips>}</View>; };
const State = ({ value, onChange }) => <View style={{ gap: 6 }}><T kind="strong">Where it stands</T><Choice wrap label="Where it stands" options={P.SHOT} value={value} onChange={onChange} /></View>;

function Cut({ x, p, now, k }) {
  const type = typing(p, 'cuts', k.id); const act = step(p, 'cuts', k.id); const [long, setLong] = useState(P.clockOf(k.secs)); const url = linkOf(k.link); const cur = P.currentCut(now)?.id === k.id; const notes = P.notesOn(now, k.id); const name = P.cutName(now, k);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 3 }}><H>{name}</H>{cur ? <Tag tone="info">The current cut</Tag> : <T kind="small">An earlier cut</T>}</View>
      <Pick label="What kind" value={k.kind} options={P.KINDS} onChange={(kind) => act({ kind }, 'changing what kind of cut it is')} style={F0} /><Field label="Your own name for it" value={k.name} maxLength={P.LIMITS.name} placeholder={P.cutName(now, { ...k, name: '' })} onChangeText={(v) => type({ name: v })} style={F0} />
      <Field label="Link to watch it" value={k.link} maxLength={P.LIMITS.link} autoCapitalize="none" keyboardType="url" hint={k.link && !url ? 'That doesn\'t look like a link.' : 'Use a private or password link. Anyone with an open one can watch it.'} onChangeText={(link) => type({ link })} style={F0} />{url ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(url)}>Watch it</Btn> : null}
      <View style={{ flexDirection: 'row', gap: 12 }}><DayField label="Made" value={k.on} clearable onChange={(on) => act({ on }, 'changing the day')} style={{ marginTop: 0, flex: 1 }} /><Field label="How long" value={long} placeholder="12:40" maxLength={8} onChangeText={(v) => { setLong(v); const n = P.secsFrom(v); if (n !== null || !v) type({ secs: n }); }} style={{ marginTop: 0, flex: 1 }} /></View>
      <Field label="What changed" value={k.note} multiline maxLength={P.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} />
      {!cur && <Btn small onPress={() => p.act({ latest: k.id }, 'going back to an earlier cut')}>Make this the current cut</Btn>}
      {!cur && notes.length > 0 && <Fold title="Notes on it" lead={`${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`}>{notes.map((n) => <Note key={n.id} n={n} p={p} />)}</Fold>}
      <Off onPress={() => { p.act({ ...P.dropIn(now, 'cuts', k.id), notes: now.notes.filter((n) => n.cut !== k.id), latest: now.latest === k.id ? '' : now.latest }, `taking off ${name}`); x.card.show(null); }}>Take it off the list</Off>
    </View>
  );
}

function Lock({ p, now, all, id }) {
  const m = P.lockOf(now, id); const open = P.openBefore(now, all, id); const cut = P.currentCut(now); const [on, setOn] = useState(todayIs()); const pic = id === 'picture'; const old = m && cut && m.cut && m.cut !== cut.id;
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}><H>{pic ? 'Picture lock' : 'Final lock'}</H><T>{pic ? 'Every cut is where it stays. Effects, color and sound all build on it, so from here no shot moves.' : 'Picture, effects, color and sound are all done. What\'s locked now is the film you deliver.'}</T></View>
      {m ? <><View style={s.box}><T kind="strong" color={c.ok}>Locked {short(m.on)}</T>{m.cut ? <T kind="small">{P.cutName(now, now.cuts.find((q) => q.id === m.cut) ?? { kind: 'other', name: 'A cut that was taken off' })}{m.by ? `, by ${m.by}` : ''}</T> : null}</View>{old && <T color="#f2b66a">There's a newer cut since this was locked. Open the lock, then lock the new one.</T>}
        <Btn small onPress={() => p.act({ marks: now.marks.filter((q) => q.id !== id && (id !== 'picture' || q.id !== 'final')) }, `opening the ${pic ? 'picture' : 'final'} lock`)}>Open it again</Btn>{pic && P.lockOf(now, 'final') ? <T kind="small">This opens the final lock too.</T> : null}</>
        : <>{open.length > 0 && <View style={s.box}><T kind="strong">Still open</T>{open.map((t) => <T key={t}>{t}</T>)}<T kind="small">You can lock it anyway.</T></View>}<DayField label="Locked on" value={on} onChange={setOn} style={F0} /><Btn main onPress={() => p.act(P.setIn(now, 'marks', id, { on, cut: cut?.id ?? '' }), `locking the ${pic ? 'picture' : 'film'}`)}>{pic ? 'Lock the picture' : 'Lock the film'}</Btn></>}
      {pic && <T kind="small">This doesn't change when your actors get their copies. Those dates are in Cast & Crew.</T>}
    </View>
  );
}

function Shot({ x, p, all, k }) { const type = typing(p, 'shots', k.id); const act = step(p, 'shots', k.id); return <View style={{ gap: 16 }}><Field label="What it needs" value={k.what} maxLength={P.LIMITS.line} placeholder="Paint out the boom" onChangeText={(what) => type({ what })} style={F0} /><Scene all={all} value={k.scene} onChange={(scene) => act({ scene }, 'changing the scene')} /><State value={k.state} onChange={(state) => act({ state }, 'changing where a shot stands')} /><Who all={all} value={k.who} onChange={(who) => type({ who })} /><Field label="Note" value={k.note} multiline maxLength={P.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} /><Off onPress={() => drop(x, p, 'shots', k.id, 'taking off a shot')}>Take it off the list</Off></View>; }
function Title({ x, p, k }) {
  const type = typing(p, 'titles', k.id); const act = step(p, 'titles', k.id);
  return <View style={{ gap: 16 }}>{k.own ? <Field label="What it is" value={k.what} maxLength={P.LIMITS.name} onChangeText={(what) => type({ what })} style={F0} /> : <H>{k.name}</H>}{k.id === 'credits' && <View style={{ gap: 8 }}><T>Take the names and how each person wants to be credited from Cast & Crew. The indie film collective's logo goes here, at the end.</T>{x.has('cast') && <Btn small onPress={() => x.go('cast')}>Open Cast & Crew</Btn>}</View>}<Field label="The words" value={k.words} multiline maxLength={P.LIMITS.note} onChangeText={(words) => type({ words })} style={F0} hint={k.id === 'cards' ? 'One to a line, with the time each one shows.' : undefined} /><State value={k.state} onChange={(state) => act({ state }, 'changing where a title stands')} />{k.own && <Off onPress={() => drop(x, p, 'titles', k.id, 'taking off a title')}>Take it off the list</Off>}</View>;
}
function Job({ x, p, all, k }) { const type = typing(p, 'jobs', k.id); const act = step(p, 'jobs', k.id); return <View style={{ gap: 16 }}>{k.own ? <Field label="Job" value={k.name} maxLength={P.LIMITS.name} onChangeText={(name) => type({ name })} style={F0} /> : <View style={{ gap: 2 }}><H>{k.name}</H><T kind="small">{k.say}</T></View>}<State value={k.state} onChange={(state) => act({ state }, 'changing where a job stands')} /><Who all={all} value={k.who} onChange={(who) => type({ who })} /><Field label="Note" value={k.note} multiline maxLength={P.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} />{k.own && <Off onPress={() => drop(x, p, 'jobs', k.id, 'taking off a job')}>Take it off the list</Off>}</View>; }
function Line({ x, p, all, k }) {
  const type = typing(p, 'lines', k.id); const act = step(p, 'lines', k.id); const names = (all.scenes ?? []).find((q) => q.number === k.scene)?.characters ?? [];
  return <View style={{ gap: 16 }}><Field label="The line, word for word" value={k.words} multiline maxLength={500} onChangeText={(words) => type({ words })} style={F0} /><Scene all={all} value={k.scene} onChange={(scene) => act({ scene }, 'changing the scene')} /><View style={{ gap: 8 }}><Field label="Who says it" value={k.who} maxLength={P.LIMITS.name} onChangeText={(who) => type({ who })} style={F0} />{!k.who && names.length > 0 && <Chips>{names.map((n) => <Chip key={n} onPress={() => act({ who: n }, 'saying who says it')}>{n}</Chip>)}</Chips>}</View><Field label="Why it's needed" value={k.why} maxLength={P.LIMITS.line} placeholder="A plane goes over" onChangeText={(why) => type({ why })} style={F0} /><Check label="It's recorded" on={k.done} onChange={(done) => act({ done }, done ? 'finishing a line' : 'opening a line again')} /><Off onPress={() => drop(x, p, 'lines', k.id, 'taking off a line')}>Take it off the list</Off></View>;
}
function Song({ x, p, all, k }) {
  const type = typing(p, 'music', k.id); const act = step(p, 'music', k.id); const w = songWord(k);
  return <View style={{ gap: 16 }}><Field label="Title" value={k.title} maxLength={P.LIMITS.name} onChangeText={(title) => type({ title })} style={F0} /><Field label="Who made it" value={k.from} maxLength={P.LIMITS.name} placeholder="Your composer, or the band" onChangeText={(from) => type({ from })} style={F0} /><Scene all={all} value={k.scene} onChange={(scene) => act({ scene }, 'changing the scene')} />
    <View style={{ gap: 8 }}><View style={{ gap: 3 }}><T kind="strong">Rights</T><Tag tone={w[1]}>{w[0]}</Tag></View>{(all.songs ?? []).length > 0 && <Pick label="In Chain of Title" value={k.item?.id ?? ''} options={[['', 'Not there yet'], ...all.songs.map((q) => [q.id, [q.title, q.party].filter(Boolean).join(', ')])]} onChange={(cot) => act({ cot }, 'linking its rights')} style={F0} />}{!k.item && <Choice wrap label="Rights" options={P.RIGHTS} value={k.rights} onChange={(rights) => act({ rights }, 'changing its rights')} />}<T kind="small">A song has two: the writing and the recording. Get both on paper, for festivals and for online.</T>{x.has('cot') && <Btn small onPress={() => x.go('cot')}>Open Chain of Title</Btn>}</View>
    <Field label="Note" value={k.note} multiline maxLength={P.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} /><Off onPress={() => drop(x, p, 'music', k.id, 'taking off music')}>Take it off the list</Off></View>;
}

const KNOBS = [['contrast', 'Contrast', 0.05], ['color', 'Color', 0.05], ['warmth', 'Warmth', 0.1], ['lift', 'Faded blacks', 0.02]];
function Look({ x, p, now, all, k }) {
  const mine = waysFor(k); const [more, setMore] = useState(null); const [said, say] = useState(''); const a = useAction(); const at = k.pick; const film = all.film.title;
  const pick = (w) => p.act(P.setIn(p.d.get().now, 'looks', k.id, { way: w.id, name: w.name, amount: w.amount, look: w.look }), `picking a way for ${k.name || 'a look'}`); const turn = (key, by) => { const [lo, hi] = LEVELS[key]; const v = Math.min(hi, Math.max(lo, Math.round((at.look[key] + by) * 100) / 100)); p.act(P.setIn(p.d.get().now, 'looks', k.id, { way: 'own', name: at.way === 'own' ? at.name : 'Your own', look: cleanLook({ ...at.look, [key]: v }) }), 'changing a look'); };
  const ask = () => a.run(async () => { await p.d.save(); setMore((await post(`/api/projects/${x.project.id}/post/look`, { look: k.id })).ways); }); const one = (w) => { const on = at?.way === w.id && at.name === w.name; return <View key={w.id} style={[s.way, on && { borderColor: c.gold }]}><Swatches look={w.look} amount={w.amount} tall={26} /><View style={{ gap: 4, padding: 10 }}><T kind="strong">{w.name}</T><T kind="small">{w.say}</T><Btn small main={!at} disabled={on} accessibilityLabel={`Pick ${w.name}`} onPress={() => pick(w)}>{on ? 'Picked' : 'Pick this one'}</Btn></View></View>; };
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 4 }}><H>{k.name || 'A look without a name'}</H>{k.scenes.length > 0 && <T kind="small">{k.scenes.length === 1 ? 'Scene' : 'Scenes'} {k.scenes.join(', ')}</T>}{k.feel ? <T>{k.feel}</T> : null}{k.light ? <T kind="small">{k.light}</T> : null}</View>
      {at && <View style={{ gap: 12 }}><T kind="strong">{at.name}</T><Swatches look={at.look} amount={at.amount} /><T kind="small">Skin from deep to pale, sky, leaves, a street lamp, night, gray and a white wall. As shot on top, with the look below.</T>
        <Stepper label="How much of it" shown={`${Math.round(at.amount * 100)}%`} onStep={(by) => p.act(P.setIn(p.d.get().now, 'looks', k.id, { amount: Math.min(1, Math.max(0.1, Math.round((at.amount + by * 0.05) * 100) / 100)) }), 'changing how much of a look')} />
        <Fold title="Make it your own" lead="Contrast, color, warmth and faded blacks"><View style={{ gap: 10 }}>{KNOBS.map(([key, label, by]) => <Stepper key={key} label={label} shown={key === 'warmth' ? (at.look.warmth > 0 ? `${Math.round(at.look.warmth * 100)} warmer` : at.look.warmth < 0 ? `${Math.round(-at.look.warmth * 100)} cooler` : 'As shot') : key === 'lift' ? `${Math.round(at.look.lift * 100)}` : `${Math.round(at.look[key] * 100)}%`} onStep={(d) => turn(key, d * by)} />)}</View></Fold>
        <View style={s.line}><Btn main onPress={async () => { const [name, text] = lutOf(film, k, at); say(await saveFile(name, text, 'text/plain')); }}>Save the LUT</Btn><T kind="small" accessibilityLiveRegion="polite">{said}</T></View></View>}
      <View style={{ gap: 10 }}><T kind="strong">{at ? 'Other ways to take it' : 'Three ways to take it'}</T>{mine.map(one)}</View>
      {all.guide?.on && <View style={{ gap: 10 }}><T kind="strong">From the guide</T>{more ? more.map(one) : null}{all.guide.connected ? <Btn small disabled={a.busy} onPress={ask}>{a.busy ? 'Looking at your look' : more ? 'Ask for others' : 'Ask for suggestions'}</Btn> : <T kind="small">Add your own Claude, Gemini or OpenAI key on your dashboard, and the guide can suggest ways to take this look too.</T>}<ErrorNote error={a.error} /></View>}
      {at && <Off onPress={() => p.act(P.dropIn(now, 'looks', k.id), 'clearing a look')}>Clear what you picked</Off>}
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, box: { gap: 6, padding: 12, borderRadius: 6, backgroundColor: c.head }, way: { borderRadius: 6, borderWidth: 1, borderColor: c.line, overflow: 'hidden' } });
