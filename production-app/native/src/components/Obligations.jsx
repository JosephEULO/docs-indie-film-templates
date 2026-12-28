// Cash in, cash out, and who is owed (module 'obligations'). What the film earned runs down five steps, in the order the agreements give. The
// app works out who the next dollar belongs to and writes down what was paid. It never moves money.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as O from '../../../web/src/lib/obligations.js';
import { get, PREVIEW, put } from '../lib/api';
import { moneyPaper, owedPaper } from '../lib/binderPapers';
import { todayIs } from '../lib/dates';
import { daysLeft } from '../lib/datesBoard';
import { useAction, useDraft, useLayout } from '../lib/hooks';
import { fileName } from '../lib/marketing';
import { cash } from '../lib/money';
import { makeOwing, standing, stepLine, untilProfit } from '../lib/obligations';
import { pageHtml } from '../lib/paperHtml';
import { short } from '../lib/post';
import { printPage } from '../lib/print';
import { saveFile } from '../lib/saveFile';
import { c, f } from '../theme';
import { DayField, Pick } from './forms';
import { Row, Top } from './Footage';
import { Bar, Failed, H, Trouble } from './Marketing';
import Paper from './Paper';
import { useOpen } from './Plan';
import { Btn, ErrorNote, T } from './ui';

export const owingFor = (x) => (x.kept[`owing:${x.project.id}`] ??= makeOwing(x.project.id, { get, put }));
export const useOwingBeside = (x) => { const p = owingFor(x); return { ...useDraft(p.d), ...p }; };

export default function Obligations({ x }) {
  const p = useOpen(owingFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); if (!p.now || !p.all) return <Failed p={p} />;
  const pad = layout === 'compact' ? 16 : 20; const inner = Math.min(wide, 980) - pad * 2; const s = O.split(p.now, p.all.found); const q = { x, p, now: p.now, found: p.all.found, s, roomy: inner >= 560, today: todayIs() };
  return (
    <View key="money" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 28 }}>
        <View style={{ gap: 10 }}><Bar p={p} /><Trouble p={p} names={O.NAMES} /></View>
        {p.ui.paper ? <OnPaper key={p.ui.paper.who} {...q} start={p.ui.paper} /> : <><Head {...q} /><Order {...q} /><Who {...q} /><In {...q} /><Out {...q} /><Reports {...q} /></>}
      </View></ScrollView>}
    </View>
  );
}

function Head({ now, found, s, roomy }) {
  const cells = [['Came in', s.inAll, s.earned ? `${cash(s.earned)} of it earned by the film` : ''], ['Went out', s.outAll, s.paidOut ? `${cash(s.paidOut)} of it to people who were owed` : ''], ['Should be left', s.bank, 'Check it against your bank']]; const tips = O.headsUp(now, found, s);
  return (
    <View style={{ gap: 14 }}><Top title="Cash in, cash out" say="Write down what comes in and what you pay. The app keeps the order straight. It never moves money." />
      {tips.map(([t, tone]) => <T key={t} color={tone === 'bad' ? c.bad : tone ? '#f2b66a' : c.muted} style={{ maxWidth: 640 }}>{t}</T>)}
      <View style={st.slate}>{cells.map(([k, n, say], i) => <View key={k} style={[st.cell, roomy ? { flex: 1, borderLeftWidth: i ? 1 : 0 } : { width: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10, borderTopWidth: i ? 1 : 0 }]}><T kind="small" style={!roomy && { width: 100 }}>{k}</T><Text maxFontSizeMultiplier={1.3} style={[st.big, n < 0 && { color: c.bad }]}>{cash(n)}</Text>{roomy ? <T kind="small">{say || ' '}</T> : null}</View>)}</View></View>
  );
}

