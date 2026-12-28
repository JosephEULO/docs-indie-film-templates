// The panel beside the two budgets: one line with its full price and its answer for the B budget, or what the film asks for that isn't on
// the budget yet.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as B from '../../../web/src/lib/twoBudgets.js';
import { answersFor, countIn, nextOpen, priceBox, priceIn, timesIn } from '../lib/budgets';
import { cash } from '../lib/money';
import { c } from '../theme';
import { useBudgetsBeside } from './Budgets';
import { Pick } from './forms';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, Field, Loading, T, Toggle } from './ui';

export const budgetsTitle = (o) => (o.kind === 'fill' ? 'From the film' : 'Budget line');
export default function BudgetsCard({ x, open }) {
  const p = useBudgetsBeside(x); if (!p.now || !p.all) return <Loading />; if (open.kind === 'fill') return <Fill x={x} p={p} />;
  const l = p.now.lines.find((y) => y.id === open.id); return l ? <Line key={l.id} x={x} p={p} l={l} /> : <T>That line isn't on the budget any more.</T>;
}

/** A box for a number. What's typed stays as it was typed, and only a number that makes sense is kept. */
function Num({ label, start, read, onRead, hint, style, ...q }) {
  const [v, set] = useState(start); const bad = read(v) === undefined;
  return <Field label={label} value={v} keyboardType="decimal-pad" onChangeText={(t) => { set(t); const n = read(t); if (n !== undefined) onRead(n); }} hint={bad ? 'Type a number.' : hint} style={[{ marginTop: 0 }, style]} {...q} />;
}

function Line({ x, p, l }) {
  const { shoot, list } = p.all; const [again, setAgain] = useState(0); const type = (more) => p.d.change((n) => B.setLine(n, l.id, more)); const set = (more, say) => p.act(B.setLine(p.d.get().now, l.id, more), say); const { a, b } = B.amounts(l, shoot); const work = B.isWork(l); const could = B.couldCover(l, list); const next = nextOpen(p.now, l.id); const auto = B.followed(l, shoot);
  const unit = l.unit === 'day' ? 'days' : 'weeks'; const from = l.unit === 'day' && shoot.by[l.from] !== undefined ? 'their days on the schedule' : 'the shoot'; const each = l.unit === 'flat' ? '' : ` ${B.UNITS[l.unit]}`;
  return (
    <View style={{ gap: 18 }}>
      <View><Field label="What it's for" value={l.name} maxLength={B.LIMITS.name} placeholder="Camera package" onChangeText={(name) => type({ name })} style={{ marginTop: 0 }} /><Pick label="Category" value={l.cat} options={B.CATEGORIES.map((k) => [k, k])} onChange={(cat) => set({ cat }, 'changing the category')} /></View>
      <View style={s.part}>
        <T kind="strong">At full price</T><T kind="small">What you'd pay if you knew nobody and owned nothing.</T>
        <Choice label="How it's paid" options={[['flat', 'Once'], ['day', 'By the day'], ['week', 'By the week']]} value={l.unit} onChange={(u) => set({ unit: u, times: null }, 'changing how it\'s paid')} />
        <Num label={`Price${each} ($)`} start={priceBox(l.rate)} read={priceIn} onRead={(rate) => type({ rate })} placeholder="250" />
        <View key={`${l.unit}${again}`} style={{ flexDirection: 'row', gap: 10 }}><Num label={work ? 'How many people' : 'How many'} start={String(l.count)} read={countIn} onRead={(count) => type({ count })} style={{ flex: 1 }} />{l.unit !== 'flat' && <Num label={l.unit === 'day' ? 'Days' : 'Weeks'} start={l.times === null ? '' : String(l.times)} placeholder={String(auto)} read={timesIn} onRead={(times) => type({ times })} style={{ flex: 1 }} />}</View>
        {l.unit !== 'flat' && (l.times === null ? <T kind="small">{auto} {auto === 1 ? unit.slice(0, -1) : unit}, following {from}. Type a number for prep days or anything else.</T> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { set({ times: null }, 'following the schedule'); setAgain(again + 1); }}>Follow {from} again ({auto})</Btn>)}
        {l.rate !== null && <T kind="h2">{cash(a)}</T>}
      </View>
      <View style={s.part}>
        <T kind="strong">For the B budget</T>
        <Chips>{answersFor(l).map(([v, word]) => <Chip key={v} on={l.b === v} onPress={() => set({ b: l.b === v ? '' : v }, 'changing the answer')}>{word}</Chip>)}</Chips>
        {l.b === '' && <T kind="small">{could.length ? (work ? `${could[0].name} does this on your list.` : `You've got ${could[0].name} on your list.`) : l.rate === 0 ? 'It costs nothing, so there\'s nothing to answer.' : 'Not answered yet, so it counts at full price.'}</T>}
        {l.b === 'price' && <Num label={`${work ? 'What they\'ll do it for' : 'What you\'ll pay'}${each} ($)`} start={priceBox(l.ours)} read={priceIn} onRead={(ours) => type({ ours })} placeholder="100" />}
        {l.b === 'have' && <Field label={work ? 'Who\'s doing it' : 'What covers it'} value={l.have} maxLength={160} placeholder={work ? 'A name' : 'What you have, or who\'s lending it'} onChangeText={(have) => type({ have })} style={{ marginTop: 0 }} />}
        {(l.b === '' || l.b === 'have') && could.length > 0 && <Chips>{could.map((o) => { const name = o.whose ? `${o.name}, ${o.whose}` : o.name; return <Chip key={o.id} on={l.have === name} onPress={() => set({ b: 'have', have: name }, 'using what you\'ve got')}>{name}</Chip>; })}</Chips>}
        {l.b === 'have' && work && <T kind="small">Deferred pay, a trade, or you doing the job yourself. It still has to be in their deal memo, and this line isn't an agreement.</T>}
        {!B.isOpen(l) && l.rate !== null && <T kind="h2" color={c.gold}>{cash(b)}</T>}
      </View>
      <Field label="Note" value={l.note} maxLength={B.LIMITS.note} multiline placeholder="Where the price came from" onChangeText={(note) => type({ note })} style={{ marginTop: 0 }} />
      <View style={{ gap: 6 }}>{next && <Btn main onPress={() => x.card.show({ kind: 'line', id: next.id })}>Next one that needs something</Btn>}
        <Btn small quiet style={{ marginLeft: -12 }} onPress={() => { p.act(B.dropLine(p.d.get().now, l.id), `taking off ${l.name || 'a line'}`); x.card.show(null); }}>Take it off the budget</Btn></View>
    </View>
  );
}

