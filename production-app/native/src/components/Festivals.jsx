// The festival run (module 'festivals'): which ones, by when, for how much, what each one said, and when the film plays. FilmFreeway takes
// entries only from the filmmaker, so every answer for its form is kept ready here and the sending is done there.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as R from '../../../web/src/lib/festivals.js';
import { get, post, put } from '../lib/api';
import { priceBox, priceIn } from '../lib/budgets';
import { many } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { daysLeft } from '../lib/datesBoard';
import { useDraft, useLayout } from '../lib/hooks';
import { makeFestivals } from '../lib/marketing';
import { cash } from '../lib/money';
import { short } from '../lib/post';
import { c, f } from '../theme';
import { Row, Top } from './Footage';
import { Bar, Failed, H, Trouble, useKit, useKitBeside } from './Marketing';
import { useOpen } from './Plan';
import { Laurel } from './ShareCard';
import { Btn, Choice, Field, T } from './ui';

export const runFor = (x) => (x.kept[`festivals:${x.project.id}`] ??= makeFestivals(x.project.id, { get, put, post }));
export function useRunNow(x) { const kit = useKitBeside(x); const s = useDraft(runFor(x).d); const p = { ...s, ...runFor(x) }; return { kit, p, ready: Boolean(kit.now && kit.all && p.now && p.all) }; }
/** What the form's answers are made of: this run, the kit, and what the rest of the film says. */
export const factsOf = (kit, p) => ({ now: p.now, kit: kit.now, from: kit.all.from, people: kit.all.people, film: kit.all.film, site: p.all.site, today: todayIs() });
/** What a festival's warnings need to know about the film. */
export const aboutFilm = (kit) => ({ home: kit.now.country, minutes: kit.now.minutes || kit.all.from.minutes || 0, today: todayIs() });
/** A price somebody can type, kept in cents. What isn't a price stays in the box and isn't saved. */
export function Money({ label, cents, max, onChange, hint, style, autoFocus }) {
  const [typed, setTyped] = useState(null); const v = typed ?? (cents ? priceBox(cents) : ''); const bad = typed !== null && priceIn(typed) === undefined;
  return <Field label={label} autoFocus={autoFocus} value={v} inputMode="decimal" placeholder="$" hint={bad ? 'Type it as a number, like 35.' : hint} onChangeText={(t) => { setTyped(t); const n = priceIn(t); if (n !== undefined) onChange(Math.min(n ?? 0, max)); }} onBlur={() => { if (!bad) setTyped(null); }} style={[{ marginTop: 0 }, style]} />;
}

const SAY = { deadline: (u) => `${u.d.name || 'Deadline'}${u.d.fee ? `, ${cash(u.d.fee)}` : ''}`, hears: () => 'You hear back', show: (u) => ['Screening', R.clockWords(u.s.at)].filter(Boolean).join(' at '), ask: (u) => u.a.name || 'Something they asked for' };
export default function Festivals({ x }) {
  const kit = useKit(x); const p = useOpen(runFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); if (!kit.now || !p.now || !p.all || !kit.all) return <Failed p={kit.error ? kit : p} />;
  const pad = layout === 'compact' ? 16 : 20; const roomy = Math.min(wide, 980) - pad * 2 >= 560; const now = p.now; const about = aboutFilm(kit); const { today } = about; const groups = R.groupsOf(now, today); const next = R.comingUp(now, today).slice(0, roomy ? 4 : 3);
  const add = () => { const one = R.blankFest(); p.act({ list: [...now.list, one] }, 'adding a festival'); x.card.show({ kind: 'fest', id: one.id }); }; const q = { x, p, now, about, today, roomy };
  return (
    <View key="festivals" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 28 }}>
        <View style={{ gap: 10 }}><Bar p={p} /><Trouble p={p} names={R.NAMES} own={['cover']} /><Top title="Festivals" say={now.list.length ? 'You send each one yourself, on FilmFreeway or on the festival\'s own site. Its deadline, its answer and your screenings are kept here.' : 'Start with a few that fit your film. The best ones for a small film are often close to home.'}><Btn main={!now.list.length} disabled={now.list.length >= R.LIMITS.list} onPress={add}>Add a festival</Btn></Top></View>
        {next.length > 0 && <Next {...q} next={next} />}
        {groups.map(([id, name, list]) => (id === 'in' ? <Yes key={id} {...q} name={name} list={list} /> : <View key={id}><H>{name}</H>{list.map((o) => <Fest key={o.id} {...q} f={o} />)}</View>))}
        <Ready {...q} kit={kit} />
        {now.list.length > 0 && <Fees {...q} />}
        <Cuts {...q} />
        {now.list.some((o) => o.state) && <View style={{ gap: 8, maxWidth: 520 }}><H say="Keep going for as long as festivals want it, or until you have distribution.">How the run stands</H><Choice wrap label="How the run stands" options={R.RUN} value={now.run} onChange={(run) => p.act({ run }, 'saying how the run stands')} /></View>}
      </View></ScrollView>}
    </View>
  );
}

