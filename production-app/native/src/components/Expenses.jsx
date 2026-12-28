// Expenses: what was spent, who's waiting on an answer, who needs paying back, and where the petty cash is. A tap opens the panel.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { cash, EXPENSE_STATE, expensesLine, FILTERS, floatParts, only, paidWith } from '../lib/money';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { Row } from './MoneyParts';
import { Btn, Choice, ErrorNote, Loading, T } from './ui';

const PART = { spent: [c.shoot, 'spent'], waiting: ['#f2b66a', 'waiting'], back: [c.prep, 'handed back'], left: [c.delivery, 'left'] };
/** One person's petty cash as a bar: what's gone, what's waiting on a yes, what came back and what they still hold. */
export function Float({ b }) {
  const parts = floatParts(b).filter(([, n]) => n > 0);
  return (
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}><T kind="strong" style={{ flex: 1 }}>{b.holderName || 'Unknown'}</T><T kind="strong" color={b.balanceCents < 0 ? c.bad : undefined}>{b.balanceCents < 0 ? `${cash(-b.balanceCents)} over` : `${cash(b.balanceCents)} in hand`}</T></View>
      <View accessible={false} aria-hidden style={{ flexDirection: 'row', gap: 2, height: 10, borderRadius: 3, overflow: 'hidden', backgroundColor: c.desk }}>{parts.map(([k, , w]) => <View key={k} style={{ flexGrow: w, flexBasis: 0, backgroundColor: PART[k][0] }} />)}</View>
      <T kind="small">{cash(b.issuedCents)} handed out{parts.filter(([k]) => k !== 'left').map(([k, n]) => `, ${cash(n)} ${PART[k][1]}`).join('')}</T>
    </View>
  );
}

export default function Expenses({ x }) {
  const { card, work } = x; const [room, setRoom] = useState(0); const [filter, setFilter] = useState('all');
  if (!work.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const d = work.data; const list = only(d.expenses, filter); const roomy = room >= 620; const owed = d.canApprove ? d.expenses.filter((e) => e.status === 'approved' && e.paidWith === 'own_money') : [];
  const line = (e) => {
    const [word, tone] = EXPENSE_STATE[e.status];
    return (
      <Row key={e.id} on={card.open?.id === e.id} onPress={() => card.show({ kind: 'expense', id: e.id })}>
        <View style={{ flex: 1.4, minWidth: 0 }}><T kind="strong" numberOfLines={1}>{e.vendor}</T><T kind="small">{[day(e.spentOn), e.submitterName].filter(Boolean).join(', ')}</T>{!roomy && <Tag tone={tone}>{word}</Tag>}</View>
        {roomy && <View style={{ flex: 1.2, minWidth: 0 }}><T numberOfLines={1}>{e.category}</T><T kind="small" numberOfLines={1}>{paidWith(e)}</T></View>}
        {roomy && <View style={{ width: 100 }}><Tag tone={tone}>{word}</Tag></View>}
        <T kind="strong" style={{ minWidth: 76, textAlign: 'right' }}>{cash(e.amountCents)}</T>
      </Row>
    );
  };
  return (
    <View key="expenses" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 20, maxWidth: 980 }}>
      <View style={{ gap: 4 }}><T kind="title" accessibilityRole="header">Expenses</T><T>{expensesLine(d)}</T></View>
      <Btn main onPress={() => card.show({ kind: 'expense', id: 'new-expense' })}>Add an expense</Btn>
      <ErrorNote error={work.error} />
      {(d.canApprove || d.balances.length > 0) && (
        <View style={{ gap: 14 }}>
          <View style={s.head}><T kind="h2" accessibilityRole="header" style={{ flexGrow: 1 }}>Petty cash</T>{d.canApprove && <Btn small onPress={() => card.show({ kind: 'cash', id: 'cash' })}>Hand out or take back</Btn>}</View>
          {d.balances.length ? <View style={roomy ? { flexDirection: 'row', flexWrap: 'wrap', gap: 24 } : { gap: 18 }}>{d.balances.map((b) => <View key={b.holderKey} style={roomy && { flexGrow: 1, flexBasis: 280, maxWidth: 460 }}><Float b={b} /></View>)}</View> : <T kind="small">No cash handed out yet.</T>}
        </View>
      )}
      {owed.length > 0 && <View style={{ gap: 6 }}><T kind="h2" accessibilityRole="header">To pay back</T><View>{owed.map(line)}</View></View>}
      <View style={{ gap: 8 }}>
        <View style={s.head}><T kind="h2" accessibilityRole="header" style={{ flexGrow: 1 }}>{d.canApprove ? 'Everything spent' : 'What you spent'}</T>{d.expenses.length > 0 && <View style={{ maxWidth: '100%' }}><Choice wrap label="Which expenses" options={FILTERS} value={filter} onChange={setFilter} /></View>}</View>
        <View>{list.map(line)}</View>
        {!list.length && <T>{d.expenses.length ? 'Nothing like that here.' : 'Add the first one, with a link to its receipt.'}</T>}
      </View>
    </View>
  );
}
const s = StyleSheet.create({ head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 } });
