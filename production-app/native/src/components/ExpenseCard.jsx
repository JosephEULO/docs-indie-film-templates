// The panel beside Expenses: a receipt to look over, one to send in or fix, or petty cash to hand out and take back. The same form is on
// each person's own page.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { patch, post } from '../lib/api';
import { todayIs } from '../lib/dates';
import { useAction } from '../lib/hooks';
import { cash, EXPENSE_STATE, expenseBody, expenseDraft, expenseNeeds, PAID_WITH, paidWith } from '../lib/money';
import { useKept } from '../lib/project';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { OpenLink } from './Cot';
import { Check, DayField, Pick } from './forms';
import { SendBack } from './MoneyParts';
import { Btn, Choice, ErrorNote, Fact, Field, Loading, T } from './ui';

export const expenseTitle = (o) => (o.kind === 'cash' ? 'Petty cash' : o.id === 'new-expense' ? 'New expense' : 'Expense');
export default function ExpenseCard({ x, open }) {
  const d = x.work.data; if (!d) return <Loading />;
  if (open.kind === 'cash') return <Cash x={x} d={d} who={open.who} />;
  const e = d.expenses.find((z) => z.id === open.id); if (!e && open.id !== 'new-expense') return x.work.loading ? <Loading /> : <T>That isn't here any more.</T>;
  return e ? <One x={x} d={d} e={e} /> : <Edit x={x} d={d} />;
}
const canFix = (e) => e.mine && !e.personId && ['submitted', 'rejected'].includes(e.status);