/** The next few days that matter, as a strip: how long, what, and which festival. */
function Next({ x, next, today, roomy }) {
  return (
    <View style={[s.strip, !roomy && { flexDirection: 'column' }]}>
      {next.map((u, i) => { const n = daysLeft(u.on, today); const soon = n <= 7 && u.kind !== 'show'; return (
        <Pressable key={`${u.f.id}${u.kind}${u.on}${i}`} accessibilityRole="button" onPress={() => x.card.show({ kind: 'fest', id: u.f.id })} style={({ hovered }) => [s.next, roomy ? { flex: 1, borderLeftWidth: i ? 1 : 0 } : { flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: i ? 1 : 0 }, hovered && { backgroundColor: c.head }]}>
          <Text maxFontSizeMultiplier={1.3} style={[s.big, !roomy && { width: 86, flexShrink: 0 }, soon && { color: '#f2b66a' }, u.kind === 'show' && { color: c.gold }]}>{n < 0 ? 'Late' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : short(u.on)}</Text>
          <View style={{ flexShrink: 1 }}><T kind="strong">{R.nameOf(u.f)}</T><T kind="small">{SAY[u.kind](u)}{n > 1 && n < 60 ? `, in ${n} days` : ''}</T></View>
        </Pressable>); })}
    </View>
  );
}
function Fest({ x, now, f: o, about, today, roomy }) {
  const d = R.nextDeadline(o, today); const [warn] = R.warningsFor(now, o, about); const closed = R.isClosed(o, today); const n = d && daysLeft(d.on, today);
  const more = o.state === '' ? (d ? `${d.name || 'Deadline'} ${short(d.on)}${d.fee ? `, ${cash(d.fee)}` : ''}` : closed ? '' : 'No deadline written down') : o.state === 'sent' ? (o.hears ? `They answer ${short(o.hears)}` : o.sent_on ? `Sent ${short(o.sent_on)}` : '') : '';
  const tag = warn ? [warn[0], warn[1]] : o.state === '' && d && n <= 7 ? [n === 0 ? 'Today' : `${many(n, 'day')} left`, 'warn'] : o.state === 'no' ? ['Not selected', ''] : o.state === 'out' ? ['Withdrawn', ''] : null;
  return <Row x={x} open={{ kind: 'fest', id: o.id }} title={R.nameOf(o)} say={[R.placeOf(o), o.category].filter(Boolean).join('. ')} more={more} tag={tag} roomy={roomy} />;
}
/** The ones that said yes, in their laurels. */
function Yes({ x, p, name, list, now, about, today, roomy }) {
  return (
    <View style={{ gap: 6 }}><H>{name}</H><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{list.map((o) => {
      const at = R.showsOf(o).find((q) => q.on >= today); const over = R.isOver(o, today); const quiet = R.hushed(o, today); const told = p.all.told[o.id]; const open = x.card.open?.id === o.id; const says = R.premiereAt(now.list, o, about.home);
      return (
        <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: open }} accessibilityLabel={R.nameOf(o)} onPress={() => x.card.show({ kind: 'fest', id: o.id })} style={({ hovered }) => [s.yes, roomy ? { width: 248 } : { width: '100%' }, hovered && { borderColor: c.faint }, open && { borderColor: c.gold }]}>
          <Laurel of={R.laurelOf(o)} color={over ? c.faint : c.gold} />
          <T kind="strong" style={{ textAlign: 'center' }}>{at ? R.showWords(at) : over ? 'It played' : R.startOf(o) ? `Starts ${short(R.startOf(o))}` : 'No screening day yet'}</T>
          <T kind="small" style={{ textAlign: 'center' }}>{[at?.venue, R.placeOf(o)].filter(Boolean).join(', ')}{says && !over ? `${at?.venue || R.placeOf(o) ? '. ' : ''}${says}` : ''}</T>
          <T kind="small" color={quiet || !told ? '#f2b66a' : c.ok} style={{ textAlign: 'center' }}>{quiet ? `Keep it quiet until ${short(o.quiet)}` : told ? 'Cast and crew know' : 'Cast and crew don\'t know yet'}</T>
        </Pressable>); })}</View></View>
  );
}
function Ready({ x, kit, p, roomy }) {
  const pack = R.packOf(factsOf(kit, p));
  return <View><H say="The same answers go in every form. Copy them across, or save them as a file.">What the forms ask for</H><Row x={x} roomy={roomy} open={{ kind: 'pack', id: 'pack' }} title="Every answer, ready to copy" say={pack.ready ? 'Title, synopsis, credits, details and links' : `Still missing: ${pack.left.slice(0, 3).map((r) => r.name.toLowerCase()).join(', ')}${pack.left.length > 3 ? ` and ${pack.left.length - 3} more` : ''}`} tag={pack.ready ? ['Everything\'s here', 'ok'] : [`${many(pack.left.length, 'thing')} missing`, 'warn']} /><Row x={x} roomy={roomy} open={{ kind: 'cover', id: 'cover' }} title="Cover letter" say={p.now.cover.trim().replace(/\s+/g, ' ').slice(0, 120) || 'A few warm sentences. Start from one that\'s written from your kit.'} /></View>;
}
function Fees({ p, now, today, roomy }) {
  const m = R.moneyOf(now, today); const all = Math.max(now.budget, m.paid + m.ahead) || 1;
  return (
    <View style={{ gap: 12, maxWidth: 560 }}><H say="Fees add up faster than anything else in a festival run. Late deadlines cost the most.">Fees</H>
      {(m.paid > 0 || m.ahead > 0) && <View style={{ gap: 6 }}><View accessible={false} style={s.bar}><View style={{ flex: m.paid / all, backgroundColor: c.gold }} /><View style={{ flex: m.ahead / all, backgroundColor: '#7d6520' }} /><View style={{ flex: Math.max(0, 1 - (m.paid + m.ahead) / all) }} /></View><T>{cash(m.paid)} spent, and {cash(m.ahead)} to send the rest at their next deadlines.</T>{m.short > 0 && <T color="#f2b66a">That&apos;s {cash(m.short)} more than you set aside.</T>}</View>}
      <Money label="What you've set aside for fees" cents={now.budget} max={R.LIMITS.budget} onChange={(budget) => p.d.change({ budget })} style={{ maxWidth: roomy ? 240 : undefined }} />
    </View>
  );
}
function Cuts({ x, p, now, roomy }) {
  const add = () => { const q = R.blankCut(); p.act({ cuts: [...now.cuts, q] }, 'adding a cut'); x.card.show({ kind: 'cut', id: q.id }); };
  return <View style={{ gap: 6 }}><H say="Short pieces of the film that your cast and crew can post. Each one gets them on their own page once a festival says yes.">Cuts to share</H><View>{now.cuts.map((q) => <Row key={q.id} x={x} roomy={roomy} open={{ kind: 'cut', id: q.id }} title={q.name || 'A cut without a name'} say={R.SHAPES.find(([k]) => k === q.shape)[1]} more={q.who.length ? `For ${many(q.who.length, 'person', 'people')}` : 'For everyone'} tag={q.link.trim() ? null : ['No link yet', 'warn']} />)}</View><View style={{ flexDirection: 'row' }}><Btn disabled={now.cuts.length >= R.LIMITS.cuts} onPress={add}>Add a cut</Btn></View></View>;
}
const s = StyleSheet.create({
  strip: { flexDirection: 'row', borderRadius: 6, borderWidth: 1, borderColor: c.line, overflow: 'hidden', backgroundColor: c.desk }, next: { paddingHorizontal: 14, paddingVertical: 11, gap: 3, borderColor: c.line, minWidth: 0 }, big: { fontFamily: f.display, fontSize: 21, lineHeight: 26, color: c.fg },
  yes: { alignItems: 'center', gap: 4, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, bar: { flexDirection: 'row', height: 10, borderRadius: 2, overflow: 'hidden', backgroundColor: c.raised },
});
