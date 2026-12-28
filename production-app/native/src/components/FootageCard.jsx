// The panel beside the footage: a card with its copies, or a clip with its take, its people and whether it's in the first cut.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fullPath } from '../../../web/src/lib/davinci.js';
import * as F from '../../../web/src/lib/footage.js';
import { MARKS, nameOf } from '../../../web/src/lib/slate.js';
import { checkWord, copyWord, HOW, lengthWord, plural, sizeWord } from '../lib/footage';
import { useAction } from '../lib/hooks';
import { CAN_READ, lookAt, pickFiles } from '../lib/readClips';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { useFootageBeside } from './Footage';
import { Check, DayField, Pick } from './forms';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, ErrorNote, Fact, Field, Loading, T } from './ui';

export const footageTitle = (o) => ({ card: 'Card', clip: 'Clip' })[o.kind];
export default function FootageCard({ x, open }) {
  const p = useFootageBeside(x); if (!p.all) return <Loading />; if (open.kind === 'card') { const k = p.all.cards.find((q) => q.id === open.id && !q.gone); return k ? <Card key={k.id} x={x} p={p} k={k} /> : <T>That card isn't here any more.</T>; }
  const k = p.sheet.first.list.find((q) => q.id === open.id); return k ? <Clip key={k.id} x={x} p={p} k={k} /> : <T>That clip isn't here any more.</T>;
}
const H = ({ children }) => <T kind="h2" accessibilityRole="header">{children}</T>;

function Card({ x, p, k }) {
  const { d, all } = p; const clips = all.clips.filter((q) => q.card === k.id && !q.gone); const [name, setName] = useState(''); const [going, setGoing] = useState(null); const [sure, setSure] = useState(false); const a = useAction(); const set = (more, say) => d.card(k.id, more, say); const drive = (id, more, say) => { const now = d.get().all.cards.find((q) => q.id === k.id); set({ drives: now.drives.map((q) => (q.id === id ? { ...q, ...more } : q)) }, say); }; const st = F.copiesOf(k);
  const add = () => { set({ drives: [...k.drives, { id: F.newId('drive-'), name: name.trim(), away: false, at: new Date().toISOString(), check: null }] }, 'adding a copy'); setName(''); };
  const check = (q) => a.run(async () => { const files = await pickFiles(); if (!files.length) return; setGoing({ id: q.id, n: 0, of: files.length }); const r = F.compareCopy(clips, await lookAt(files, (n) => setGoing({ id: q.id, n, of: files.length }))); setGoing(null); drive(q.id, { check: { at: new Date().toISOString(), same: r.same, missing: r.missing.length, wrong: r.wrong.length } }, `checking ${q.name || 'a copy'}`); });
  const again = () => { const mine = clips; const found = F.matchCard(k, mine, all.takes ?? []); d.act({ clips: found.filter((q, i) => q.takeId !== mine[i].takeId) }, 'matching this card again'); };
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 12 }}><Field label="Card" value={k.name} maxLength={40} onChangeText={(v) => set({ name: v || ' ' })} style={{ marginTop: 0 }} /><Pick label="What it's from" value={k.cam} options={F.CAMS} onChange={(cam) => set({ cam }, 'changing what a card is from')} style={{ marginTop: 0 }} /><DayField label="Shot on" value={k.on} onChange={(on) => set({ on }, 'changing the day')} style={{ marginTop: 0 }} /><T kind="small">{plural(clips.length, 'clip')}, {sizeWord(clips.reduce((n, q) => n + q.bytes, 0))}</T></View>
      <View style={{ gap: 10 }}><View style={{ gap: 3 }}><H>Copies</H><Tag tone={copyWord(k)[1]}>{copyWord(k)[0]}</Tag></View>
        <T kind="small">{st.safe ? (st.away ? 'You can use this card again.' : 'You can use this card again. Keep one copy somewhere else, in case of a fire or a theft.') : 'Don\'t use this card again until two copies are checked.'}</T>
        {k.drives.map((q) => { const [w, tone] = checkWord(q); return (
          <View key={q.id} style={s.drive}><Field label="Which drive" value={q.name} maxLength={F.LIMITS.name} onChangeText={(v) => drive(q.id, { name: v })} style={{ marginTop: 0 }} /><Tag tone={tone}>{going?.id === q.id ? `Checking ${going.n} of ${going.of}` : w}</Tag>{q.check?.at ? <T kind="small">Checked {day(q.check.at.slice(0, 10))}</T> : null}
            <Check label="Kept somewhere else" on={q.away} onChange={(away) => drive(q.id, { away }, 'changing where a copy is')} /><View style={s.line}>{CAN_READ && <Btn small disabled={a.busy} onPress={() => check(q)}>{q.check ? 'Check it again' : 'Check it'}</Btn>}<Btn small quiet onPress={() => set({ drives: k.drives.filter((y) => y.id !== q.id) }, `taking off ${q.name || 'a copy'}`)}>Take it off</Btn></View></View>); })}
        <ErrorNote error={a.error} />{k.drives.length < F.LIMITS.drives && <View style={{ gap: 8 }}><Field label={k.drives.length ? 'Another copy' : 'Where the first copy is'} value={name} maxLength={F.LIMITS.name} placeholder="Blue drive" onChangeText={setName} onSubmitEditing={() => name.trim() && add()} style={{ marginTop: 0 }} /><Btn small disabled={!name.trim()} onPress={add}>Add it</Btn></View>}
        <T kind="small">Checking looks at each file's size, its start and its end. It takes a moment and catches a copy that stopped half way.</T></View>
      <View style={{ gap: 8 }}><H>For the edit</H><Field label="This card's folder on the computer you edit on" value={k.root} maxLength={F.LIMITS.root} autoCapitalize="none" autoCorrect={false} placeholder="/Volumes/Blue drive/A001" onChangeText={(root) => set({ root })} hint={k.root && !fullPath(k.root) ? 'That isn\'t a full path. It starts with / on a Mac, or a letter like D:\\ on Windows.' : 'On a Mac, right-click the folder, hold Option and pick Copy as Pathname. On Windows, right-click it and pick Copy as path.'} style={{ marginTop: 0 }} /></View>
      <Field label="Note" value={k.note} maxLength={F.LIMITS.note} multiline onChangeText={(note) => set({ note })} style={{ marginTop: 0 }} />
      <View style={{ gap: 6, alignItems: 'flex-start' }}>{(all.takes ?? []).length > 0 && <Btn small onPress={again}>Look for its takes again</Btn>}
        {sure ? <View style={s.drive}><T>Take {k.name} and its {plural(clips.length, 'clip')} off this list? The files on your drives aren't touched.</T><View style={s.line}><Btn small onPress={() => { d.act({ cards: [{ ...k, gone: true }] }, `taking off ${k.name}`); x.card.show(null); }}>Take it off</Btn><Btn small quiet onPress={() => setSure(false)}>Keep it</Btn></View></View> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setSure(true)}>Take this card off the list</Btn>}</View>
    </View>
  );
}

