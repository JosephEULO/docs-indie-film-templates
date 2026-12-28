// The panel beside sending the film out: one file, or one place.
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import * as D from '../../../web/src/lib/distribution.js';
import * as S from '../../../web/src/lib/sendOut.js';
import { PREVIEW, SITE } from '../lib/api';
import { sizeWord } from '../lib/footage';
import { useAction } from '../lib/hooks';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { DayField, Pick } from './forms';
import { copyText } from './Listings';
import { asksOf, says, Strip, useOutBeside } from './SendOut';
import { fileTag, shareOf } from '../lib/sendOut';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const sendOutTitle = (o) => ({ file: 'The file', place: 'Send it here' })[o.kind];
export default function SendOutCard({ x, open }) { const p = useOutBeside(x); if (!p.now || !p.all) return <Loading />; const Panel = { file: File, place: Place }[open.kind]; return Panel ? <Panel key={open.id} x={x} p={p} now={p.now} all={p.all} id={open.id} /> : null; }

const F0 = { marginTop: 0 }; const URL = { autoCapitalize: 'none', autoCorrect: false, inputMode: 'url' }; const AMBER = '#f2b66a';
const H = ({ children, say }) => <View style={{ gap: 3 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small">{say}</T> : null}</View>;
const Go = ({ to, children, main }) => (to ? <Btn small main={main} accessibilityRole="link" onPress={() => Linking.openURL(to)}>{children}</Btn> : null);
const Part = ({ title, children }) => <View style={{ gap: 8 }}><T kind="strong">{title}</T>{children}</View>;
function CopyBtn({ text, children = 'Copy' }) { const [word, say] = useState(''); return <View style={s.line}><Btn small onPress={async () => say(await copyText(text))}>{Platform.OS === 'web' ? children : 'Share'}</Btn>{word ? <T kind="small" accessibilityLiveRegion="polite">{word}</T> : null}</View>; }
/** What this place would say about a file. */
const Fit = ({ id, file, fps }) => { const l = S.fits(id, file, { fps }); return l.length ? <View style={{ gap: 4 }}>{l.map(([t, tone]) => <T key={t} color={tone === 'bad' ? c.bad : AMBER}>{t}</T>)}</View> : <Tag tone="ok">This file is right for them</Tag>; };

function File({ x, p, all, id }) {
  const f = all.files.find((q) => q.id === id); const a = useAction(); const [link, setLink] = useState(null); const [place, setPlace] = useState(f?.place ?? ''); const [url, setUrl] = useState(f?.link ?? ''); const [sure, setSure] = useState(false); if (!f) return <T>That file isn&apos;t on the list any more.</T>;
  const { up } = p.ui; const live = up?.id === id ? up : null; const good = f.kind === 'film' ? S.CHANNELS.filter((q) => S.fits(q.id, f, all).length === 0 && q.id !== 'cinema') : []; const notes = [...new Set(['youtube', 'vimeo'].flatMap((k) => S.fits(k, f, all).map(([t]) => t)).filter((t) => !t.startsWith('It asks for')))]; const keep = (more) => a.run(() => p.file(id, more));
  const see = () => a.run(async () => { const r = await p.watch(id); setLink(`${Platform.OS === 'web' ? window.location.origin : SITE}${r.url}`); });
  return (
    <View style={{ gap: 18 }}>
      <H say={says(f)}>{f.name}</H><Tag tone={fileTag(f, up)[1]}>{fileTag(f, up)[0]}</Tag>{live?.state === 'going' && <Strip thin of={30} share={shareOf(live)} />}
      {f.state === 'here' && <Part title="Watch it">{link ? <><View style={s.line}><Go main to={PREVIEW ? null : link}>Play it</Go>{!PREVIEW && <CopyBtn text={link}>Copy the link</CopyBtn>}</View><T kind="small">{PREVIEW ? 'In the real app, this gives you a link that plays the film.' : 'The link works for six hours, for anyone you give it to.'}</T></> : <Btn small style={{ alignSelf: 'flex-start' }} disabled={a.busy} onPress={see}>Get a link to watch</Btn>}</Part>}
      <Part title="What this is"><Choice wrap label="What this is" options={S.KINDS} value={f.kind} onChange={(kind) => keep({ kind })} /></Part>
      {f.kind === 'film' && <Part title="Who would take it">{notes.map((t) => <T key={t} color={AMBER}>{t}</T>)}<T>{good.length ? `${good.map((q) => q.name).join(', ')}.` : 'Nobody on the list would take it as it is.'}</T><T kind="small">Going by its picture, its sound and how it was made. The app can&apos;t judge how it looks.</T></Part>}
      {f.state === 'drive' && <><Field label="Where it's kept" value={place} maxLength={S.LIMITS.line} placeholder="Blue drive, Masters folder" onChangeText={setPlace} onBlur={() => { if (place !== f.place) keep({ place }); }} style={F0} /><Field label="Link" value={url} maxLength={S.LIMITS.link} {...URL} onChangeText={setUrl} onBlur={() => { if (url !== f.link) keep({ link: url }); }} style={F0} hint="If it's also in your own cloud drive." />{f.link ? <Go to={f.link}>Open it</Go> : null}</>}
      <T kind="small">{f.state === 'drive' ? 'Written down' : 'Added'} by {f.by || 'somebody'} on {day(f.addedAt.slice(0, 10))}.</T><ErrorNote error={a.error} />
      {(x.isProducer || f.state !== 'here') && (sure ? <View style={s.box}><T>{f.state === 'here' ? 'This takes the film out of the app for good. The copy on your drive stays, and so does anything already sent.' : f.state === 'loading' ? 'The part that\'s here goes, and you\'d start again.' : 'This only takes it off the list. The file stays where it is.'}</T><View style={s.line}><Btn small main disabled={a.busy} onPress={() => a.run(async () => { await p.drop(id); x.card.show(null); })}>Take it off</Btn><Btn small quiet onPress={() => setSure(false)}>Keep it</Btn></View></View> : <Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={() => setSure(true)}>Take it off</Btn>)}
    </View>
  );
}

function Place({ x, p, now, all, id }) {
  const q = S.channelBy(id); if (!q) return <T>That place isn&apos;t on the list any more.</T>; const v = S.SERVICES[id]; const s0 = S.sendOf(now, id); const type = (more) => p.d.change((n) => S.setSend(n, id, more)); const act = (more, say) => p.act(S.setSend(p.d.get().now, id, more), say); const o = { x, p, all, now, q, v, id, s0, type, act };
  return <View style={{ gap: 20 }}><H say={q.say}>{q.name}</H>{v ? <Ours {...o} /> : <Theirs {...o} />}</View>;
}
/** The title and the words under the film. They come from the marketing kit until somebody writes their own. */
function Words({ all, s0, type }) {
  const w = S.wordsFor(s0, all);
  return <Part title="What it says there"><Field label="Title" value={s0.title} placeholder={w.title} maxLength={S.LIMITS.title} onChangeText={(title) => type({ title })} style={F0} /><Field label="Words under it" value={s0.about || w.about} multiline tall={150} maxLength={S.LIMITS.about} onChangeText={(about) => type({ about })} style={F0} />{s0.about ? <Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={() => type({ about: '' })}>Use the marketing kit&apos;s words</Btn> : <T kind="small">{all.kit ? 'From your marketing kit. Change them here for this place only.' : 'Write your own, or fill in the marketing kit and they come across.'}</T>}</Part>;
}

/** YouTube and Vimeo, which take the film from here. */
function Ours({ x, p, all, now, id, v, s0, type, act }) {
  const a = useAction(); const channel = all.channels.find((k) => k.service === id); const files = all.files.filter((f) => f.kind !== 'other' && f.state === 'here'); const [picked, setPicked] = useState(''); const file = files.find((f) => f.id === picked) ?? files.find((f) => f === S.fileFor(id, all.files, all)); const j = S.jobFor(all.jobs, id); const w = S.wordsFor(s0, all); const [more, setMore] = useState(false);
  const why = S.holds({ id, s: s0, file, channel, ready: all.ready[id], isProducer: x.isProducer }); const open = ['all', 'day'].includes(s0.seen); const send = () => a.run(async () => { await p.go(id, { ...s0, title: w.title, about: w.about }, file.id); setMore(false); });
  return (
    <>
      {j && <Job p={p} j={j} v={v} x={x} />}
      {x.isProducer && <Connect p={p} all={all} id={id} v={v} channel={channel} />}
      {j && ['going', 'done'].includes(j.state) && !more ? (j.state === 'done' && x.isProducer ? <Btn small style={{ alignSelf: 'flex-start' }} onPress={() => setMore(true)}>Send another copy</Btn> : null) : <>
        <Part title="The file">{files.length > 1 ? <Pick label="Which file" value={file?.id ?? ''} options={files.map((f) => [f.id, `${f.name}, ${sizeWord(f.size)}`])} onChange={setPicked} style={F0} /> : file ? <T>{file.name}</T> : <T color={c.muted}>Nothing is uploaded yet.</T>}{file ? <Fit id={id} file={file} fps={all.fps} /> : null}</Part>
        <Words all={all} s0={s0} type={type} />
        <Part title="Who can see it"><Choice wrap label="Who can see it" options={S.seenFor(id)} value={s0.seen} onChange={(seen) => act({ seen }, 'saying who can see it')} />
          {s0.seen === 'day' && <><DayField label="Opens on" value={s0.on} clearable onChange={(on) => act({ on }, 'picking the day')} style={F0} /><T kind="small">It opens at nine in the morning, your time.</T></>}
          {open && S.beforePublic(all.ahead) ? <T color={AMBER}>{S.beforePublic(all.ahead)}</T> : null}</Part>
        {id === 'youtube' && <><Part title="Is it made for children?"><Choice label="Is it made for children?" options={[['no', 'No'], ['yes', 'Yes']]} value={s0.kids} onChange={(kids) => act({ kids }, 'saying who it\'s for')} /></Part>
          <Part title="Did AI make something in it look real that isn't?"><Choice label="Did AI make something in it look real that isn't?" options={[['no', 'No'], ['yes', 'Yes']]} value={s0.ai} onChange={(ai) => act({ ai }, 'saying whether there\'s any AI')} /><T kind="small">A real person saying something they never said, or a real place changed. YouTube puts a label on it.</T></Part></>}
        {x.isProducer ? <View style={{ gap: 8 }}><Btn main disabled={Boolean(why) || a.busy} onPress={send}>{a.busy ? 'Starting' : s0.seen === 'all' ? `Send it to ${v.name}, open to everyone` : `Send it to ${v.name}`}</Btn>{why ? <T kind="small">{why}</T> : <T kind="small">{sizeWord(file.size)} goes from here to your {v.channel}. You can close the app while it does.</T>}</View> : <T kind="small">A producer sends it once this is ready.</T>}</>}
      <ErrorNote error={a.error} /><Track all={all} s0={s0} type={type} act={act} own />
    </>
  );
}
function Job({ p, j, v, x }) {
  const a = useAction(); const going = j.state === 'going';
  return (
    <View style={[s.box, going && { borderColor: c.gold }]} accessibilityLiveRegion="polite">
      <T kind="strong">{going ? `On its way to ${v.name}, ${S.pct(j)}%` : j.state === 'done' ? `It's on ${v.name}` : j.state === 'stuck' ? 'It didn\'t get all the way there' : 'You stopped it'}</T>{going && <Strip thin of={30} share={S.pct(j)} />}
      {j.trouble && j.state !== 'done' && j.state !== 'stopped' ? <T color={going ? AMBER : c.bad}>{j.trouble}</T> : null}
      <T kind="small">{going ? 'It carries on by itself if you close this.' : j.state === 'done' ? `${{ private: 'Only you can see it.', link: 'Anyone with the link can watch it.', day: `It opens to everyone on ${j.on ? day(j.on) : 'its day'}.`, all: 'Everyone can watch it.' }[j.seen] ?? ''} ${v.name} may take a while to get it ready. Add your captions file there.` : `Sent by ${j.by}.`}</T>
      <View style={s.line}>{j.link && j.state === 'done' ? <><Go to={j.link}>Open it</Go><CopyBtn text={j.link}>Copy the link</CopyBtn></> : null}{j.state === 'stuck' && j.mine && <Btn small main disabled={a.busy} onPress={() => a.run(() => p.again(j.id))}>Carry on</Btn>}{going && x.isProducer && <Btn small quiet style={{ marginLeft: -12 }} disabled={a.busy} onPress={() => a.run(() => p.stop(j.id))}>Stop sending it</Btn>}</View><ErrorNote error={a.error} />
    </View>
  );
}
/** Two steps: sign in on their page, then type the number it shows, so nobody else's account can end up here. */
function Connect({ p, all, id, v, channel }) {
  const a = useAction(); const [to, setTo] = useState(''); const [code, setCode] = useState(''); const start = () => a.run(async () => setTo((await p.link(id)).url));
  if (channel && !channel.trouble && !to) return <Part title={`Your ${v.name}`}><View style={[s.line, { justifyContent: 'space-between' }]}><Tag tone="ok">{channel.name || 'Connected'}</Tag><Btn small quiet disabled={a.busy} onPress={() => a.run(() => p.leave(id))}>Disconnect</Btn></View><ErrorNote error={a.error} /></Part>;
  if (!all.ready[id]) return <Part title={`Your ${v.name}`}><T color={c.muted}>Sending to {v.name} from here isn&apos;t set up yet. You can get everything ready now, or put it up yourself and paste the link below.</T></Part>;
  return (
    <Part title={`Your ${v.name}`}>
      {!to ? <><T>The film goes up on your own {v.channel}. You sign in with {v.login}, and the app only gets to add films.</T><Btn main style={{ alignSelf: 'flex-start' }} disabled={a.busy} onPress={start}>{channel ? 'Connect it again' : `Connect ${v.name}`}</Btn></> : <>
        <T>1. Sign in with {v.login} and say yes to adding films.</T><Go main to={to}>Open {v.login}&apos;s sign-in</Go><T>2. Type the number that page shows at the end.</T>
        <View style={s.line}><Field label="Six-digit number" value={code} inputMode="numeric" maxLength={6} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} style={[F0, { width: 150 }]} /><Btn style={{ alignSelf: 'flex-end' }} disabled={code.length !== 6 || a.busy} onPress={() => a.run(async () => { await p.joined(id, code); setTo(''); setCode(''); })}>Connect</Btn></View><Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={() => { setTo(''); setCode(''); }}>Not now</Btn></>}
      <ErrorNote error={a.error} />
    </Part>
  );
}

/** Everywhere else: what they want, the words to paste, and a place to keep track. */
function Theirs({ x, all, id, q, s0, type, act }) {
  const file = S.fileFor(id, all.files, all); const w = S.wordsFor(s0, all);
  return (
    <>
      <Part title="What they ask for">{asksOf(id).map(([k, t]) => <View key={k}><T kind="small">{k}</T><T>{t}</T></View>)}</Part>
      <Part title="Your file">{file ? <><T>{file.name}</T><Fit id={id} file={file} fps={all.fps} />{file.state === 'drive' && file.place ? <T kind="small">On your drive: {file.place}</T> : null}</> : <T color={c.muted}>Add the film first, and the app checks it against this place.</T>}</Part>
      <Words all={all} s0={s0} type={type} /><View style={s.line}><CopyBtn text={w.title}>Copy the title</CopyBtn><CopyBtn text={w.about}>Copy the words</CopyBtn></View>
      <View style={{ gap: 6 }}><View style={s.line}><Go main to={q.link}>Open their page</Go>{x.has('distribution') && all.picked.includes(id) && <Btn small onPress={() => x.go('distribution', { kind: 'place', id })}>What&apos;s still missing</Btn>}</View><T kind="small">Read on {day(D.READ_ON)}. Check their own page before you send anything.</T></View>
      <Track all={all} s0={s0} type={type} act={act} />
    </>
  );
}
function Track({ s0, type, act, own }) {
  const link = D.linkOf(s0.link); const [open, setOpen] = useState(!own || Boolean(s0.state || s0.link || s0.note)); if (!open) return <Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={() => setOpen(true)}>I put it up myself</Btn>;
  return (
    <Part title="Where it stands"><Choice wrap label="Where it stands" options={S.STATES} value={s0.state} onChange={(state) => act({ state }, 'saying where it stands')} />
      {!own && <View style={s.two}><Field label="Who's sending it" value={s0.who} maxLength={S.LIMITS.line} onChangeText={(who) => type({ who })} style={[F0, s.half]} /><DayField label="Send it on" value={s0.on} clearable onChange={(on) => act({ on }, 'picking the day')} style={[F0, s.half]} /></View>}
      <Field label="Link to it there" value={s0.link} maxLength={S.LIMITS.link} {...URL} onChangeText={(v) => type({ link: v })} style={F0} />{link ? <View style={s.line}><Go to={link}>Open it</Go></View> : null}
      <Field label="Notes" value={s0.note} multiline maxLength={S.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} />
    </Part>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, two: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, half: { flexGrow: 1, flexBasis: 130 }, box: { gap: 8, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk } });
