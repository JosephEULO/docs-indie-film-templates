// Distribution (module 'distribution'): where the film is headed, what each place needs, and the checklist from before the shoot to the day
// somebody makes an offer. What the rest of the app already knows ticks itself, and nothing here stops anyone.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as D from '../../../web/src/lib/distribution.js';
import { get, put } from '../lib/api';
import { many } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { daysLeft } from '../lib/datesBoard';
import { makeDistribution, makeOffers } from '../lib/distribution';
import { useDraft, useLayout } from '../lib/hooks';
import { short } from '../lib/post';
import { c, f } from '../theme';
import { Fold } from './CastParts';
import { Row, Top } from './Footage';
import { Icon } from './icons';
import { Bar, Failed, H, Trouble } from './Marketing';
import { useOpen } from './Plan';
import { Btn, T } from './ui';

export const sheetFor = (x) => (x.kept[`distribution:${x.project.id}`] ??= makeDistribution(x.project.id, { get, put })); export const dealsFor = (x) => (x.kept[`offers:${x.project.id}`] ??= makeOffers(x.project.id, { get, put }));
export const useSheetBeside = (x) => { const p = sheetFor(x); return { ...useDraft(p.d), ...p }; }; export const useDealsBeside = (x) => { const p = dealsFor(x); return { ...useDraft(p.d), ...p }; };
/** What the rest of the app knows, with the offers as they are on this screen right now. */
export const foundNow = (p, deals) => ({ ...p.all.found, offer: deals?.now ? D.live(deals.now.offers).length > 0 : p.all.found.offer });
export const STATE_TAG = { done: ['Done', 'ok'], going: ['Working on it', 'warn'], skip: ['Not needed', ''], '': null };

export default function Distribution({ x }) { return x.isProducer ? <WithDeals x={x} /> : <Sheet x={x} deals={null} />; }
function WithDeals({ x }) { const deals = useOpen(dealsFor(x)); return <Sheet x={x} deals={deals} />; }
function Sheet({ x, deals }) {
  const p = useOpen(sheetFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); if (!p.now || !p.all || (deals && !deals.now)) return <Failed p={deals?.error ? deals : p} />;
  const pad = layout === 'compact' ? 16 : 20; const inner = Math.min(wide, 980) - pad * 2; const now = p.now; const found = foundNow(p, deals); const q = { x, p, deals, now, found, roomy: inner >= 560, inner, today: todayIs() }; const tips = D.headsUp(now, found);
  return (
    <View key="distribution" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 28 }}>
        <View style={{ gap: 10 }}><Bar p={p} /><Trouble p={p} names={D.NAMES} />{deals ? <Trouble p={deals} names={D.OWN_NAMES} /> : null}<Top title="Distribution" say="Know what people will ask for before you shoot, so nothing is missing the day somebody wants your film." />
          {tips.map(([t, tone]) => <T key={t} color={tone === 'bad' ? c.bad : tone ? '#f2b66a' : c.muted} style={{ maxWidth: 640 }}>{t}</T>)}</View>
        <Places {...q} /><Settings {...q} /><Steps {...q} /><Papers {...q} />{deals ? <Offers {...q} /> : null}
      </View></ScrollView>}
    </View>
  );
}

/** One block for each thing a place needs: filled when it's done, half lit while somebody's on it. */
export const Blocks = ({ items }) => <View accessible={false} style={s.blocks}>{items.map((i) => <View key={i.id} style={[s.block, i.state === 'done' ? { backgroundColor: c.gold } : i.state === 'going' ? { backgroundColor: '#7d6520' } : null]} />)}</View>;
export const leftWords = (o) => { const l = o.items.filter((i) => i.state !== 'done').map((i) => D.NEED[i.id]); return l.length ? `Still needs ${l.length > 3 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]}` : 'Everything it asks for is ready'; };
function Places({ x, now, found, roomy }) {
  const pick = () => x.card.show({ kind: 'places', id: 'places' });
  return (
    <View><H say={now.places.length ? 'Each place asks for different files. The checklist below adds what these need.' : 'A festival run, a streaming service and public television each want different files. Pick any you\'re hoping for. You can change them later.'}>Where it&apos;s headed</H>
      {now.places.map((id) => { const o = D.placeNow(id, now, found); return (
        <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: x.card.open?.id === id }} accessibilityLabel={`${o.name}. ${o.done} of ${o.of} ready`} onPress={() => x.card.show({ kind: 'place', id })} style={({ hovered }) => [s.place, !roomy && { flexDirection: 'column', alignItems: 'stretch', gap: 6 }, hovered && { backgroundColor: c.head }, x.card.open?.id === id && { backgroundColor: c.goldWash }]}>
          <View style={{ flex: roomy ? 1 : undefined, minWidth: 0 }}><T kind="strong">{o.name}</T><T kind="small">{leftWords(o)}</T></View>
          <View style={[{ gap: 5 }, roomy && { width: 230 }]}><Blocks items={o.items} /><T kind="small" color={o.ready ? c.ok : c.muted}>{o.ready ? 'Ready to go' : `${o.done} of ${o.of} ready`}</T></View>
        </Pressable>); })}
      <View style={{ flexDirection: 'row', marginTop: 10 }}><Btn main={!now.places.length} onPress={pick}>{now.places.length ? 'Change where it\'s headed' : 'Pick the places'}</Btn></View>
    </View>
  );
}
/** The four choices nobody can fix afterwards, as big as a slate. */
function Settings({ x, now, found, roomy }) {
  const t = D.settingsOf(now, found); const cells = [['Frames a second', t.fps.value, t.fps.from && 'From Footage'], ['Picture size', D.SIZES.find(([k]) => k === t.size.value)?.[1].split(',')[0], t.size.from && 'From Footage'], ['Shape', t.shape.value, t.shape.from && 'From Festivals'], ['Sound', D.AUDIO.find(([k]) => k === t.audio.value)?.[1], '']]; const on = x.card.open?.kind === 'settings';
  return (
    <View style={{ gap: 8 }}><H say="The same on every camera, phones included. A film that mixes frame rates has to be fixed shot by shot.">Camera and sound settings</H>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Camera and sound settings. ${cells.map(([k, v]) => `${k}, ${v || 'not picked'}`).join('. ')}`} onPress={() => x.card.show({ kind: 'settings', id: 'settings' })} style={({ hovered }) => [s.slate, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}>
        {cells.map(([k, v, from], i) => <View key={k} style={[s.cell, { width: roomy ? '25%' : '50%', borderLeftWidth: (roomy ? i : i % 2) ? 1 : 0, borderTopWidth: !roomy && i > 1 ? 1 : 0 }]}><T kind="small">{k}</T><Text maxFontSizeMultiplier={1.3} style={[s.big, !v && { color: c.faint }]}>{v || 'Pick one'}</Text>{from ? <T kind="small">{from}</T> : null}</View>)}
      </Pressable></View>
  );
}

function Steps(q) {
  const { x, p, now, found, roomy } = q; const steps = D.stagesOf(now, found); const here = D.stageNow(found); const [at, setAt] = useState(null); const id = at ?? here; const step = steps.find((k) => k.id === id);
  const add = () => { const one = D.addOwn(now, id, ''); p.act({ ticks: one.ticks }, 'adding something'); x.card.show({ kind: 'item', id: one.id }); };
  return (
    <View style={{ gap: 12 }}><H say="From before the first shoot day to the day somebody makes an offer. Anything the app can see for itself is ticked already.">The checklist</H>
      <View accessibilityRole="tablist" style={s.steps}>{steps.map((k) => (
        <Pressable key={k.id} accessibilityRole="tab" aria-selected={k.id === id} accessibilityState={{ selected: k.id === id }} accessibilityLabel={`${k.name}. ${k.done} of ${k.of} done${k.id === here ? '. You are here' : ''}`} onPress={() => setAt(k.id)} style={({ hovered }) => [s.step, { width: roomy ? '16.666%' : '33.333%' }, hovered && { backgroundColor: c.head }, k.id === id && { backgroundColor: c.raised }]}>
          <View style={s.track}><View style={{ width: `${k.of ? (k.done / k.of) * 100 : 0}%`, backgroundColor: k.id === id ? c.gold : '#7d6520' }} /></View>
          <Text maxFontSizeMultiplier={1.2} style={[s.stepName, k.id === id && { color: c.fg }]}>{k.name}</Text><T kind="small" color={k.id === here ? c.gold : undefined}>{k.id === here ? 'You\'re here' : `${k.done} of ${k.of}`}</T>
        </Pressable>))}</View>
      <View>{step.items.map((i) => <Item key={i.id} {...q} i={i} />)}</View>
      <View style={{ flexDirection: 'row' }}><Btn small disabled={now.ticks.length >= D.LIMITS.ticks} onPress={add}>Add something</Btn></View>
      {step.spare.length > 0 && <Fold title={`${many(step.spare.length, 'more thing')} your places don't ask for`} lead={step.spare.map((i) => i.name.replace(/^The /, '')).join(', ')}><View>{step.spare.map((i) => <Item key={i.id} {...q} i={i} />)}</View></Fold>}
    </View>
  );
}
function Item({ x, p, i, roomy, today }) {
  const done = i.state === 'done'; const auto = done && !i.said; const n = i.by && !done ? daysLeft(i.by, today) : null; const on = x.card.open?.kind === 'item' && x.card.open.id === i.id;
  const tag = n !== null && i.state !== 'skip' ? [n < 0 ? 'Late' : n === 0 ? 'Today' : `By ${short(i.by)}`, n <= 7 ? 'warn' : ''] : done || !i.state ? null : STATE_TAG[i.state]; const say = i.seen?.say || i.where || i.say; const who = i.who && !done ? i.who : '';
  const flip = () => p.act(D.setTick(p.d.get().now, i.id, { state: done ? '' : 'done' }), done ? 'taking back a tick' : 'ticking something off');
  return (
    <View style={[s.item, on && { backgroundColor: c.goldWash }]}>
      <Pressable accessibilityRole="checkbox" aria-checked={done} accessibilityState={{ checked: done, disabled: auto }} disabled={auto} accessibilityLabel={i.name || 'Something without a name'} hitSlop={4} onPress={flip} style={s.tickBox}><View style={[s.tick, done && { backgroundColor: auto ? c.ok : c.gold, borderColor: auto ? c.ok : c.gold }]}>{done && <Icon name="done" size={12} color={c.goldInk} />}</View></Pressable>
      <View style={{ flex: 1, minWidth: 0 }}><Row x={{ card: { ...x.card, open: null } }} open={{ kind: 'item', id: i.id }} title={i.name || 'Something without a name'} say={say} more={who} tag={tag} roomy={roomy && Boolean(tag || who)} /></View>
    </View>
  );
}

function Papers({ x, now, found, roomy }) {
  const cues = D.cueRows(now, found); const gaps = cues.filter((q) => D.cueGaps(q).length).length; const fps = D.settingsOf(now, found).fps.value; const ask = now.ai.filter((a) => a.consent === 'ask').length;
  return (
    <View><H say="Lists that buyers and television ask for. Fill them in as you go and save them as a file.">Papers to hand over</H>
      <Row x={x} roomy={roomy} open={{ kind: 'cues', id: 'cues' }} title="Music cue sheet" say="Every piece of music, who wrote it, and how long it plays" tag={!cues.length ? ['No music yet', ''] : gaps ? [`${gaps} of ${cues.length} not filled in`, 'warn'] : [`${many(cues.length, 'piece')}, all filled in`, 'ok']} />
      <Row x={x} roomy={roomy} open={{ kind: 'ai', id: 'ai' }} title="Made with AI" say="What was made, with which tool, and who said yes to it" tag={ask ? [`${many(ask, 'person', 'people')} still to ask`, 'bad'] : now.ai.length ? [many(now.ai.length, 'thing'), 'ok'] : now.no_ai ? ['Nothing was', 'ok'] : ['Not said yet', '']} />
      <Row x={x} roomy={roomy} open={{ kind: 'lines', id: 'lines' }} title="Dialogue list" say={`Made from your captions file${fps ? `, at ${fps} frames a second` : ''}`} />
    </View>
  );
}

