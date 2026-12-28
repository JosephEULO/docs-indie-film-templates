// Someone's own pay on their page: the rate to accept, the days they worked and what they spent. Only they and the producers see it, and
// it draws nothing while the project has rates, timecards and expenses switched off.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { del, patch, post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { axisOf, CARD_STATE, cash, dayLine, EXPENSE_STATE, expenseDraft, hoursDraft, hoursNow, hoursOf, hrs, kitLine, payForDay, rateDates, rateLine } from '../lib/money';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { Ask, useAddon } from './DayExtras';
import { ExpenseForm } from './ExpenseCard';
import { Float } from './Expenses';
import { Check, DayField, TimeField } from './forms';
import { Clips, HoursKey, Marks } from './MoneyParts';
import { Btn, ErrorNote, Fact, Field, T } from './ui';

const Part = ({ title, children }) => <View style={s.panel}><T kind="h2" accessibilityRole="header">{title}</T>{children}</View>;
export default function MyPay({ id, title }) {
  const r = useAddon(`/api/me/work/${id}/pay`, [id]); const d = r.data; if (r.error) return <ErrorNote error={r.error} />; if (!d) return null;
  const x = { id, d, reload: r.reload };
  return <>{d.modules.rates && <Rate {...x} title={title} />}{d.modules.timecards && <Hours {...x} />}{d.modules.expenses && <Spent {...x} />}</>;
}