/** The money the film earned, laid along one track. Each step is as long as what it needs, and it fills from the left. */
export function Track({ steps }) {
  const need = steps.filter((q) => q.id !== 'share').reduce((t, q) => t + q.need, 0); const share = steps.at(-1); const all = need + share.got; const w = (n) => (all ? Math.max(n / all, 0.012) : 0.2);
  return <View accessible={false} aria-hidden style={st.track}>{steps.filter((q) => (q.id === 'share' ? true : q.need > 0 || !all)).map((q) => <View key={q.id} style={[st.clip, { flexGrow: q.id === 'share' ? Math.max(w(q.got), 0.1) : w(q.need) }]}><View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${q.id === 'share' ? (q.got ? 100 : 0) : q.need ? (q.got / q.need) * 100 : 0}%`, backgroundColor: q.id === 'share' ? c.ok : c.gold }} /><Text maxFontSizeMultiplier={1} style={[st.num, (q.got > 0) && { color: c.goldInk }]}>{O.STEPS.findIndex((k) => k.id === q.id) + 1}</Text></View>)}</View>;
}
function Order({ x, s, roomy }) {
  const left = untilProfit(s); const lead = !s.earned ? (left ? `The film has to earn ${cash(left)} before there's a profit to share.` : 'Write down what the film cost and what it earns, and this fills in.') : left ? `The film has earned ${cash(s.earned)}. It needs ${cash(left)} more before there's a profit to share.` : `The film has earned ${cash(s.earned)}, and everything it cost is covered.`;
  return (
    <View style={{ gap: 10 }}><H say={lead}>Who gets paid first</H><Track steps={s.steps} />
      <View>{s.steps.map((q, i) => {
        const done = q.id === 'share' ? q.got > 0 : q.need > 0 && q.got >= q.need; const on = x.card.open?.kind === 'step' && x.card.open.id === q.id;
        return (
          <Pressable key={q.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Step ${i + 1}, ${q.name}. ${stepLine(q)}`} onPress={() => x.card.show({ kind: 'step', id: q.id })} style={({ hovered }) => [st.step, hovered && { backgroundColor: c.head }, on && { backgroundColor: c.goldWash }]}>
            <Text maxFontSizeMultiplier={1.2} style={[st.n, done && { color: q.id === 'share' ? c.ok : c.gold }]}>{i + 1}</Text>
            <View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{q.name}</T>{roomy ? <T kind="small">{q.say}</T> : <T kind="small" color={done ? c.ok : c.fg}>{stepLine(q)}</T>}</View>
            {roomy ? <T style={{ width: 170, textAlign: 'right' }} color={done ? c.ok : q.need || q.got ? c.fg : c.muted}>{stepLine(q)}</T> : null}
          </Pressable>);
      })}</View>
      <View style={st.line}><Btn small onPress={() => x.card.show({ kind: 'try', id: 'try' })}>Try a number</Btn></View>
      <T kind="small" style={{ maxWidth: 640 }}>The order comes from the words of your agreements. It&apos;s a guide. What each person signed decides, so check with a lawyer before you pay out real money.</T>
    </View>
  );
}
function Who({ x, s, roomy }) {
  const list = [...s.who].sort((a, b) => b.owed - a.owed || Number(b.counts) - Number(a.counts)); const lost = s.who.length ? null : 'Nobody has been promised deferred pay, a share or anything else yet. When a deal memo goes out with one of those in it, they show up here.';
  return (
    <View><H say={s.owed ? `${cash(s.owed)} is owed right now, going by what's written down.` : lost ?? 'Nobody is owed anything yet, going by what\'s written down.'}>Who&apos;s owed</H>
      {list.map((p) => <Row key={p.id} x={x} roomy={roomy} open={{ kind: 'who', id: p.id }} title={p.name} say={[p.job, p.promises.map((q) => O.promiseWord(q, cash)).join(', ')].filter(Boolean).join('. ')} more={p.paid ? `Paid ${cash(p.paid)} so far` : ''} tag={standing(p)} />)}
    </View>
  );
}
const newest = (l) => [...l].sort((a, b) => ((a.on || '9') < (b.on || '9') ? 1 : -1));
function Lines({ x, list, roomy, kind, row, first }) {
  const [all, setAll] = useState(false); const seen = all ? list : list.slice(0, 6);
  return <View>{first}{seen.map((m) => { const r = row(m); return <Row key={m.id} x={x} roomy={roomy} open={{ kind, id: m.id }} title={r.title} say={r.say} more={cash(m.cents)} tag={r.tag} />; })}{list.length > 6 && <Btn small quiet style={{ alignSelf: 'flex-start', marginLeft: -12 }} onPress={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</Btn>}</View>;
}
const adder = ({ x, p }, part, kind, say, more) => () => { const one = O.blank(part, { on: todayIs(), ...more }); p.act({ [part]: [...p.d.get().now[part], one] }, say); x.card.show({ kind, id: one.id }); };
function In(q) {
  const { now } = q; const row = (m) => ({ title: m.who || 'Somebody without a name', say: [O.word(O.FROM, m.from), m.on && short(m.on)].filter(Boolean).join(', '), tag: O.earned(m) ? null : [m.from === 'invested' ? 'Goes back to them' : 'Doesn\'t go back', ''] });
  return <View><H say="What distributors, screenings and prizes paid, and what anybody put in.">Money in</H><Lines {...q} list={newest(now.came)} kind="in" row={row} /><View style={[st.line, { marginTop: 10 }]}><Btn main={!now.came.length} disabled={now.came.length >= O.LIMITS.came} onPress={adder(q, 'came', 'in', 'adding money in', { from: 'deal' })}>Add money in</Btn></View></View>;
}
function Out(q) {
  const { x, now, found } = q; const row = (m) => ({ title: m.what || m.who || 'Something without a name', say: [m.what && m.who, O.word(O.FOR, m.for), m.on && short(m.on)].filter(Boolean).join(', '), tag: null }); const sp = found.spent;
  const first = sp ? <Pressable accessibilityRole="button" onPress={() => x.go(x.has('expenses') ? 'expenses' : 'pay')} style={({ hovered }) => [st.auto, hovered && { backgroundColor: c.head }]}><View style={{ flex: 1 }}><T kind="strong">Expenses and Timecards</T><T kind="small">Approved so far. It counts by itself, so don&apos;t type it again.{found.back ? ` ${cash(found.back)} still has to be paid back to people who used their own money.` : ''}</T></View><T>{cash(sp.make + sp.release)}</T></Pressable> : null;
  return <View><H say={sp ? 'Anything you paid for that isn\'t in Expenses or Timecards.' : 'Everything the film cost you.'}>Money out</H><Lines {...q} list={newest(now.went)} kind="out" row={row} first={first} /><View style={[st.line, { marginTop: 10 }]}><Btn disabled={now.went.length >= O.LIMITS.went} onPress={adder(q, 'went', 'out', 'adding money out')}>Add money out</Btn></View></View>;
}
function Reports({ x, p, now, roomy, today }) {
  const list = [...now.reports].sort((a, b) => ((a.next || '9') < (b.next || '9') ? -1 : 1)); const add = () => { const one = O.blank('reports'); p.act({ reports: [...now.reports, one] }, 'adding a report'); x.card.show({ kind: 'report', id: one.id }); };
  return (
    <View><H say="Investors and distributors often want to see the numbers every few months. Write down who you promised, and it reminds you.">Reports</H>
      {list.map((r) => { const n = r.next ? daysLeft(r.next, today) : null; return <Row key={r.id} x={x} roomy={roomy} open={{ kind: 'report', id: r.id }} title={r.who || 'Somebody without a name'} say={O.word(O.EVERY, r.every)} more={r.sent.length ? `Last sent ${short(r.sent[0].on)}` : ''} tag={n === null ? (r.sent.length ? ['Sent', 'ok'] : ['No day yet', '']) : [n < 0 ? `Was due ${short(r.next)}` : n === 0 ? 'Due today' : `Due ${short(r.next)}`, n < 0 ? 'bad' : n <= 14 ? 'warn' : '']} />; })}
      <View style={[st.line, { marginTop: 10 }]}><Btn onPress={() => p.d.look({ paper: { who: 'all' } })}>Make a report</Btn><Btn quiet disabled={now.reports.length >= O.LIMITS.reports} onPress={add}>Promise somebody a report</Btn></View>
    </View>
  );
}

/** The report as a page to print or send. Who it's for decides what's on it. */
function OnPaper({ x, p, now, found, s, roomy, start }) {
  const [who, setWho] = useState(start.who); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const a = useAction(); const [said, say] = useState(''); const ctx = { project: x.project, studio: x.studio, today: todayIs() }; const one = s.who.find((q) => q.id === who);
  const blocks = one ? owedPaper(ctx, now, found, one.id, { from, to }) : moneyPaper(ctx, now, found, { from, to, outside: who === 'outside' }); const name = fileName(x.project.title, one ? `statement for ${one.name}` : 'cash in and out');
  const print = () => (PREVIEW ? say('In the real app, this opens the print window, where you can also save a PDF.') : a.run(() => printPage(pageHtml(name, blocks)))); const save = () => (PREVIEW ? say('In the real app, this saves a file you can open in Excel or Sheets.') : a.run(async () => say(await saveFile(`${name}.csv`, O.ledger(now, found)))));
  return (
    <View style={{ gap: 14, maxWidth: 820 }}>
      <View style={[st.line, { justifyContent: 'space-between' }]}><Btn small quiet style={{ marginLeft: -12 }} onPress={() => p.d.look({ paper: null })}>Back to the money</Btn><View style={st.line}>{who === 'all' && <Btn small onPress={save}>Save every line</Btn>}<Btn small main onPress={print}>Print or save as PDF</Btn></View></View>
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
      <View style={st.line}><Pick label="Who it's for" value={who} options={[['all', 'You and your producers'], ['outside', 'An investor or distributor'], ...s.who.map((q) => [q.id, q.name])]} onChange={setWho} style={{ marginTop: 0, flexGrow: 1, flexBasis: roomy ? 240 : '100%' }} /><DayField label="From" value={from} clearable onChange={setFrom} style={{ marginTop: 0, flexGrow: 1, flexBasis: 130 }} /><DayField label="To" value={to} clearable onChange={setTo} style={{ marginTop: 0, flexGrow: 1, flexBasis: 130 }} /></View>
      <T kind="small">{one ? 'Only their own promises and payments are on it.' : who === 'outside' ? 'It leaves out what each person is paid.' : 'It has everybody\'s pay on it, so keep it among your producers.'}</T>
      <Paper label={name} blocks={blocks} />
    </View>
  );
}
const st = StyleSheet.create({
  slate: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, overflow: 'hidden' }, cell: { paddingHorizontal: 14, paddingVertical: 11, gap: 1, borderColor: c.line, minWidth: 0 }, big: { fontFamily: f.display, fontSize: 25, lineHeight: 31, color: c.fg },
  track: { height: 34, flexDirection: 'row', gap: 2, borderRadius: 4, overflow: 'hidden', backgroundColor: c.desk }, clip: { flexShrink: 1, flexBasis: 0, minWidth: 16, backgroundColor: c.raised, justifyContent: 'center' }, num: { fontFamily: f.mid, fontSize: 12.5, color: c.muted, paddingLeft: 6 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 9, paddingHorizontal: 8, marginHorizontal: -8, borderBottomWidth: 1, borderBottomColor: c.soft }, n: { fontFamily: f.display, fontSize: 21, lineHeight: 27, width: 18, color: c.faint },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, auto: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.soft },
});
