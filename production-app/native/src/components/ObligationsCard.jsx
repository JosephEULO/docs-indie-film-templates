// The panel beside cash in and cash out: money in, money out, one person and what they're owed, a payment, one of the five steps, a number to
// try, or a report somebody was promised.
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as O from '../../../web/src/lib/obligations.js';
import { todayIs } from '../lib/dates';
import { cash } from '../lib/money';
import { stepLine } from '../lib/obligations';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { Money } from './Festivals';
import { DayField, Pick } from './forms';
import { Track, useOwingBeside } from './Obligations';
import { Btn, Fact, Field, Loading, T } from './ui';

export const obligationsTitle = (o) => ({ in: 'Money in', out: 'Money out', who: 'Who\'s owed', pay: 'Payment', step: 'Who gets paid first', try: 'Try a number', report: 'Report' })[o.kind];
const PANELS = { in: In, out: Out, who: Who, pay: Pay, step: Step, try: Try, report: Report };
export default function ObligationsCard({ x, open }) { const p = useOwingBeside(x); if (!p.now || !p.all) return <Loading />; const Panel = PANELS[open.kind]; const s = O.split(p.now, p.all.found); return Panel ? <Panel key={open.id} x={x} p={p} now={p.now} found={p.all.found} s={s} id={open.id} /> : null; }