function Rate({ id, d: { rate: r }, reload, title }) {
  const a = useAction();
  if (!r) return <Part title="Your rate"><T>The producer hasn't added your rate yet. You'll see it here when they do.</T></Part>;
  return (
    <Part title="Your rate">
      <View><Fact k="Rate" v={rateLine(r)} /><Fact k="Kit or gear" v={kitLine(r)} /><Fact k="Dates" v={rateDates(r)} /><Fact k="Note" v={r.note} /></View>
      {r.accepted ? <Tag tone="ok">You accepted it{r.acceptedAt ? ` ${day(r.acceptedAt)}` : ''}</Tag> : <><T>Look it over. If something's off, talk to your producer before you accept.</T><Btn main disabled={a.busy} onPress={() => a.run(async () => { await post(`/api/me/work/${id}/rate/accept`, { version: r.version }); reload(); })}>Accept this rate</Btn></>}
      <ErrorNote error={a.error} /><T kind="small">This goes with your deal memo for {title} as an attachment. Your agreement's wording doesn't change.</T>
    </Part>
  );
}

function Hours({ id, d, reload }) {
  const [open, setOpen] = useState(null); const [sure, setSure] = useState(''); const a = useAction(); const cards = d.timecards ?? []; const axis = axisOf(cards); const pays = d.modules.rates && d.rate;
  if (!d.signed) return <Part title="Your timecards"><T>You can enter your hours once your agreement is signed.</T></Part>;
  return (
    <Part title="Your timecards">
      {open === 'new' ? <DayForm id={id} d={d} onDone={() => { setOpen(null); reload(); }} onCancel={() => setOpen(null)} /> : <Btn main onPress={() => setOpen('new')}>Add a day</Btn>}
      {cards.length > 0 && <><HoursKey /><Marks axis={axis} /></>}
      {cards.map((k) => {
        const [word, tone] = CARD_STATE[k.status]; const locked = !['draft', 'submitted', 'rejected'].includes(k.status);
        if (open === k.id) return <View key={k.id} style={s.item}><DayForm id={id} d={d} card={k} onDone={() => { setOpen(null); reload(); }} onCancel={() => setOpen(null)} /></View>;
        return (
          <View key={k.id} style={s.item}>
            <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><T kind="strong">{day(k.workDate)}</T><Tag tone={tone}>{word}</Tag></View>{pays && k.pay ? <T kind="strong">{cash(k.pay.grossCents)}</T> : null}</View>
            <Clips card={k} axis={axis} /><T kind="small">{dayLine(k)}</T>{k.status === 'rejected' && k.rejectReason ? <T>"{k.rejectReason}"</T> : null}
            {!locked && (sure === k.id ? <Ask title="Delete this day?" yes="Delete it" no="Keep it" busy={a.busy} onNo={() => setSure('')} onYes={() => a.run(async () => { await del(`/api/me/work/${id}/timecards/${k.id}`); setSure(''); reload(); })} /> : <View style={s.line}><Btn small onPress={() => setOpen(k.id)}>{k.status === 'rejected' ? 'Fix it' : 'Change it'}</Btn>{k.status !== 'submitted' && <Btn small quiet onPress={() => setSure(k.id)}>Delete</Btn>}</View>)}
          </View>
        );
      })}
      <ErrorNote error={a.error} /><T kind="small">Time and a half starts after {hrs(d.rules.ot1AfterMin)} of work in a day, and double time after {hrs(d.rules.ot2AfterMin)}.{pays ? ' Pay here is an estimate before taxes. The production\'s payroll has the final figures.' : ''}</T>
    </Part>
  );
}
function DayForm({ id, d, card, onDone, onCancel }) {
  const [f, setF] = useState(() => hoursDraft(card)); const a = useAction(); const put1 = (n) => setF({ ...f, ...n }); const now = hoursNow(f, d.rules); const pay = now?.calc && d.modules.rates && d.rate ? payForDay(now.calc, d.rate, d.rules, f.kitUsed) : null; const axis = now?.card && axisOf([now.card]);
  const at = (k, label, q) => <TimeField label={label} value={f[k]} onChange={(v) => put1({ [k]: v })} near={k === 'call' ? undefined : f.call ?? undefined} clearable style={s.half} {...q} />;
  const send = (submit) => a.run(async () => { const body = { workDate: f.workDate, ...hoursOf(f), kitUsed: f.kitUsed, note: f.note, submit }; if (card) await patch(`/api/me/work/${id}/timecards/${card.id}`, body); else await post(`/api/me/work/${id}/timecards`, body); onDone(); });
  return (
    <View>
      {card?.status === 'rejected' && card.rejectReason ? <View style={{ gap: 4 }}><Tag tone="bad">Sent back</Tag><T>"{card.rejectReason}"</T></View> : null}
      <DayField label="Day worked" value={f.workDate} onChange={(workDate) => put1({ workDate })} />
      <View style={s.two}>{at('call', 'Call')}{at('wrap', 'Wrap')}</View><View style={s.two}>{at('meal1Out', 'Meal started')}{at('meal1In', 'Back from meal')}</View>
      {f.second && <View style={s.two}>{at('meal2Out', 'Second meal started')}{at('meal2In', 'Back from second meal')}</View>}
      <View style={{ marginTop: 8 }}><Check label="There was a second meal" on={f.second} onChange={(second) => put1({ second })} /><Check label="I used my own kit or gear" on={f.kitUsed} onChange={(kitUsed) => put1({ kitUsed })} /></View>
      <Field label="Note" maxLength={300} value={f.note} onChangeText={(note) => put1({ note })} style={{ marginTop: 4 }} />
      {now?.error ? <T color="#f2b66a" style={{ marginTop: 12 }}>{now.error}</T> : null}
      {now?.card && <View style={{ gap: 5, marginTop: 14 }}><Marks axis={axis} /><Clips card={now.card} axis={axis} height={26} /><T>{dayLine(now.card)}</T>{pay && <T kind="strong">About {cash(pay.grossCents)} before taxes</T>}{pay?.notes?.length ? <T kind="small">{pay.notes.join('. ')}.</T> : null}</View>}
      <ErrorNote error={a.error} />
      <View style={[s.line, { marginTop: 14 }]}><Btn main disabled={a.busy || !now?.card} onPress={() => send(true)}>Send for approval</Btn>{card?.status !== 'submitted' && <Btn disabled={a.busy || !now?.card} onPress={() => send(false)}>Save for later</Btn>}<Btn quiet onPress={onCancel}>Cancel</Btn></View>
    </View>
  );
}

function Spent({ id, d, reload }) {
  const [open, setOpen] = useState(null); const [f, setF] = useState(null); const list = d.expenses ?? [];
  if (!d.signed) return <Part title="Your expenses"><T>You can send in expenses once your agreement is signed.</T></Part>;
  const begin = (e) => { setF(expenseDraft(e, { paidWith: d.pettyCash ? 'petty_cash' : 'own_money' })); setOpen(e?.id ?? 'new'); };
  const form = (e) => <ExpenseForm f={f} set={setF} categories={d.categories} back={e?.status === 'rejected' ? e.rejectReason : ''} fixing={Boolean(e)} onCancel={() => setOpen(null)} onSend={async (body) => { if (e) await patch(`/api/me/work/${id}/expenses/${e.id}`, body); else await post(`/api/me/work/${id}/expenses`, body); setOpen(null); reload(); }} />;
  return (
    <Part title="Your expenses">
      {d.pettyCash && <Float b={{ ...d.pettyCash, holderName: 'Petty cash you\'re holding' }} />}
      {open === 'new' ? form() : <Btn onPress={() => begin()}>Add an expense</Btn>}
      {list.map((e) => { const [word, tone] = EXPENSE_STATE[e.status]; return (
        <View key={e.id} style={s.item}>{open === e.id ? form(e) : <>
          <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><T kind="strong">{e.vendor}</T><T kind="small">{day(e.spentOn)}</T><Tag tone={tone}>{word}</Tag></View><T kind="strong">{cash(e.amountCents)}</T></View>
          {e.status === 'rejected' && e.rejectReason ? <T>"{e.rejectReason}"</T> : null}{['submitted', 'rejected'].includes(e.status) && <Btn small onPress={() => begin(e)}>{e.status === 'rejected' ? 'Fix it' : 'Change it'}</Btn>}</>}
        </View>); })}
    </Part>
  );
}
const s = StyleSheet.create({ panel: { padding: 16, borderRadius: 6, backgroundColor: c.head, gap: 12 }, item: { gap: 7, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line }, line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 130 } });
