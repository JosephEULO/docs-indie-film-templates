// The panel beside Rates & Timecards: one day's hours to approve or send back, or one person's rate.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { post, put } from '../lib/api';
import { clock, when } from '../lib/calls';
import { useAction } from '../lib/hooks';
import { axisOf, CARD_STATE, cash, hrs, isWaiting, jobOf, KIT_UNITS, kitLine, RATE_UNITS, rateDates, rateDraft, rateLine, rateState } from '../lib/money';
import { useKept } from '../lib/project';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Section, Tag } from './CastParts';
import { Ask } from './DayExtras';
import { Check, DayField, Pick } from './forms';
import { Clips, HoursKey, Marks, SendBack } from './MoneyParts';
import { Avatar, Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

export default function PayCard({ x, open }) {
  const d = x.work.data; if (!d) return <Loading />;
  const found = open.kind === 'time' ? d.time?.cards.find((k) => k.id === open.id) : d.rates?.people.find((p) => p.id === open.id);
  if (!found) return x.work.loading ? <Loading /> : <T>That isn't here any more.</T>;
  return open.kind === 'time' ? <Day x={x} time={d.time} k={found} /> : <Rate x={x} rates={d.rates} p={found} />;
}
const Who = ({ p, name }) => <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar name={name} size={44} /><View style={{ flex: 1, minWidth: 0 }}><T kind="h2">{name}</T><T kind="small">{jobOf(p)}</T></View></View>;

function Day({ x, time, k }) {
  const { isProducer, changed } = x; const a = useAction(); const [word, tone] = CARD_STATE[k.status]; const h = k.hours; const axis = axisOf([k]); const pay = time.canApprove && time.ratesOn && k.pay?.rateUnit ? k.pay : null;
  const act = (path, body) => a.run(async () => { await post(`/api/timecards/${k.id}/${path}`, body); changed(); });
  const meal = (o, i) => (o == null ? '' : `${clock(o)} to ${clock(i)}`);
  return (
    <View style={{ gap: 16 }}>
      <Who p={k} name={k.personName} />
      <View style={{ gap: 4 }}><T kind="strong">{day(k.workDate)}</T><Tag tone={tone}>{word}</Tag>{k.status === 'rejected' && k.rejectReason ? <T>"{k.rejectReason}"</T> : null}{k.status === 'approved' && k.approvedBy ? <T kind="small">By {k.approvedBy}{k.approvedAt ? `, ${when(k.approvedAt)}` : ''}</T> : null}{k.status === 'dept_approved' && k.deptApprovedBy ? <T kind="small">By {k.deptApprovedBy}</T> : null}</View>
      {k.problem ? <T color={c.bad}>{k.problem}</T> : <View style={{ gap: 6 }}><View><Marks axis={axis} /><Clips card={k} axis={axis} height={26} /></View><HoursKey /></View>}
      {k.outsideDealDates && <T color="#f2b66a">This day is outside the dates on their deal.</T>}
      <View>
        <Fact k="Call" v={clock(k.call)} /><Fact k="Meal" v={meal(k.meal1Out, k.meal1In)} /><Fact k="Second meal" v={meal(k.meal2Out, k.meal2In)} /><Fact k="Wrap" v={`${clock(k.wrap)}${k.wrap < k.call ? ', next day' : ''}`} />
        {h && <><Fact k="Worked" v={hrs(h.workedMin)} /><Fact k="Overtime" v={[h.ot15Min && `${hrs(h.ot15Min)} at time and a half`, h.ot2Min && `${hrs(h.ot2Min)} at double time`].filter(Boolean).join(', ')} /><Fact k="Late meals" v={h.mealPenalties ? `${h.mealPenalties} ${h.mealPenalties === 1 ? 'penalty' : 'penalties'}` : ''} /></>}
        <Fact k="Own kit" v={k.kitUsed ? 'Used that day' : ''} /><Fact k="Their note" v={k.note} />
      </View>
      {time.canApprove && time.ratesOn && !pay && <T kind="small">They have no rate yet, so there's no estimate. Hours can still be approved.</T>}
      {pay && (
        <Section title="Estimate, before taxes">
          <Fact k="Rate" v={pay.rateUnit === 'deferred' ? 'Deferred, no cash' : rateLine({ rateCents: pay.rateCents, rateUnit: pay.rateUnit })} />
          <Fact k="Labor" v={pay.laborCents ? cash(pay.laborCents) : ''} /><Fact k="Overtime" v={pay.otCents ? cash(pay.otCents) : ''} /><Fact k="Kit fee" v={pay.kitCents ? cash(pay.kitCents) : ''} /><Fact k="Late meals" v={pay.penaltyCents ? cash(pay.penaltyCents) : ''} />
          <View style={s.total}><T kind="strong" style={{ flex: 1 }}>In all</T><T kind="h2">{cash(pay.grossCents)}</T></View>
          {pay.notes?.length ? <T kind="small">{pay.notes.join('. ')}.</T> : null}
        </Section>
      )}
      <ErrorNote error={a.error} />
      {isProducer && isWaiting(k) && <View style={s.line}>{!k.problem && <Btn main disabled={a.busy} onPress={() => act('approve')}>Approve</Btn>}<SendBack busy={a.busy} onSend={(reason) => act('reject', { reason })} /></View>}
      {isProducer && k.status === 'approved' && <View style={{ gap: 6 }}><T kind="small">An approved day is locked. Send it back if something was wrong, and it comes out of the budget until it's approved again.</T><SendBack busy={a.busy} onSend={(reason) => act('reject', { reason })} /></View>}
      {!isProducer && k.status === 'submitted' && <View style={{ gap: 6 }}><Btn main disabled={a.busy} onPress={() => act('dept-approve')}>Approve for the department</Btn><T kind="small">A producer gives the final approval.</T></View>}
    </View>
  );
}

function Rate({ x, rates, p }) {
  const { changed, has } = x; const a = useAction(); const [said, say] = useState(''); const [ask, setAsk] = useState(''); const [v, set, clear] = useKept(x, `rate:${p.id}`, null); const now = v ?? rateDraft(p.rate); const name = p.name || p.email; const [word, tone] = rateState(p);
  const put1 = (n) => { say(''); setAsk(''); set({ ...now, ...n }); }; const box = (k, label, q) => <Field label={label} value={now[k]} onChangeText={(t) => put1({ [k]: t })} {...q} />;
  const save = (confirmReset) => a.run(async () => {
    try { const o = await put(`/api/people/${p.id}/rate`, { ...now, confirmReset }); clear(); setAsk(''); say(o.acceptanceReset ? `Saved. ${name} has to accept it again.` : 'Saved.'); changed(); } catch (e) { if (e.data?.code === 'rate_accepted') { setAsk(e.message); return; } throw e; }
  });
  return (
    <View style={{ gap: 16 }}>
      <Who p={p} name={name} />
      {p.rate && <View><View style={{ marginBottom: 6 }}><Tag tone={tone}>{word}</Tag></View><Fact k="Rate" v={rateLine(p.rate)} /><Fact k="Kit" v={kitLine(p.rate)} /><Fact k="Dates" v={rateDates(p.rate)} /></View>}
      <Section title={p.rate ? 'Change the rate' : 'Set the rate'}>
        <Check label="No cash rate (deferred)" on={now.deferred} onChange={(deferred) => put1({ deferred })} />
        {!now.deferred && <View style={s.two}>{box('rate', 'Rate ($)', { keyboardType: 'decimal-pad', placeholder: '250.00', style: s.half })}<Pick label="How it's counted" value={now.rateUnit} options={RATE_UNITS} onChange={(rateUnit) => put1({ rateUnit })} style={s.half} /></View>}
        <View style={s.two}>{box('kit', 'Kit or gear fee ($)', { keyboardType: 'decimal-pad', placeholder: 'None', style: s.half })}<Pick label="How it's counted" value={now.kitUnit} options={KIT_UNITS} onChange={(kitUnit) => put1({ kitUnit })} style={s.half} /></View>
        <View style={s.two}><DayField label="First day" value={now.startDate} onChange={(startDate) => put1({ startDate })} style={s.half} /><DayField label="Last day" value={now.endDate} onChange={(endDate) => put1({ endDate })} style={s.half} /></View>
        {(now.startDate || now.endDate) ? <Btn small quiet style={{ marginLeft: -12 }} onPress={() => put1({ startDate: '', endDate: '' })}>Clear the dates</Btn> : null}
        {box('note', 'Note they\'ll see', { maxLength: 500 })}
        {has('budget') && rates.lines.length > 0 && <View><Pick label="Budget line" value={now.budgetLineId ?? ''} options={[['', 'Pick by department'], ...rates.lines.map((l) => [l.id, `${l.name} (${l.category})`])]} onChange={(budgetLineId) => put1({ budgetLineId })} /><T kind="small" style={{ marginTop: 4 }}>Only producers see the budget line.</T></View>}
        <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>{said}</T> : null}
        {ask ? <View style={{ marginTop: 14 }}><Ask title="Change an accepted rate?" yes="Change it" no="Keep the old one" busy={a.busy} onYes={() => save(true)} onNo={() => { setAsk(''); clear(); }}><T kind="small">{ask}</T></Ask></View> : <Btn main style={{ marginTop: 14 }} disabled={!v || a.busy || (!now.deferred && !now.rate.trim())} onPress={() => save(false)}>{p.rate ? 'Save changes' : 'Save the rate'}</Btn>}
      </Section>
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 140 }, total: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, marginTop: 6, paddingTop: 8 } });