function Fill({ x, p }) {
  const { now, all } = p; const groups = B.offersOf({ scenes: all.scenes, shoot: all.shoot, now }); const started = now.lines.length > 0; const [off, setOff] = useState(() => new Set(started ? groups.filter((g) => !B.FROM_SCRIPT.includes(g.id)).map((g) => g.id) : [])); const lines = groups.filter((g) => !off.has(g.id)).flatMap((g) => g.lines);
  if (!groups.length) return <T>Everything the film asks for is on the budget already. Tag something new in the breakdown and it's offered here.</T>;
  const flip = (id) => { const n = new Set(off); if (n.has(id)) n.delete(id); else n.add(id); setOff(n); };
  return (
    <View style={{ gap: 16 }}>
      <T>{started ? 'What the film asks for that isn\'t on the budget.' : 'Pick what to put on the budget. Each one comes in without a price, for you to fill in.'}</T>
      {groups.map((g) => <View key={g.id} style={s.group}><View style={{ flex: 1, gap: 2 }}><T kind="strong">{g.label}, {g.lines.length}</T><T kind="small">{g.lines.map((l) => (l.count > 1 ? `${l.name} (${l.count})` : l.name)).join(', ')}</T></View><Toggle label={g.label} on={!off.has(g.id)} onChange={() => flip(g.id)} /></View>)}
      <Btn main disabled={!lines.length} onPress={() => { p.act({ lines: [...now.lines, ...B.answered(lines, all.list)] }, 'adding lines'); x.card.show(null); }}>Add {lines.length === 1 ? '1 line' : `${lines.length} lines`}</Btn>
      {started && lines.length > 0 && <View style={{ gap: 2 }}><Btn small quiet style={{ marginLeft: -12 }} onPress={() => { p.act({ skipped: [...now.skipped, ...lines.map((l) => ({ id: l.from }))] }, 'leaving them out'); x.card.show(null); }}>Leave {lines.length === 1 ? 'it' : 'these'} out</Btn><T kind="small">{lines.length === 1 ? 'It' : 'They'} won't be offered again.</T></View>}
    </View>
  );
}
const s = StyleSheet.create({ part: { gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line }, group: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.soft } });