export function ExpenseFacts({ e, line }) {
  const [word, tone] = EXPENSE_STATE[e.status];
  return (
    <View style={{ gap: 10 }}>
      <View><T kind="title">{cash(e.amountCents)}</T><T kind="strong">{e.vendor}</T></View>
      <View style={{ gap: 4 }}><Tag tone={tone}>{word}</Tag>{e.status === 'rejected' && e.rejectReason ? <T>"{e.rejectReason}"</T> : null}</View>
      <View><Fact k="Spent on" v={day(e.spentOn)} /><Fact k="Paid with" v={paidWith(e)} /><Fact k="Sent in by" v={e.submitterName} /><Fact k="Category" v={e.category} /><Fact k="Budget line" v={line} /><Fact k="What for" v={e.description} /><Fact k="Tags" v={e.tags.join(', ')} /><Fact k="No receipt" v={e.receiptUrl ? '' : e.noReceiptReason} /></View>
      <OpenLink link={e.receiptUrl}>Open the receipt</OpenLink>
    </View>
  );
}
function One({ x, d, e }) {
  const a = useAction(); const [fix, setFix] = useState(false); const act = (path, body) => a.run(async () => { await post(`/api/expenses/${e.id}/${path}`, body); x.changed(); });
  if (fix) return <Edit x={x} d={d} e={e} onDone={() => setFix(false)} />;
  return (
    <View style={{ gap: 16 }}>
      <ExpenseFacts e={e} line={d.lines.find((l) => l.id === e.budgetLineId)?.name} /><ErrorNote error={a.error} />
      {d.canApprove && e.status === 'submitted' && <View style={s.line}><Btn main disabled={a.busy} onPress={() => act('approve')}>Approve</Btn><SendBack busy={a.busy} onSend={(reason) => act('reject', { reason })} /></View>}
      {d.canApprove && e.status === 'approved' && e.paidWith === 'own_money' && <View style={{ gap: 6 }}><Btn main disabled={a.busy} onPress={() => act('reimbursed')}>Mark as paid back</Btn><T kind="small">Do this once {e.submitterName} has the money. The app doesn't send it.</T></View>}
      {canFix(e) && <Btn onPress={() => setFix(true)}>{e.status === 'rejected' ? 'Fix it and send it again' : 'Change it'}</Btn>}
    </View>
  );
}
function Edit({ x, d, e, onDone }) {
  const { project, card, changed } = x; const [v, set, clear] = useKept(x, `expense:${e?.id ?? project.id}`, null);
  const mine = d.balances.some((b) => b.holderKey === d.me); const start = { paidWith: mine ? 'petty_cash' : 'company_card', holder: d.canApprove && mine ? d.me : '' };
  return <ExpenseForm f={v ?? expenseDraft(e, start)} set={set} categories={d.categories} lines={d.lines} holders={d.canApprove ? d.holders : null} back={e?.status === 'rejected' ? e.rejectReason : ''} fixing={Boolean(e)} onCancel={onDone && (() => { clear(); onDone(); })}
    onSend={async (body) => { if (e) await patch(`/api/expenses/${e.id}`, body); else { const o = await post(`/api/projects/${project.id}/expenses`, body); card.show({ kind: 'expense', id: o.id }); } clear(); changed(); onDone?.(); }} />;
}

/** `holders` is the list to pick from when someone may spend from anybody's petty cash; without it, petty cash is always their own. */
export function ExpenseForm({ f, set, categories, lines = [], holders, back, fixing, onSend, onCancel }) {
  const a = useAction(); const put1 = (n) => set({ ...f, ...n }); const box = (k, label, q) => <Field label={label} value={f[k]} onChangeText={(t) => put1({ [k]: t })} {...q} />; const needs = expenseNeeds(f, Boolean(holders));
  return (
    <View>
      {back ? <View style={{ gap: 4, marginBottom: 4 }}><Tag tone="bad">Sent back</Tag><T>"{back}"</T></View> : null}
      <View style={s.two}>{box('amount', 'Amount ($)', { keyboardType: 'decimal-pad', placeholder: '0.00', style: s.half })}<DayField label="Spent on" value={f.spentOn} onChange={(spentOn) => put1({ spentOn })} style={s.half} /></View>
      {box('vendor', 'Where', { maxLength: 160, placeholder: 'The store or vendor' })}
      <View style={{ marginTop: 12, gap: 5 }}><T kind="small">Paid with</T><Choice wrap label="Paid with" options={PAID_WITH} value={f.paidWith} onChange={(p) => put1({ paidWith: p })} /></View>
      {f.paidWith === 'petty_cash' && (holders ? <Pick label="Whose petty cash" value={f.holder} options={holders.map((h) => [h.key, h.name])} onChange={(holder) => put1({ holder })} /> : <T kind="small" style={{ marginTop: 6 }}>It comes out of the petty cash you're holding.</T>)}
      {f.paidWith === 'own_money' && <T kind="small" style={{ marginTop: 6 }}>Once it's approved, it's on the list to pay back.</T>}
      {lines.length > 0 && <Pick label="Budget line" value={f.budgetLineId} options={[['', 'No line, just a category'], ...lines.map((l) => [l.id, `${l.name} (${l.category})`])]} onChange={(id) => put1({ budgetLineId: id, ...(id ? { category: lines.find((l) => l.id === id).category } : {}) })} />}
      {!f.budgetLineId && <Pick label="Category" value={f.category} options={categories.map((k) => [k, k])} onChange={(category) => put1({ category })} />}
      {!f.noReceipt && box('receiptUrl', 'Link to the receipt', { maxLength: 1000, placeholder: 'https://', autoCapitalize: 'none', autoCorrect: false, keyboardType: 'url', hint: 'A photo or PDF in your cloud storage.' })}
      <View style={{ marginTop: 6 }}><Check label="I don't have a receipt" on={f.noReceipt} onChange={(noReceipt) => put1({ noReceipt })} /></View>
      {f.noReceipt && box('noReceiptReason', 'Why not', { maxLength: 300, placeholder: 'Parking meter', style: { marginTop: 4 } })}
      {box('description', 'What for', { maxLength: 500 })}{box('tags', 'Tags', { maxLength: 200, placeholder: 'meals, day 1', hint: 'Separate them with commas.', autoCapitalize: 'none' })}
      <ErrorNote error={a.error} />
      <View style={[s.line, { marginTop: 14 }]}><Btn main disabled={a.busy || Boolean(needs)} onPress={() => a.run(() => onSend(expenseBody(f)))}>{fixing ? 'Send it again' : 'Send for approval'}</Btn>{onCancel && <Btn quiet onPress={onCancel}>Cancel</Btn>}</View>
      {needs ? <T kind="small" style={{ marginTop: 6 }}>Still to add: {needs}.</T> : null}
    </View>
  );
}

function Cash({ x, d, who = '' }) {
  const { project, changed } = x; const a = useAction(); const [said, say] = useState(''); const [f, setF] = useState({ holder: who, kind: 'issue', amount: '', note: '', date: todayIs() }); const put1 = (n) => { say(''); setF({ ...f, ...n }); };
  const has = d.balances.find((b) => b.holderKey === f.holder); const name = d.holders.find((h) => h.key === f.holder)?.name;
  const save = () => a.run(async () => { await post(`/api/projects/${project.id}/petty-cash`, f); say(f.kind === 'issue' ? `Written down: ${name} got $${f.amount}.` : `Written down: ${name} gave back $${f.amount}.`); setF({ ...f, amount: '', note: '' }); changed(); });
  return (
    <View>
      <Choice label="What happened" options={[['issue', 'Handed out'], ['return', 'Handed back']]} value={f.kind} onChange={(kind) => put1({ kind })} />
      <Pick label="Who" value={f.holder} options={d.holders.map((h) => [h.key, h.name])} onChange={(holder) => put1({ holder })} />
      {has && <T kind="small" style={{ marginTop: 4 }}>Holding {cash(has.balanceCents)} now.</T>}
      <View style={s.two}><Field label="Amount ($)" keyboardType="decimal-pad" placeholder="200.00" value={f.amount} onChangeText={(amount) => put1({ amount })} style={s.half} /><DayField label="Day" value={f.date} onChange={(date) => put1({ date })} style={s.half} /></View>
      <Field label="Note" maxLength={300} placeholder="Art department float" value={f.note} onChangeText={(note) => put1({ note })} />
      <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>{said}</T> : null}
      <Btn main style={{ marginTop: 14 }} disabled={a.busy || !f.holder || !f.amount.trim()} onPress={save}>Write it down</Btn>
      <T kind="small" style={{ marginTop: 6 }}>This is a record of cash that already changed hands. The app doesn't move money.</T>
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 140 } });
