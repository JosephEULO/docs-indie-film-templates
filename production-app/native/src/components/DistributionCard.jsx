// The panel beside distribution: picking the places, one place, one thing on the checklist, the camera settings, the cue sheet, the AI
// list, the dialogue list, an offer, or insurance.
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as D from '../../../web/src/lib/distribution.js';
import { PREVIEW } from '../lib/api';
import { many } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { readCaptions } from '../lib/distribution';
import { useAction } from '../lib/hooks';
import { fileName } from '../lib/marketing';
import { cash } from '../lib/money';
import { saveFile } from '../lib/saveFile';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Fold, Tag } from './CastParts';
import { Blocks, foundNow, leftWords, useDealsBeside, useSheetBeside } from './Distribution';
import { Money } from './Festivals';
import { Check, DayField, Pick } from './forms';
import { Icon } from './icons';
import { copyText } from './Listings';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const distributionTitle = (o) => ({ places: 'Where it\'s headed', place: 'What it needs', item: 'On the checklist', settings: 'Camera and sound', cues: 'Music cue sheet', cue: 'One piece of music', ai: 'Made with AI', made: 'Made with AI', lines: 'Dialogue list', offer: 'Offer', insurance: 'Insurance' })[o.kind];
const PANELS = { places: Places, place: Place, item: Item, settings: Settings, cues: Cues, cue: Cue, ai: Ai, made: Made, lines: Lines, offer: Offer, insurance: Insurance };
export default function DistributionCard({ x, open }) { return x.isProducer ? <WithDeals x={x} open={open} /> : <Card x={x} open={open} deals={null} />; }
function WithDeals({ x, open }) { const deals = useDealsBeside(x); return deals.now ? <Card x={x} open={open} deals={deals} /> : <Loading />; }
function Card({ x, open, deals }) { const p = useSheetBeside(x); if (!p.now || !p.all) return <Loading />; const Panel = PANELS[open.kind]; return Panel ? <Panel key={open.id} x={x} p={p} deals={deals} now={p.now} found={foundNow(p, deals)} id={open.id} title={p.all.film.title} /> : null; }