function Clip({ x, p, k }) {
  const { d, all } = p; const set = (more, say) => d.clip(k.id, more, say); const [who, setWho] = useState(''); const flat = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); const roll = (t) => (k.cardOf.cam === 'sound' ? t.sound : t.rolls?.[k.cardOf.cam]) ?? ''; const live = (all.takes ?? []).filter((t) => !t.gone); const near = [...live].sort((a, b) => (flat(roll(b)) === flat(k.cardOf.name)) - (flat(roll(a)) === flat(k.cardOf.name)) || (a.at < b.at ? -1 : 1));
  const why = p.sheet.first.out.find((q) => q.id === k.id)?.why ?? ''; const isIn = p.sheet.first.cut.some((q) => q.id === k.id); const scene = (all.scenes ?? []).find((q) => q.number === k.scene); const could = [...new Set([...k.who, ...(k.t?.who ?? []), ...(scene?.characters ?? [])])]; const flip = (n) => set({ who: k.who.includes(n) ? k.who.filter((q) => q !== n) : [...k.who, n] }, 'changing who\'s in it'); const list = p.sheet.first.list.filter((q) => q.scene === k.scene); const i = list.findIndex((q) => q.id === k.id);
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 3 }}><H>{k.name || k.file}</H>{k.name ? <T kind="small" selectable>{k.file}, on {k.cardOf.name}</T> : <T kind="small">On {k.cardOf.name}</T>}{k.mark ? <Tag tone={{ good: 'ok', no: 'bad' }[k.mark] ?? 'warn'}>{`${MARKS.find(([q]) => q === k.mark)?.[1] ?? ''} on set${k.takeNote ? `: ${k.takeNote}` : ''}`}</Tag> : null}</View>
      {k.takeId && !k.sure && <View style={s.ask}><T>The slate couldn't be read here, so this was matched by the time it was shot. Is it {k.slated}, take {k.take}?</T><Btn small main onPress={() => set({ sure: true }, 'saying a clip is right')}>Yes, that's it</Btn></View>}
      <View style={{ gap: 10 }}>{near.length > 0 && <Pick label="Which take is it?" value={k.takeId} options={[['', 'None of these'], ...near.map((t) => [t.id, `${nameOf(t)}, take ${t.take}${roll(t) ? `, ${roll(t)}` : ''}`])]} onChange={(takeId) => set({ takeId, how: 'hand', sure: true, scene: takeId ? '' : k.scene }, 'changing a clip\'s take')} style={{ marginTop: 0 }} />}
        {!k.takeId && (scene || !k.scene) && (all.scenes ?? []).length > 0 ? <Pick label="Which scene is it?" value={k.scene} options={[['', 'No scene'], ...all.scenes.map((q) => [q.number, `${q.number}. ${q.heading}`])]} onChange={(n) => set({ scene: n }, 'saying which scene it is')} style={{ marginTop: 0 }} /> : !k.takeId ? <Field label="Which scene is it?" value={k.scene} maxLength={16} onChangeText={(n) => set({ scene: n })} style={{ marginTop: 0 }} /> : null}{k.takeId && k.how && k.sure ? <T kind="small">{HOW[k.how]}.</T> : null}</View>
      <View style={{ gap: 8 }}><T kind="strong">Who's in it</T>{could.length > 0 && <Chips>{could.map((n) => <Chip key={n} on={k.who.includes(n)} onPress={() => flip(n)}>{n}</Chip>)}</Chips>}<Field label="Someone else" value={who} maxLength={F.LIMITS.name} onChangeText={setWho} onSubmitEditing={() => { if (who.trim()) { set({ who: [...k.who, who.trim()] }, 'adding someone to a clip'); setWho(''); } }} style={{ marginTop: 0 }} />{who.trim() ? <Btn small onPress={() => { set({ who: [...k.who, who.trim()] }, 'adding someone to a clip'); setWho(''); }}>Add them</Btn> : null}<T kind="small">Each actor's scenes for their reel are found by this.</T></View>
      <Field label="Where it was shot" value={all.clips.find((q) => q.id === k.id)?.place ?? ''} placeholder={k.place} maxLength={160} onChangeText={(place) => set({ place })} style={{ marginTop: 0 }} />
      {k.kind === 'video' && <View style={{ gap: 8 }}><T kind="strong">In the first cut</T><Choice wrap label="In the first cut" value={k.use} options={[['', 'If it\'s solid'], ['in', 'Yes'], ['out', 'No']]} onChange={(use) => set({ use }, 'changing the first cut')} /><T kind="small">{isIn ? 'It\'s in.' : !k.scene ? 'It needs a scene before it can go in.' : k.use === 'out' ? 'You left it out.' : `It's out. ${why}.`}</T></View>}
      <Field label="Note for the editor" value={k.note} maxLength={F.LIMITS.note} multiline onChangeText={(note) => set({ note })} style={{ marginTop: 0 }} />
      <View><Fact k="Length" v={k.secs > 0 ? lengthWord(k.secs) : ''} /><Fact k="Frame rate" v={k.fps ? `${F.rateWord(k.fps)} a second` : ''} /><Fact k="Picture" v={k.w ? `${k.w} x ${k.h}` : ''} /><Fact k="Sound" v={k.audio > 0 ? `${plural(k.audio, 'channel')}${k.hz ? `, ${k.hz / 1000} kHz` : ''}` : k.audio === 0 ? 'None on this file' : ''} /><Fact k="Shot" v={k.madeAt ? new Date(k.madeAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''} /><Fact k="Size" v={sizeWord(k.bytes)} /></View>
      {list.length > 1 && <View style={s.line}><Btn small disabled={i <= 0} onPress={() => x.card.show({ kind: 'clip', id: list[i - 1].id })}>Clip before</Btn><Btn small disabled={i >= list.length - 1} onPress={() => x.card.show({ kind: 'clip', id: list[i + 1].id })}>Next clip</Btn></View>}
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, drive: { gap: 8, padding: 12, borderRadius: 6, backgroundColor: c.head }, ask: { gap: 10, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.gold, backgroundColor: c.goldWash } });
