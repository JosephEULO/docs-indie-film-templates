// The panel beside the listings: IMDb's plot outline, the proof it wants, the message to magazines, or one magazine.
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import { proofLinks } from '../../../web/src/lib/festivals.js';
import * as L from '../../../web/src/lib/listings.js';
import { said } from '../../../web/src/lib/marketing.js';
import { todayIs } from '../lib/dates';
import { DayField } from './forms';
import { copyText, useListingNow, wants } from './Listings';
import { Ways } from './MarketingCard';
import { useOpen, Words } from './Plan';
import { runFor } from './Festivals';
import { Btn, Choice, Field, Loading, T } from './ui';

export const listingsTitle = (o) => ({ outline: 'Plot outline', proof: 'Proof', pitch: 'Your message', press: 'Magazine' })[o.kind];
const PANELS = { outline: Outline, proof: Proof, pitch: Pitch, press: Press };
export default function ListingsCard({ x, open }) { const { kit, p, ready } = useListingNow(x); if (!ready) return <Loading />; const Panel = PANELS[open.kind]; return <Panel key={open.id} x={x} kit={kit} p={p} now={p.now} id={open.id} w={wants(kit, p)} />; }
const H = ({ children, say }) => <View style={{ gap: 3 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small">{say}</T> : null}</View>; const F0 = { marginTop: 0 };
const enough = (kit) => kit.all.hasStory || Boolean(said(kit.now, kit.all.from, 'logline') || kit.now.short || kit.now.long || kit.now.treatment);

function Outline({ x, kit, p, now }) {
  const line = said(kit.now, kit.all.from, 'logline'); const fits = line && line.length <= L.LIMITS.outline; const set = (outline, say) => p.act({ outline }, say);
  return <View style={{ gap: 14 }}><H say="One or two sentences that tell somebody what the film is. IMDb takes fewer than 240 letters, and no actors' names.">Plot outline</H><Words label="Plot outline" value={now.outline} max={L.LIMITS.outline} canEdit min={120} hint="A night-shift radio host answers a call from someone who died last year." onChange={(v) => p.d.change({ outline: v.replace(/\n/g, ' ') })} /><T kind="small">{now.outline.length} of {L.LIMITS.outline} letters</T>{fits && now.outline.trim() !== line.trim() ? <Btn small onPress={() => set(line, 'using the logline')}>Use your logline</Btn> : null}<Ways projectId={x.project.id} what="outline" guide={kit.all.guide} before={kit.d.save} enough={enough(kit)} onPick={(t) => set(t, 'picking an outline')} /></View>;
}
/** The festivals that said yes and have the film on their schedule, one tap from being the proof. */
function FromFestivals({ x, p, now }) {
  const f = useOpen(runFor(x)); const list = f.now ? proofLinks(f.now).filter((q) => q.link !== linkOf(now.proof)) : []; if (!list.length) return null;
  return <View style={{ gap: 6 }}>{list.map((q) => <Btn key={q.id} small style={{ alignSelf: 'flex-start' }} onPress={() => p.act({ proof: q.link }, 'using a festival as proof')}>Use {q.name}</Btn>)}<T kind="small">From your festivals.</T></View>;
}
function Proof({ x, p, now, w }) {
  const bad = L.proofTrouble(now.proof, w.own); const url = linkOf(now.proof);
  return <View style={{ gap: 14 }}><H>Proof that the film exists</H><T>IMDb looks at one page by someone else before it adds a film. These work:</T><View style={{ gap: 4 }}>{['A festival\'s schedule, with your film and the day it plays', 'A review, or news about it', 'A page where it streams or is for sale'].map((t) => <T key={t}>{'•'} {t}</T>)}</View><T kind="small">Your own page, social pages, crowdfunding pages and sites anyone can edit don't count.</T>{x.has('festivals') && <FromFestivals x={x} p={p} now={now} />}<Field label="Link" value={now.proof} maxLength={L.LIMITS.proof} autoCapitalize="none" autoCorrect={false} inputMode="url" onChangeText={(proof) => p.d.change({ proof })} style={F0} />{now.proof.trim().length > 6 && bad ? <T color="#f2b66a">{bad}</T> : null}{url && !bad ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(url)}>Open it</Btn> : null}</View>;
}
function Pitch({ x, kit, p, now, w }) {
  const [word, say] = useState(''); const set = (pitch, t) => p.act({ pitch }, t);
  return <View style={{ gap: 14 }}><H say="Who you are, what the film is, and what you can send. Short gets read.">Your message</H>{!now.pitch.trim() && <Btn small onPress={() => set(L.pitchFor(w), 'starting the message')}>Start from your kit</Btn>}<Words label="Your message" value={now.pitch} max={L.LIMITS.pitch} canEdit min={260} hint="Hello," onChange={(pitch) => p.d.change({ pitch })} />{now.pitch.trim() ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Btn small onPress={async () => say(await copyText(now.pitch))}>Copy it</Btn>{word ? <T kind="small" accessibilityLiveRegion="polite">{word}</T> : null}</View> : null}<Ways projectId={x.project.id} what="pitch" guide={kit.all.guide} before={kit.d.save} enough={enough(kit)} onPick={(t) => set(t, 'picking a message')} /></View>;
}
function Press({ x, p, now, id }) {
  const m = L.pressOf(now).find((q) => q.id === id); if (!m) return <T>That one isn't on the list any more.</T>; const first = id === L.FIRST_PRESS.id; const type = (more) => p.d.change((n) => L.setPress(n, m, more)); const act = (more, say) => p.act(L.setPress(p.d.get().now, m, more), say); const url = linkOf(m.link);
  return (
    <View style={{ gap: 16 }}>
      {first ? <H say="The indie film collective's own magazine. It isn't out yet, so keep your message ready for when it opens to films.">{m.name}</H> : <Field label="Name" value={m.name} maxLength={L.LIMITS.name} onChangeText={(name) => type({ name })} style={F0} />}
      <Field label={m.state === 'out' ? 'Link to what they wrote' : 'Where to send it'} value={m.link} maxLength={L.LIMITS.link} autoCapitalize="none" autoCorrect={false} inputMode="url" placeholder="Their page for submissions" onChangeText={(link) => type({ link })} style={F0} />{url ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(url)}>Open it</Btn> : null}
      {m.state === 'out' && url && now.proof !== m.link ? <View style={{ gap: 6 }}><Btn small onPress={() => p.act({ proof: m.link }, 'using it as proof for IMDb')}>Use it as proof for IMDb</Btn><T kind="small">A review by someone else is one of the things IMDb accepts.</T></View> : null}
      <View style={{ gap: 6 }}><T kind="strong">Where it stands</T><Choice wrap label="Where it stands" options={L.PRESS} value={m.state} onChange={(state) => act({ state, ...(state && !m.on ? { on: todayIs() } : {}) }, 'saying where a magazine stands')} /></View><DayField label="Day" value={m.on} clearable onChange={(on) => act({ on }, 'changing the day')} style={F0} /><Field label="Note" value={m.note} multiline maxLength={L.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} />
      {!first && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { p.act({ press: now.press.filter((q) => q.id !== id) }, 'taking off a magazine'); x.card.show(null); }}>Take it off the list</Btn>}
    </View>
  );
}