const F0 = { marginTop: 0 }; const URL = { autoCapitalize: 'none', autoCorrect: false, inputMode: 'url' }; const AMBER = '#f2b66a';
const H = ({ children, say }) => <View style={{ gap: 3 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small">{say}</T> : null}</View>;
const Go = ({ to, children }) => (to ? <Btn small accessibilityRole="link" style={{ alignSelf: 'flex-start' }} onPress={() => Linking.openURL(to)}>{children}</Btn> : null);
const Off = ({ onPress, children = 'Take it off the list' }) => <Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={onPress}>{children}</Btn>;
const Back = ({ x, to, children }) => <Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={() => x.card.show(to)}>{children}</Btn>;
const itemNow = (id, now, found) => { const own = now.ticks.find((t) => t.id === id && !D.ITEMS.some((i) => i.id === id)); const it = own ? { id, stage: own.stage, name: own.name, say: '' } : D.ITEMS.find((i) => i.id === id); return it && D.itemOf(it, now, found); };
/** A file to hand over. The preview can't save files, so it says so. */
function Save({ name, make, children, main }) { const [word, say] = useState(''); const a = useAction(); return <View style={s.line}><Btn small main={main} disabled={a.busy} onPress={() => (PREVIEW ? say('In the real app, this saves a file you can open in Excel or Sheets.') : a.run(async () => say(await saveFile(name, make()))))}>{children}</Btn>{word ? <T kind="small" accessibilityLiveRegion="polite">{word}</T> : null}<ErrorNote error={a.error} /></View>; }
/** A time or a length somebody types, like 4:09. What isn't one stays in the box and isn't saved. */
function Clock({ label, secs, onChange, placeholder, style }) { const [typed, set] = useState(null); const bad = typed !== null && typed.trim() !== '' && D.secsFrom(typed) === null; return <Field label={label} value={typed ?? D.clockOf(secs)} placeholder={placeholder} maxLength={8} hint={bad ? 'Like 4:09, or 1:02:15.' : undefined} onChangeText={(t) => { set(t); const n = D.secsFrom(t); if (n !== null || !t.trim()) onChange(n); }} onBlur={() => { if (!bad) set(null); }} style={[F0, style]} />; }
const NumberBox = ({ label, value, max, onChange, hint, style }) => <Field label={label} value={value ? String(value) : ''} inputMode="numeric" maxLength={3} hint={hint} onChangeText={(t) => onChange(Math.min(max, Number(t.replace(/\D/g, '')) || 0))} style={[F0, style]} />;

function Places({ x, p, now }) {
  const groups = [...new Set(D.PLACES.map((q) => q.group))];
  return (
    <View style={{ gap: 18 }}><H say="Pick any you're hoping for. Each one puts its files on the checklist.">Where it&apos;s headed</H>
      {groups.map((g) => <View key={g} style={{ gap: 2 }}><T kind="strong" color={c.muted}>{g}</T>{D.PLACES.filter((q) => q.group === g).map((q) => <View key={q.id}><Check label={q.name} on={now.places.includes(q.id)} onChange={() => p.act(D.flipPlace(p.d.get().now, q.id), 'changing where it\'s headed')} />{!q.self && <T kind="small" style={{ marginLeft: 32, marginTop: -6, marginBottom: 4 }}>Goes in through a company between you</T>}</View>)}</View>)}
      <Btn main style={{ alignSelf: 'flex-start' }} onPress={() => x.card.show(null)}>Done</Btn>
    </View>
  );
}
function Place({ x, p, now, found, id }) {
  if (!now.places.includes(id)) return <T>That place isn&apos;t on your list any more.</T>; const o = D.placeNow(id, now, found);
  return (
    <View style={{ gap: 16 }}>
      <H say={o.say}>{o.name}</H>
      <View style={{ gap: 6 }}><Blocks items={o.items} /><T kind="small" color={o.ready ? c.ok : undefined}>{o.ready ? 'Everything it asks for is ready' : leftWords(o)}</T></View>
      <View style={{ gap: 10 }}><Spec k="Who sends it" v={o.self ? 'You can' : 'A company it already works with'} /><Spec k="The film" v={o.file} /><Spec k="Sound" v={o.sound} /><Spec k="Captions" v={o.caps} /></View>
      <View><T kind="strong">Files and papers</T>{o.items.map((i) => <Need key={i.id} x={x} i={i} />)}</View>
      <View style={s.line}>{o.link && <Go to={o.link}>Open its own page</Go>}{o.room && x.has(o.room) && <Btn small onPress={() => x.go(o.room)}>Open Festivals</Btn>}</View>
      <T kind="small">Read on {day(D.READ_ON)}. Places change what they ask for, so check their own page before you send anything.</T>
      <Off onPress={() => { p.act(D.flipPlace(now, id), 'taking off a place'); x.card.show(null); }}>Not headed there any more</Off>
    </View>
  );
}
const Spec = ({ k, v }) => <View><T kind="small">{k}</T><T>{v}</T></View>;
const Need = ({ x, i }) => <Pressable accessibilityRole="button" accessibilityLabel={`${i.name}. ${i.state === 'done' ? 'Done' : 'Not yet'}`} onPress={() => x.card.show({ kind: 'item', id: i.id })} style={({ hovered }) => [s.need, hovered && { backgroundColor: c.raised }]}><View style={[s.dot, i.state === 'done' && { backgroundColor: c.gold, borderColor: c.gold }]}>{i.state === 'done' && <Icon name="done" size={11} color={c.goldInk} />}</View><T style={{ flex: 1 }} color={i.state === 'done' ? c.muted : undefined}>{i.name}</T></Pressable>;

const OPEN = { festivals: 'Open Festivals', cot: 'Open Chain of Title', budgets: 'Open the budgets', marketing: 'Open the marketing kit' }; const PANEL = { places: 'Pick the places', settings: 'Open the settings', ai: 'Open the AI list', cues: 'Open the cue sheet', lines: 'Read your captions file', offers: null, insurance: 'Open insurance' };
function Item({ x, p, deals, now, found, id }) {
  const i = itemNow(id, now, found); if (!i) return <T>That isn&apos;t on the checklist any more.</T>; const type = (more) => p.d.change((n) => D.setTick(n, id, more)); const act = (more, say) => p.act(D.setTick(p.d.get().now, id, more), say); const to = PANEL[i.panel] && (i.panel !== 'insurance' || deals) ? i.panel : null; const link = D.linkOf(i.link); const by = now.places.filter((q) => D.placeBy(q).needs.includes(id)).map((q) => D.placeBy(q).name);
  return (
    <View style={{ gap: 16 }}>
      {i.own ? <Field label="What" value={i.name} maxLength={D.LIMITS.name} autoFocus={Platform.OS === 'web' && !i.name} onChangeText={(name) => type({ name })} style={F0} /> : <H say={i.say}>{i.name}</H>}
      {i.seen && <View style={s.box}><Tag tone={i.seen.done ? 'ok' : 'warn'}>{i.seen.done ? 'The app can see this one' : 'Partly there'}</Tag><T>{i.seen.say}</T></View>}
      {(to || (i.room && x.has(i.room))) && <View style={s.line}>{i.room && x.has(i.room) && <Btn small onPress={() => x.go(i.room)}>{OPEN[i.room]}</Btn>}{to && <Btn small onPress={() => x.card.show({ kind: to, id: to })}>{PANEL[to]}</Btn>}</View>}
      <View style={{ gap: 6 }}><T kind="strong">Where it stands</T><Choice wrap label="Where it stands" options={D.STATES} value={i.state} onChange={(state) => act({ state }, 'saying where it stands')} /></View>
      {i.own && <Pick label="When" value={i.stage} options={D.STAGES} onChange={(stage) => act({ stage }, 'moving it')} style={F0} />}
      <View style={s.two}><Field label="Who's doing it" value={i.who} maxLength={D.LIMITS.name} onChangeText={(who) => type({ who })} style={[F0, s.half]} /><DayField label="By" value={i.by} clearable onChange={(v) => act({ by: v }, 'changing the day')} style={[F0, s.half]} /></View>
      {(i.file || i.own || i.where || i.link) && <><Field label="Where it's kept" value={i.where} maxLength={D.LIMITS.line} placeholder="Blue drive, Masters folder" onChangeText={(where) => type({ where })} style={F0} /><Field label="Link" value={i.link} maxLength={D.LIMITS.link} {...URL} onChangeText={(v) => type({ link: v })} style={F0} />{link ? <Go to={link}>Open it</Go> : null}</>}
      <Field label="Notes" value={i.note} multiline maxLength={D.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} />
      {by.length > 0 && <T kind="small">Asked for by {by.length > 1 ? `${by.slice(0, -1).join(', ')} and ${by.at(-1)}` : by[0]}.</T>}
      {i.own && <Off onPress={() => { p.act(D.dropIn(now, 'ticks', id), 'taking something off'); x.card.show(null); }} />}
    </View>
  );
}
function Settings({ p, now, found }) {
  const t = D.settingsOf(now, found); const pick = (k, v, say) => p.act({ [k]: now[k] === v ? '' : v }, say); const row = (name, k, options, tip) => <View style={{ gap: 7 }}><T kind="strong">{name}</T><Chips>{options.map(([v, l]) => <Chip key={v} on={t[k].value === v} onPress={() => pick(k, v, `picking ${D.NAMES[k]}`)}>{l}</Chip>)}</Chips>{t[k].from ? <T kind="small">{k === 'shape' ? 'From Festivals.' : 'From Footage.'} Pick one here if that&apos;s not right.</T> : null}<T kind="small">{tip}</T></View>;
  return (
    <View style={{ gap: 20 }}><H say="Pick once, then put the same on every camera, phones and drones too.">Camera and sound</H>
      {row('Frames a second', 'fps', D.FPS.map((v) => [v, v]), '24 works everywhere, and cinemas run at it. Set phones to a steady 24, because many of them drift.')}
      {row('Picture size', 'size', D.SIZES, 'Shoot 4K if your drives can hold it, and finish in HD or bigger. Never stretch HD up to 4K, because stores turn it down.')}
      {row('Shape', 'shape', D.SHAPES.map((v) => [v, v]), 'Frame for it on the day. 1.85 and 2.39 are the two cinema shapes. Leave black bars off your files.')}
      {row('Sound', 'audio', D.AUDIO, '48 kHz and 24-bit is what everyone asks for.')}
    </View>
  );
}

function Cues({ x, p, now, found, title }) {
  const rows = D.cueRows(now, found); const add = () => { const one = D.blankCue(); p.act({ cues: [...now.cues, one] }, 'adding a piece of music'); x.card.show({ kind: 'cue', id: one.id }); };
  return (
    <View style={{ gap: 14 }}><H say="Television and stores pay songwriters from this list, so they ask for every piece, even a radio in the next room.">Music cue sheet</H>
      {rows.length > 0 ? <View>{rows.map((q) => { const gaps = D.cueGaps(q); return <Pressable key={q.id} accessibilityRole="button" onPress={() => x.card.show({ kind: 'cue', id: q.id })} style={({ hovered }) => [s.cue, hovered && { backgroundColor: c.raised }]}><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{q.title || 'No title yet'}</T><T kind="small">{[q.writer, q.at !== null && `at ${D.clockOf(q.at)}`, q.secs && `plays ${D.clockOf(q.secs)}`].filter(Boolean).join(', ') || 'Nothing filled in yet'}</T>{q.clear === false ? <Tag tone="bad">No permission yet</Tag> : gaps.length ? <Tag tone="warn">Missing {gaps.length > 2 ? `${gaps.length} things` : gaps.join(' and ')}</Tag> : null}</View></Pressable>; })}</View> : <T>{found.songs ? 'Songs you put in Sound show up here. You can also add them here.' : 'Add each piece of music as it goes into the edit.'}</T>}
      <Btn small style={{ alignSelf: 'flex-start' }} disabled={now.cues.length >= D.LIMITS.cues} onPress={add}>Add a piece of music</Btn>
      {rows.length > 0 && <Save name={`${fileName(title, 'cue sheet')}.csv`} make={() => D.cueSheet(rows)}>Save the cue sheet</Save>}
    </View>
  );
}
function Cue({ x, p, now, found, id }) {
  const q = D.cueRows(now, found).find((k) => k.id === id); if (!q) return <T>That piece isn&apos;t on the sheet any more.</T>; const type = (more) => p.d.change((n) => D.setCue(n, q, more)); const act = (more, say) => p.act(D.setCue(p.d.get().now, q, more), say);
  return (
    <View style={{ gap: 14 }}><Back x={x} to={{ kind: 'cues', id: 'cues' }}>Back to the cue sheet</Back>
      {q.clear === false && <T color={c.bad}>There&apos;s no permission for this one yet. Sound says where it stands.</T>}
      <Field label="Title" value={q.title} maxLength={D.LIMITS.name} onChangeText={(v) => type({ title: v })} style={F0} /><Field label="Who wrote it" value={q.writer} maxLength={D.LIMITS.line} onChangeText={(writer) => type({ writer })} style={F0} hint="Every writer, with their society if they have one." /><Field label="Publisher" value={q.publisher} maxLength={D.LIMITS.line} onChangeText={(publisher) => type({ publisher })} style={F0} />
      <View style={s.two}><Clock label="Starts at" secs={q.at} placeholder="4:09" onChange={(at) => type({ at })} style={s.half} /><Clock label="Plays for" secs={q.secs} placeholder="0:45" onChange={(secs) => type({ secs })} style={s.half} /></View>
      <Pick label="How it's used" value={q.use} options={D.USES} onChange={(use) => act({ use }, 'saying how it\'s used')} style={F0} />
      {q.kept && !q.song && <Off onPress={() => { p.act(D.dropIn(now, 'cues', id), 'taking off a piece of music'); x.card.show({ kind: 'cues', id: 'cues' }); }} />}
      {q.song ? <T kind="small">It&apos;s here because it&apos;s on your music list in Sound.</T> : null}
    </View>
  );
}
function Ai({ x, p, now, title }) {
  const add = () => { const one = D.blankAi(); p.act({ ai: [...now.ai, one], no_ai: '' }, 'adding something made with AI'); x.card.show({ kind: 'made', id: one.id }); };
  return (
    <View style={{ gap: 14 }}><H say="Keep it from the first test. Festivals ask, YouTube labels some of it, and public television wants to say yes first.">Made with AI</H>
      {now.ai.map((a) => <Pressable key={a.id} accessibilityRole="button" onPress={() => x.card.show({ kind: 'made', id: a.id })} style={({ hovered }) => [s.cue, hovered && { backgroundColor: c.raised }]}><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{a.what || 'No shot or scene yet'}</T><T kind="small">{[a.made, a.tool].filter(Boolean).join('. ') || 'Nothing filled in yet'}</T>{a.consent === 'ask' ? <Tag tone="bad">Somebody still has to say yes</Tag> : null}</View></Pressable>)}
      <Btn small style={{ alignSelf: 'flex-start' }} disabled={now.ai.length >= D.LIMITS.ai} onPress={add}>Add something</Btn>
      {!now.ai.length && <Check label="Nothing in this film was made with AI" on={Boolean(now.no_ai)} onChange={(on) => p.act({ no_ai: on ? todayIs() : '' }, 'saying whether there\'s any AI')} />}
      {now.ai.length > 0 && <Save name={`${fileName(title, 'AI list')}.csv`} make={() => D.aiSheet(now.ai)}>Save the list</Save>}
      <T kind="small">A copy of somebody&apos;s face or voice needs their yes in writing, even if they&apos;re in the film.</T>
    </View>
  );
}
function Made({ x, p, now, id }) {
  const a = now.ai.find((k) => k.id === id); if (!a) return <T>That isn&apos;t on the list any more.</T>; const type = (more) => p.d.change((n) => D.setIn(n, 'ai', id, more)); const box = (k, label, placeholder) => <Field label={label} value={a[k]} maxLength={D.LIMITS.name} placeholder={placeholder} onChangeText={(v) => type({ [k]: v })} style={F0} />;
  return (
    <View style={{ gap: 14 }}><Back x={x} to={{ kind: 'ai', id: 'ai' }}>Back to the list</Back>
      {box('what', 'Shot or scene', 'Scene 12, the skyline')}{box('made', 'What it made', 'A wide shot of the city at night')}{box('tool', 'With which tool')}{box('by', 'Who said yes to using it')}
      <Pick label="Is a real person copied in it?" value={a.consent} options={D.CONSENT} onChange={(consent) => p.act(D.setIn(p.d.get().now, 'ai', id, { consent }), 'saying who\'s in it')} style={F0} />
      <Off onPress={() => { p.act(D.dropIn(now, 'ai', id), 'taking something off'); x.card.show({ kind: 'ai', id: 'ai' }); }} />
    </View>
  );
}
/** A captions file read here on the device, checked for what a viewer trips over, and turned into the dialogue list. Nothing of it is kept. */
function Lines({ now, found, title }) {
  const [got, set] = useState(null); const a = useAction(); const fps = D.settingsOf(now, found).fps.value || '24'; const names = got ? [...new Set(got.lines.map((l) => l.who).filter(Boolean))] : [];
  return (
    <View style={{ gap: 14 }}><H say="Every line in the film with the time it's said, for whoever makes the subtitles in another language. It comes from the .srt file DaVinci saves with your captions.">Dialogue list</H>
      <Btn main={!got} style={{ alignSelf: 'flex-start' }} disabled={a.busy} onPress={() => a.run(async () => { const r = await readCaptions(); if (r) set(r); })}>{got ? 'Pick another file' : 'Pick your captions file'}</Btn><ErrorNote error={a.error} />
      {got && <><View style={s.box}><T kind="strong">{many(got.lines.length, 'line')} in {got.name}</T><T kind="small">{names.length ? `Said by ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` and ${names.length - 6} more` : ''}` : 'It doesn\'t say who\'s talking. Write names as RHEA: in your captions and they come across.'}</T></View>
        {got.notes.length ? <View style={{ gap: 4 }}><T kind="strong">Fix these in DaVinci first</T>{got.notes.map((n) => <T key={n} color={AMBER}>{n}</T>)}</View> : <Tag tone="ok">The captions read well</Tag>}
        <View>{got.lines.slice(0, 8).map((l, k) => <View key={k} style={s.said}><T kind="small" style={{ width: 88 }}>{D.codeOf(l.from, fps)}</T><T style={{ flex: 1 }}>{l.who ? `${l.who}: ` : ''}{l.text}</T></View>)}{got.lines.length > 8 && <T kind="small" style={{ paddingTop: 8 }}>And {got.lines.length - 8} more.</T>}</View>
        <Save main name={`${fileName(title, 'dialogue list')}.csv`} make={() => D.dialogueSheet(got.lines, fps)}>Save the dialogue list</Save></>}
      <T kind="small">The file is read here and isn&apos;t kept. Times are counted at {fps} frames a second.</T>
    </View>
  );
}

function Offer({ x, p, deals, now, found, id }) {
  const o = deals?.now.offers.find((k) => k.id === id); const [gross, setGross] = useState(1000000); if (!o) return <T>That offer isn&apos;t here any more.</T>; const type = (more) => deals.d.change((n) => D.setIn(n, 'offers', id, more)); const act = (more, say) => deals.act(D.setIn(deals.d.get().now, 'offers', id, more), say); const link = D.linkOf(o.link); const asks = D.askThem(o); const real = o.state === 'offer' || o.state === 'signed';
  return (
    <View style={{ gap: 18 }}>
      <Field label="Who" value={o.who} maxLength={D.LIMITS.name} autoFocus={Platform.OS === 'web' && !o.who} onChangeText={(who) => type({ who })} style={F0} />
      <View style={{ gap: 6 }}><T kind="strong">Where it stands</T><Choice wrap label="Where it stands" options={D.OFFER} value={o.state} onChange={(state) => act({ state }, 'saying where an offer stands')} /></View>
      {o.state === 'offer' && <Before x={x} now={now} found={found} />}
      <View style={s.two}><Pick label="They are" value={o.kind} options={D.KINDS} onChange={(kind) => act({ kind }, 'changing who they are')} style={[F0, s.half]} /><DayField label="Answer them by" value={o.answer} clearable onChange={(answer) => act({ answer }, 'changing the day')} style={[F0, s.half]} /></View>
      <View style={{ gap: 8 }}><T kind="strong">What they want</T><Chips>{D.RIGHTS.map(([k, l]) => <Chip key={k} on={o.rights.includes(k)} onPress={() => act({ rights: o.rights.includes(k) ? o.rights.filter((r) => r !== k) : [...o.rights, k] }, 'changing what they want')}>{l}</Chip>)}</Chips></View>
      <View style={s.two}><Field label="Which countries" value={o.where} maxLength={D.LIMITS.line} placeholder="United States and Canada" onChangeText={(where) => type({ where })} style={[F0, { flexBasis: '100%' }]} /><NumberBox label="Years" value={o.years} max={99} onChange={(years) => type({ years })} style={s.half} /><Pick label="Only them?" value={o.only} options={[['', 'Not said'], ['yes', 'Yes'], ['no', 'No, others can too']]} onChange={(only) => act({ only }, 'saying if it\'s only them')} style={[F0, s.half]} /></View>
      <View style={{ gap: 10 }}><T kind="strong">The money</T><View style={s.two}><Money label="They pay up front" cents={o.advance} max={D.LIMITS.money} onChange={(advance) => type({ advance })} style={s.half} /><NumberBox label="Their share, %" value={o.fee} max={100} onChange={(fee) => type({ fee })} style={s.half} /><Money label="Costs they take out" cents={o.costs} max={D.LIMITS.money} onChange={(costs) => type({ costs })} style={s.half} /><Pick label="Is there a limit on costs?" value={o.capped} options={[['', 'Not said'], ['yes', 'Yes'], ['no', 'No']]} onChange={(capped) => act({ capped }, 'saying if costs have a limit')} style={[F0, s.half]} /></View>
        {(o.fee > 0 || o.costs > 0) && <View style={s.box}><View style={s.line}><T>If the film brings in</T>{[250000, 1000000, 5000000].map((n) => <Chip key={n} on={gross === n} onPress={() => setGross(n)}>{cash(n)}</Chip>)}</View><T kind="h2">You&apos;d get {cash(D.yours(o, gross))}</T><T kind="small">Their share comes off first, then their costs{o.capped === 'yes' ? '' : ', and without a limit those can grow'}.{o.advance ? ' What they paid up front counts toward it.' : ''} Contracts differ, so treat it as a guide.</T></View>}</View>
      <Wants o={o} type={type} act={act} now={now} found={found} x={x} />
      {o.state !== 'no' && <Fold title="Questions to send back" lead={`${many(asks.length, 'thing')} the offer doesn't say yet`} start={real && o.state !== 'signed'}><View style={{ gap: 10 }}>{asks.map((q) => <T key={q}>{q}</T>)}<CopyBtn text={asks.join('\n')} /></View></Fold>}
      <Field label="Contact" value={o.person} maxLength={D.LIMITS.name} onChangeText={(person) => type({ person })} style={F0} /><Field label="Link to the contract" value={o.link} maxLength={D.LIMITS.link} {...URL} onChangeText={(v) => type({ link: v })} style={F0} hint="Keep the contract in your own drive and paste its link." />{link ? <Go to={link}>Open it</Go> : null}
      <Field label="Notes" value={o.note} multiline maxLength={D.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} />
      <Off onPress={() => { deals.act(D.dropIn(deals.now, 'offers', id), 'taking off an offer'); x.card.show(null); }} />
    </View>
  );
}
/** What has to be true before anyone signs, with where each one stands. */
function Before({ x, now, found }) {
  return <View style={[s.box, { borderColor: c.gold }]}><T kind="strong">Before you sign</T><View>{['asklist', 'title', 'insurance', 'lawyer'].map((id) => <Need key={id} x={x} i={itemNow(id, now, found)} />)}</View><T kind="small">Take your time. A good distributor won&apos;t mind a week for a lawyer to read it.</T></View>;
}
function Wants({ o, type, act, now, found, x }) {
  const [paste, setPaste] = useState(null); const have = (a) => a.done || Boolean(a.item && itemNow(a.item, now, found).state === 'done'); const left = o.asks.filter((a) => !have(a)).length; const read = () => { const l = D.readList(paste); if (l.length) act({ asks: [...o.asks, ...l].slice(0, D.LIMITS.asks) }, 'adding their list'); setPaste(null); };
  return (
    <Fold title="Their delivery list" lead={o.asks.length ? (left ? `${left} of ${o.asks.length} still to make` : 'You have all of it') : 'Paste it, and see what you already have'} start={o.asks.length > 0}>
      <View style={{ gap: 2 }}>{o.asks.map((a) => { const it = a.item && itemNow(a.item, now, found); const auto = it?.state === 'done' && !a.done; return <View key={a.id} style={s.ask}><View style={{ flex: 1 }}><Check label={a.name} on={have(a)} disabled={auto} onChange={(done) => act({ asks: o.asks.map((k) => (k.id === a.id ? { ...k, done } : k)) }, done ? 'ticking something off' : 'taking back a tick')} />{it ? <Pressable accessibilityRole="button" onPress={() => x.card.show({ kind: 'item', id: it.id })} style={{ marginLeft: 32, marginTop: -4, paddingBottom: 6 }}><T kind="small" color={auto ? c.ok : c.muted}>{auto ? 'Done on your checklist' : 'On your checklist'}</T></Pressable> : null}</View><Pressable accessibilityRole="button" accessibilityLabel={`Take off ${a.name}`} hitSlop={6} onPress={() => act({ asks: o.asks.filter((k) => k.id !== a.id) }, 'taking something off')} style={s.x}><Icon name="close" size={14} color={c.muted} /></Pressable></View>; })}
        {paste === null ? <Btn small style={{ alignSelf: 'flex-start', marginTop: 8 }} disabled={o.asks.length >= D.LIMITS.asks} onPress={() => setPaste('')}>{o.asks.length ? 'Add more' : 'Paste their list'}</Btn> : <><Field label="Their list, one thing on each line" multiline tall={150} autoFocus={Platform.OS === 'web'} value={paste} maxLength={12000} onChangeText={setPaste} style={F0} /><View style={s.line}><Btn small main disabled={!paste.trim()} onPress={read}>Check it against ours</Btn><Btn small quiet onPress={() => setPaste(null)}>Not now</Btn></View></>}</View>
    </Fold>
  );
}
function CopyBtn({ text }) { const [word, say] = useState(''); return <View style={s.line}><Btn small onPress={async () => say(await copyText(text))}>{Platform.OS === 'web' ? 'Copy' : 'Share'}</Btn>{word ? <T kind="small" accessibilityLiveRegion="polite">{word}</T> : null}</View>; }

function Insurance({ x, p, deals, now, found }) {
  if (!deals) return null; const eo = itemNow('insurance', now, found); const { quotes } = deals.now; const type = (id, more) => deals.d.change((n) => D.setIn(n, 'quotes', id, more)); const add = () => deals.act({ quotes: [...quotes, D.blankQuote()] }, 'adding a quote'); const pick = (id) => deals.act({ quotes: quotes.map((q) => ({ ...q, picked: q.id === id && !q.picked })) }, 'picking a quote');
  const low = Math.min(...quotes.filter((q) => q.cost).map((q) => q.cost));
  return (
    <View style={{ gap: 18 }}>
      <H say="It pays if somebody says your film used their name, song, story or logo without asking. Buyers want proof of it before they pay you.">Errors and omissions insurance</H>
      {eo.seen ? <View style={s.box}><Tag tone={eo.seen.done ? 'ok' : 'warn'}>{eo.seen.done ? 'You have it' : 'Not yet'}</Tag><T>{eo.seen.say}</T></View> : null}
      <View style={{ gap: 6 }}><T kind="strong">Where it stands</T><Choice wrap label="Where it stands" options={D.STATES} value={eo.state} onChange={(state) => p.act(D.setTick(p.d.get().now, 'insurance', { state }), 'saying where insurance stands')} /></View>
      <View style={{ gap: 6 }}><T kind="strong">When to buy it</T><T>Wait until somebody wants the film, unless your own contract asks for it sooner. Then get two or three quotes.</T><T>Distributors often ask for cover of $1 million a claim and $3 million in all, for three years. Ask yours what they want first.</T><T>The form asks for your whole Chain of Title, every release, a license for each piece of music, a report on the title, and whether AI made anything. Answer it exactly, because a wrong answer can cancel the cover.</T></View>
      <View style={{ gap: 10 }}><T kind="strong">Quotes</T>
        {quotes.map((q) => <View key={q.id} style={[s.part, q.picked && { borderColor: c.gold }]}><Field label="Who from" value={q.who} maxLength={D.LIMITS.name} onChangeText={(who) => type(q.id, { who })} style={F0} /><Money label="What it costs" cents={q.cost} max={D.LIMITS.money} onChange={(cost) => type(q.id, { cost })} hint={quotes.length > 1 && q.cost && q.cost === low ? 'The lowest so far' : undefined} /><Field label="Link" value={q.link} maxLength={D.LIMITS.link} {...URL} onChangeText={(link) => type(q.id, { link })} style={F0} /><Field label="What it covers" value={q.note} multiline maxLength={600} onChangeText={(note) => type(q.id, { note })} style={F0} /><View style={[s.line, { justifyContent: 'space-between' }]}><Check label="This is the one" on={q.picked} onChange={() => pick(q.id)} /><Btn small quiet onPress={() => deals.act(D.dropIn(deals.now, 'quotes', q.id), 'taking off a quote')}>Take it off</Btn></View></View>)}
        {quotes.length < D.LIMITS.quotes && <Btn small style={{ alignSelf: 'flex-start' }} onPress={add}>{quotes.length ? 'Add another quote' : 'Add a quote'}</Btn>}</View>
      {x.has('cot') && <View style={{ gap: 8 }}><T kind="small">Once you have it, put the policy in Chain of Title with the day it ends, and it&apos;s ticked off here by itself.</T><Btn small style={{ alignSelf: 'flex-start' }} onPress={() => x.go('cot')}>Open Chain of Title</Btn></View>}
    </View>
  );
}
const s = StyleSheet.create({
  box: { gap: 8, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, part: { gap: 10, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.line }, two: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, half: { flexGrow: 1, flexShrink: 1, flexBasis: 130 },
  need: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.soft }, dot: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
  cue: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.soft }, said: { flexDirection: 'row', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.soft }, ask: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 }, x: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
});