const OFFER_TAG = { talking: ['Talking', ''], offer: ['They made an offer', 'warn'], signed: ['Signed', 'ok'], no: ['Not this one', ''] };
function Offers({ x, deals, now, found, roomy, today }) {
  const o = deals.now; const add = () => { const one = D.blankOffer(); deals.act({ offers: [...o.offers, one] }, 'adding an offer'); x.card.show({ kind: 'offer', id: one.id }); }; const eo = D.itemOf(D.ITEMS.find((i) => i.id === 'insurance'), now, found);
  return (
    <View><H say="Only producers see this part.">Offers and insurance</H>
      {o.offers.map((q) => { const n = q.answer ? daysLeft(q.answer, today) : null; const wait = n !== null && ['talking', 'offer'].includes(q.state); const kind = D.KINDS.find(([k]) => k === q.kind)[1]; return <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'offer', id: q.id }} title={q.who || 'Somebody without a name'} say={[kind, q.where, q.years ? many(q.years, 'year') : ''].filter(Boolean).join('. ')} more={wait ? `Answer by ${short(q.answer)}` : ''} tag={wait && n <= 7 ? [n < 0 ? 'The day has passed' : n === 0 ? 'Answer today' : `${many(n, 'day')} left`, n < 0 ? 'bad' : 'warn'] : OFFER_TAG[q.state]} />; })}
      <Row x={x} roomy={roomy} open={{ kind: 'insurance', id: 'insurance' }} title="Errors and omissions insurance" say={eo.seen?.say || (found.offer ? 'Somebody made an offer, so get quotes now. It takes a few weeks.' : 'Get quotes once somebody makes an offer')} more={o.quotes.length ? many(o.quotes.length, 'quote') : ''} tag={STATE_TAG[eo.state] ?? (found.offer ? ['Start now', 'warn'] : null)} />
      <View style={{ flexDirection: 'row', marginTop: 10 }}><Btn disabled={o.offers.length >= D.LIMITS.offers} onPress={add}>Add an offer</Btn></View>
    </View>
  );
}
const s = StyleSheet.create({
  place: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 11, paddingHorizontal: 8, marginHorizontal: -8, borderBottomWidth: 1, borderBottomColor: c.soft }, blocks: { flexDirection: 'row', gap: 2 }, block: { flex: 1, height: 9, backgroundColor: c.raised },
  slate: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, overflow: 'hidden' }, cell: { paddingHorizontal: 14, paddingVertical: 11, gap: 1, borderColor: c.line, minWidth: 0 }, big: { fontFamily: f.display, fontSize: 23, lineHeight: 29, color: c.fg },
  steps: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 6, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }, step: { paddingHorizontal: 11, paddingTop: 10, paddingBottom: 9, gap: 4 }, track: { height: 4, flexDirection: 'row', backgroundColor: c.line }, stepName: { fontFamily: f.mid, fontSize: 13.5, lineHeight: 18, color: c.muted, flexGrow: 1 },
  item: { flexDirection: 'row', alignItems: 'flex-start' }, tickBox: { width: 34, minHeight: 44, paddingTop: 13 }, tick: { width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' },
});