const F0 = { marginTop: 0 }; const URL = { autoCapitalize: 'none', autoCorrect: false, inputMode: 'url' }; const AMBER = '#f2b66a'; const first = (v) => Platform.OS === 'web' && !v;
const H = ({ children, say }) => <View style={{ gap: 3 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small">{say}</T> : null}</View>;
const Off = ({ onPress, children }) => <Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={onPress}>{children}</Btn>;
const Gone = () => <T>That isn&apos;t written down any more.</T>;
const steps = (p) => [...new Set(p.promises.map((q) => q.step))].map((k) => [k, O.paidFor(k)]);
/** Typing saves a moment later. A tap saves at once and can be undone. */
const hands = (p, part, id) => ({ type: (more) => p.d.change((n) => O.setIn(n, part, id, more)), act: (more, say) => p.act(O.setIn(p.d.get().now, part, id, more), say), drop: (x, say, to = null) => { p.act(O.dropIn(p.d.get().now, part, id), say); x.card.show(to); } });
function Papers({ m, type, hint }) { const link = O.linkOf(m.link); return <><Field label="Link to the paper" value={m.link} maxLength={O.LIMITS.link} hint={hint} {...URL} onChangeText={(v) => type({ link: v })} style={F0} />{link ? <Btn small accessibilityRole="link" style={{ alignSelf: 'flex-start' }} onPress={() => Linking.openURL(link)}>Open it</Btn> : null}<Field label="Notes" value={m.note} multiline maxLength={O.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} /></>; }
const Percent = ({ label, value, onChange, hint, style }) => { const [typed, set] = useState(null); return <Field label={label} value={typed ?? (value ? String(value) : '')} inputMode="decimal" maxLength={6} hint={hint} onChangeText={(t) => { const clean = t.replace(/[^\d.]/g, ''); set(clean); onChange(Math.min(100, Number(clean) || 0)); }} onBlur={() => set(null)} style={[F0, style]} />; };

function In({ x, p, now, found, id }) {
  const m = now.came.find((k) => k.id === id); if (!m) return <Gone />; const { type, act, drop } = hands(p, 'came', id); const back = m.from === 'invested'; const paid = now.paid.some((k) => k.who === id);
  const from = (v) => act({ from: v, offer: v === 'deal' ? m.offer : '', ...(v !== 'invested' && { more: 0, share: 0 }) }, 'changing what it was for'); const offers = found.offers.filter((o) => o.who);
  return (
    <View style={{ gap: 14 }}>
      <Money label="How much" cents={m.cents} autoFocus={first(m.cents)} max={O.LIMITS.money} onChange={(cents) => type({ cents })} style={F0} />
      <Pick label="What for" value={m.from} options={O.FROM.map(([v, l]) => [v, l])} disabled={paid} onChange={from} style={F0} />
      {m.from === 'deal' && offers.length > 0 && <Pick label="From your offers" value={m.offer} options={[['', 'Not one of them'], ...offers.map((o) => [o.id, o.who])]} onChange={(v) => act({ offer: v, ...(v && { who: offers.find((o) => o.id === v).who }) }, 'picking the offer')} style={F0} />}
      <Field label={back ? 'Who put it in' : 'Who from'} value={m.who} maxLength={O.LIMITS.name} onChangeText={(who) => type({ who })} style={F0} />
      <DayField label="Day it came in" value={m.on} clearable onChange={(on) => act({ on }, 'changing the day')} style={F0} />
      {back ? <View style={s.box}><T kind="strong">What they were promised</T><T kind="small">They get back what they put in with the other costs. Put anything on top here, the way it&apos;s written in your agreement with them.</T>
        <View style={s.two}><Percent label="Percent on top" value={m.more} onChange={(more) => type({ more })} style={s.half} /><Percent label="Percent of the profit" value={m.share} onChange={(share) => type({ share })} style={s.half} /></View>
        <T kind="small">Taking money from investors has its own laws. Talk to a lawyer before you take any.</T></View>
        : <T kind="small">{O.earned(m) ? 'This counts as money the film earned, so it runs down the steps.' : 'This doesn\'t go back to anyone, and it isn\'t profit. It comes off what the film cost to make.'}</T>}
      <Papers m={m} type={type} hint="A statement or a deposit slip in your own drive." />
      {paid ? <T kind="small">There&apos;s a payment to them written down, so this stays.</T> : <Off onPress={() => drop(x, 'taking off money in')}>Take it off</Off>}
    </View>
  );
}
function Out({ x, p, now, id }) {
  const m = now.went.find((k) => k.id === id); if (!m) return <Gone />; const { type, act, drop } = hands(p, 'went', id);
  return (
    <View style={{ gap: 14 }}>
      <Money label="How much" cents={m.cents} autoFocus={first(m.cents)} max={O.LIMITS.money} onChange={(cents) => type({ cents })} style={F0} />
      <Field label="What it was" value={m.what} maxLength={O.LIMITS.line} placeholder="Camera rental" onChangeText={(what) => type({ what })} style={F0} />
      <Pick label="What for" value={m.for} options={O.FOR} onChange={(v) => act({ for: v }, 'changing what it was for')} style={F0} />
      <Field label="Who you paid" value={m.who} maxLength={O.LIMITS.name} onChangeText={(who) => type({ who })} style={F0} />
      <DayField label="Day" value={m.on} clearable onChange={(on) => act({ on }, 'changing the day')} style={F0} />
      <T kind="small">{m.for === 'make' ? 'This comes back first, before anyone is paid.' : 'This comes off before the profit is shared.'}</T>
      <Papers m={m} type={type} hint="The receipt, in your own drive." />
      <Off onPress={() => drop(x, 'taking off money out')}>Take it off</Off>
    </View>
  );
}

function Who({ x, p, now, s: all, id }) {
  const q = all.who.find((k) => k.id === id); if (!q) return <T>They aren&apos;t owed anything any more.</T>; const list = now.paid.filter((k) => k.who === id).sort((a, b) => (a.on < b.on ? 1 : -1)); const work = q.promises.some((k) => k.step === 'work'); const money = q.promises.some((k) => k.step !== 'work');
  const pay = (step, cents) => { const one = O.blank('paid', { on: todayIs(), who: id, name: q.name, step, cents }); p.act({ paid: [...p.d.get().now.paid, one] }, 'writing down a payment'); x.card.show({ kind: 'pay', id: one.id }); }; const next = O.suggest(q);
  const hold = () => p.act(q.held ? O.dropIn(now, 'held', id) : { held: [...now.held, { ...O.blank('held'), id }] }, q.held ? 'counting them again' : 'leaving them out');
  return (
    <View style={{ gap: 18 }}>
      <H say={q.job}>{q.name}</H>
      {q.held ? <Tag>Left out for now</Tag> : !q.signed ? <T color={AMBER}>They haven&apos;t signed yet, so nothing is counted for them.</T> : money ? <View style={s.two}><Sum k="Owed now" v={cash(q.owed)} warn={q.owed > 0} /><Sum k="Paid so far" v={cash(q.paid)} /></View> : null}
      <View style={{ gap: 6 }}><T kind="strong">{q.kind === 'investor' ? 'What was agreed' : 'Their deal memo says'}</T>{q.promises.map((k, i) => <View key={i} style={s.item}><T>{O.promiseWord(k, cash)}</T>{k.step !== 'work' && q.counts ? <T kind="small">{k.now ? (k.cents && k.now >= k.cents ? 'All of it has come up' : `${cash(k.now)} of it has come up so far`) : 'Nothing has come up yet'}</T> : null}</View>)}{q.schedule && O.word(O.EVERY, q.schedule) ? <T kind="small">Shares are paid {O.word(O.EVERY, q.schedule).toLowerCase()}.</T> : null}</View>
      {q.counts && <View style={s.line}>{money && <Btn main={q.owed > 0} disabled={now.paid.length >= O.LIMITS.paid} onPress={() => pay(next.step, next.cents)}>Write down a payment</Btn>}{work && !q.done && <Btn onPress={() => pay('work', 0)}>Say it&apos;s done</Btn>}</View>}
      {list.length > 0 && <View><T kind="strong">Payments</T>{list.map((k) => <Pressable key={k.id} accessibilityRole="button" onPress={() => x.card.show({ kind: 'pay', id: k.id })} style={({ hovered }) => [s.row, hovered && { backgroundColor: c.raised }]}><View style={{ flex: 1, minWidth: 0 }}><T>{k.step === 'work' ? 'Work in return' : cash(k.cents)}</T><T kind="small">{[k.on ? day(k.on) : 'No day', k.step !== 'work' && k.how && O.word(O.HOW, k.how)].filter(Boolean).join(', ')}</T></View>{k.got ? <Tag tone="ok">They got it</Tag> : null}</Pressable>)}</View>}
      {q.signed && <View style={{ gap: 8 }}>{q.held && <Field label="Why they're left out" value={q.held.note} multiline maxLength={600} placeholder="Left before the shoot, agreed in writing" onChangeText={(note) => p.d.change((n) => O.setIn(n, 'held', id, { note }))} style={F0} />}<Off onPress={hold}>{q.held ? 'Count them again' : 'Leave them out of the count'}</Off>{!q.held && q.kind !== 'investor' ? <T kind="small" style={{ marginTop: -4 }}>{q.kind === 'crew' ? 'For somebody who left. The crew agreement says that when a deal ends without cause, they keep what they earned, so check it first.' : 'For somebody who left. Check what their agreement says first.'}</T> : null}</View>}
      <Btn small style={{ alignSelf: 'flex-start' }} onPress={() => { p.d.look({ paper: { who: id } }); x.card.show(null); }}>Make their statement</Btn>
    </View>
  );
}
const Sum = ({ k, v, warn }) => <View style={s.half}><T kind="small">{k}</T><T kind="h2" color={warn ? AMBER : undefined}>{v}</T></View>;
function Pay({ x, p, now, s: all, id }) {
  const m = now.paid.find((k) => k.id === id); if (!m) return <Gone />; const { type, act, drop } = hands(p, 'paid', id); const q = all.who.find((k) => k.id === m.who); const work = m.step === 'work'; const back = q ? { kind: 'who', id: m.who } : null; const over = q && !work && q.promises.filter((k) => k.step === m.step).reduce((t, k) => t + k.now - k.paid, 0) < 0;
  return (
    <View style={{ gap: 14 }}>{back && <Off onPress={() => x.card.show(back)}>Back to {q.name}</Off>}
      <H say={work ? 'What they did for you, or you for them, in place of pay.' : 'Pay them your usual way first, then write it down here. The app never sends money.'}>{work ? `${m.name}, work in return` : `Paid ${m.name}`}</H>
      {m.got ? <Tag tone="ok">{`They said they got it, ${day(m.got)}`}</Tag> : null}
      {!work && <Money label="How much" cents={m.cents} max={O.LIMITS.money} onChange={(cents) => type({ cents })} style={F0} />}
      {over ? <T kind="small" color={AMBER}>That&apos;s more than has come up for them so far.</T> : null}
      {q && steps(q).length > 1 && <Pick label="What for" value={m.step} options={steps(q)} onChange={(step) => act({ step, ...(step === 'work' && { cents: 0 }) }, 'changing what it was for')} style={F0} />}
      <DayField label="Day" value={m.on} clearable onChange={(on) => act({ on }, 'changing the day')} style={F0} />
      {!work && <Pick label="How" value={m.how} options={O.HOW.filter(([v]) => v !== 'work')} onChange={(how) => act({ how }, 'saying how')} style={F0} />}
      <Papers m={m} type={type} hint="The receipt, in your own drive. Leave bank numbers out of here." />
      {q && q.kind !== 'investor' ? <T kind="small">{m.on ? 'They see the amount, the day and how on their own page, and can say they got it.' : 'It shows on their own page once it has a day.'}</T> : null}
      <Off onPress={() => drop(x, 'taking off a payment', back)}>Take it off</Off>
    </View>
  );
}

const Shares = ({ x, s: all, step }) => { const list = all.who.filter((k) => k.counts && k.promises.some((q) => q.step === step)); const at = (k, of) => k.promises.filter((q) => q.step === step).reduce((t, q) => t + of(q), 0); return list.length ? <View><T kind="strong">Who</T>{list.map((k) => <Pressable key={k.id} disabled={!x} accessibilityRole={x ? 'button' : undefined} onPress={() => x.card.show({ kind: 'who', id: k.id })} style={({ hovered }) => [s.row, x && hovered && { backgroundColor: c.raised }]}><View style={{ flex: 1, minWidth: 0 }}><T>{k.name}</T><T kind="small">{step === 'share' ? `${Number(at(k, (q) => q.pct).toFixed(2))}%` : `${cash(at(k, (q) => q.cents))} promised`}</T></View><T>{cash(at(k, (q) => q.now))}</T></Pressable>)}</View> : null; };
function Step({ x, s: all, id }) {
  const q = all.steps.find((k) => k.id === id); if (!q) return null; const money = id === 'costs' ? [['Making the film', all.make], ['Grants and gifts', -all.gifts], ['Put in by investors', all.put]] : id === 'release' ? [['Marketing and distribution', all.release]] : []; const lines = money.filter(([, n]) => n);
  return (
    <View style={{ gap: 16 }}><H say={q.say}>{q.name}</H><T kind="strong" color={q.got > 0 && (id === 'share' || q.got >= q.need) ? c.ok : undefined}>{stepLine(q)}</T>
      {lines.length > 0 && <View>{lines.map(([k, n]) => <Fact key={k} k={k} v={n < 0 ? `${cash(-n)} off` : cash(n)} />)}</View>}
      <Shares x={x} s={all} step={id} />
      {id === 'share' && q.got > 0 && !q.over && <Fact k="Stays with you" v={cash(q.kept)} />}
      <T kind="small">{WHY[id]}</T>
    </View>
  );
}
const WHY = {
  costs: 'Both agreements talk about production costs being earned back before deferred pay. Money an investor put in went into those costs, so it comes back here.',
  first: 'The crew agreement calls this the first money paid after production costs, before anyone else shares in the profit. If there isn\'t enough for everybody, each person gets the same part of what they\'re owed.',
  deferred: 'The crew agreement pays this once production costs are earned back. The actor\'s agreement points to a separate deferred pay agreement, so check that one too. If there isn\'t enough, everybody gets the same part.',
  release: 'The crew agreement takes marketing and distribution costs off before profit is shared.',
  share: 'Ownership and profit shares are counted the same way here, as a percent of what\'s left. Your papers may say something more exact.',
};
function Try({ now, found }) {
  const [n, set] = useState(0); const t = O.split(now, found, n); const got = t.who.map((k) => [k, k.promises.reduce((q, j) => q + j.now, 0)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]); const over = t.steps.at(-1);
  return (
    <View style={{ gap: 16 }}><H say="Type what the film might earn in all, and see where it goes. Nothing here is saved.">Try a number</H>
      <Money label="If the film earns" cents={n} max={O.LIMITS.money} onChange={set} style={F0} />
      {n > 0 && <><Track steps={t.steps} /><View>{t.steps.map((q) => <View key={q.id} style={s.flat}><T style={{ flex: 1 }}>{q.name}</T><T color={q.got && (q.id === 'share' || q.got >= q.need) ? c.ok : undefined}>{q.id === 'share' || q.got >= q.need ? cash(q.got) : `${cash(q.got)} of ${cash(q.need)}`}</T></View>)}</View>
        <View><T kind="strong">Who gets what</T>{got.map(([k, v]) => <View key={k.id} style={s.flat}><T style={{ flex: 1 }}>{k.name}</T><T>{cash(v)}</T></View>)}{over.kept > 0 && <View style={s.flat}><T style={{ flex: 1 }}>Stays with you</T><T>{cash(over.kept)}</T></View>}{!got.length && !over.kept && <T kind="small">It all goes to what the film cost.</T>}</View></>}
    </View>
  );
}

function Report({ x, p, now, id }) {
  const r = now.reports.find((k) => k.id === id); if (!r) return <Gone />; const { type, act, drop } = hands(p, 'reports', id); const today = todayIs(); const paper = () => { p.d.look({ paper: { who: 'outside' } }); x.card.show(null); };
  return (
    <View style={{ gap: 14 }}>
      <Field label="Who it's for" value={r.who} maxLength={O.LIMITS.name} autoFocus={first(r.who)} onChangeText={(who) => type({ who })} style={F0} />
      <Pick label="How often" value={r.every} options={O.EVERY} onChange={(every) => act({ every }, 'changing how often')} style={F0} />
      <DayField label="Next one is due" value={r.next} clearable onChange={(next) => act({ next }, 'changing the day')} style={F0} />
      <T kind="small">{x.has('dates') ? 'It shows on the Dates board and your dashboard as the day comes up.' : 'It shows here as the day comes up.'}</T>
      <Field label="What they want in it" value={r.note} multiline maxLength={600} onChangeText={(note) => type({ note })} style={F0} />
      <View style={s.line}><Btn main onPress={paper}>Make the report</Btn><Btn onPress={() => act(O.SENT(r, today, today), 'saying it\'s sent')}>It&apos;s sent</Btn></View>
      {r.sent.length > 0 && <View><T kind="strong">Sent</T>{r.sent.slice(0, 12).map((k) => <View key={k.id} style={s.flat}><T>{k.on ? day(k.on) : 'No day'}</T></View>)}</View>}
      <Off onPress={() => drop(x, 'taking off a report')}>Take it off</Off>
    </View>
  );
}
const s = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, two: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, half: { flexGrow: 1, flexBasis: 130, minWidth: 0 }, box: { gap: 10, padding: 12, borderRadius: 6, backgroundColor: c.desk, borderWidth: 1, borderColor: c.line },
  item: { gap: 1, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: c.line }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8, paddingHorizontal: 8, marginHorizontal: -8, borderBottomWidth: 1, borderBottomColor: c.soft }, flat: { flexDirection: 'row', gap: 12, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.soft },
});
