// The Live Budget Report: the plan against what's been spent, category by category, on one scale. Approved hours and expenses move it.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { barOf, budgetLine, cash, scaleOf } from '../lib/money';
import { c } from '../theme';
import { Fold } from './CastParts';
import { Row, SaveSheet } from './MoneyParts';
import { Btn, ErrorNote, Loading, T } from './ui';

/** The outline is the plan, the fill is what's spent, and anything past the plan is red. */
function Bar({ x, scale, height = 14 }) {
  const b = barOf(x, scale); const near = !x.over && x.pctUsed >= 90; const pct = (n) => `${n * 100}%`;
  return (
    <View accessible={false} aria-hidden style={{ height }}>
      {b.plan > 0 && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: pct(b.plan), borderRadius: 3, borderWidth: 1, borderColor: c.faint, backgroundColor: c.desk }} />}
      {b.spent > 0 && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: pct(b.spent), minWidth: 3, borderRadius: 3, backgroundColor: near ? '#f2b66a' : c.delivery }} />}
      {b.over > 0 && <View style={{ position: 'absolute', top: 0, bottom: 0, left: pct(b.plan), width: pct(b.over), minWidth: 3, borderRadius: 3, backgroundColor: c.bad }} />}
    </View>
  );
}
const left = (x) => (!x.plannedCents ? (x.actualCents ? 'Not planned' : '') : x.remainingCents < 0 ? `${cash(-x.remainingCents)} over` : `${cash(x.remainingCents)} left`);

export default function Budget({ x }) {
  const { card, work, isProducer, project } = x; const [room, setRoom] = useState(0);
  if (!isProducer) return <View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">Budget Report</T><T>Only producers see the budget.</T></View>;
  if (!work.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const d = work.data; const scale = scaleOf(d.categories); const roomy = room >= 620; const tone = (y) => (y.remainingCents < 0 ? c.bad : undefined);
  return (
    <View key="budget" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 20, maxWidth: 980 }}>
      <View style={{ gap: 10 }}><View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">Budget Report</T><T color={tone(d.totals)}>{budgetLine(d)}</T></View>{(d.totals.plannedCents > 0 || d.totals.actualCents > 0) && <Bar x={d.totals} scale={Math.max(d.totals.plannedCents, d.totals.actualCents)} height={22} />}</View>
      {d.notes.map((n) => <T key={n} color="#f2b66a">{n}</T>)}<ErrorNote error={work.error} />
      <View style={s.line}><Btn main onPress={() => card.show({ kind: 'line', id: 'new-line' })}>Add a budget line</Btn>{d.categories.length > 0 && <SaveSheet path={`/api/projects/${project.id}/budget.csv`} name="budget.csv">Save as a spreadsheet</SaveSheet>}</View>
      {d.categories.map((k) => (
        <View key={k.category}>
          <View style={{ gap: 6, paddingHorizontal: 8, paddingBottom: 6 }}>
            <View style={s.head}><T kind="h2" accessibilityRole="header" style={{ flexGrow: 1 }}>{k.category}</T><T kind="small" color={tone(k)}>{cash(k.actualCents)}{k.plannedCents ? ` of ${cash(k.plannedCents)}` : ''}{left(k) ? `, ${left(k).toLowerCase()}` : ''}</T></View>
            <Bar x={k} scale={scale} />
          </View>
          {k.lines.map((l) => (
            <Row key={l.id} on={card.open?.id === l.id} onPress={() => card.show({ kind: 'line', id: l.id })}>
              <View style={{ flex: 1, minWidth: 0 }}><T>{l.name}</T>{!roomy && <T kind="small" color={tone(l)}>{cash(l.actualCents)} of {cash(l.plannedCents)}</T>}</View>
              {roomy && <><T kind="small" style={s.num}>{cash(l.plannedCents)} planned</T><T kind="small" style={s.num}>{cash(l.actualCents)} spent</T></>}
              <T kind="small" color={l.remainingCents < 0 ? c.bad : c.fg} style={[s.num, !roomy && { width: 96 }]}>{left(l)}</T>
            </Row>
          ))}
          {k.unassignedCents > 0 && <View style={s.loose}><T color={c.muted} style={{ flex: 1 }}>Not on a budget line</T><T kind="small">{cash(k.unassignedCents)} spent</T></View>}
        </View>
      ))}
      <Fold title="How spending is counted" lead="Approved hours and approved expenses only">
        <View style={{ gap: 8, maxWidth: 640 }}>
          <T>{d.sources.timecards ? 'Approved timecards count as labor. Cast goes under Cast, and crew under their department, unless you point their rate at a budget line.' : 'Timecards are off, so labor isn\'t counted.'}</T>
          <T>{d.sources.expenses ? 'Approved expenses count under the category or budget line they were sent in with.' : 'Expenses are off, so receipts aren\'t counted.'}</T>
          <T>A flat fee counts once, after that person's first approved timecard. Deferred pay isn't cash, so it isn't counted.</T>
        </View>
      </Fold>
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 }, num: { width: 120, textAlign: 'right' }, loose: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44, paddingHorizontal: 8 } });
