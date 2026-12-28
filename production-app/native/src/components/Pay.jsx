// Rates & Timecards: the hours people sent in, each day drawn as clips on one clock, what everyone's rate is, and the rules that decide
// overtime. The app tracks and hands payroll a clean file. It isn't the employer of record and pays nobody.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { post, put } from '../lib/api';
import { useAction } from '../lib/hooks';
import { addDays, axisOf, byDay, CARD_STATE, cardsLine, cash, dayLine, DEFAULT_RULES, FILTERS, isWaiting, jobOf, kitLine, only, rateDates, rateLine, ratesLine, rateState, rulesBody, rulesDraft, weekName, weekStart } from '../lib/money';
import { useKept } from '../lib/project';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Tag } from './CastParts';
import { Ask } from './DayExtras';
import { Pick } from './forms';
import { Clips, HoursKey, Marks, Row, SaveSheet } from './MoneyParts';
import { Avatar, Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export default function Pay({ x }) {
  const { project, card, work, kept, isProducer, canEdit } = x; const spot = `pay:${project.id}`; const [room, setRoom] = useState(0); const [view, setView] = useState(kept[spot] ?? '');
  if (!work.data) return work.error ? <><ErrorNote error={work.error} /><Btn onPress={work.reload}>Try again</Btn></> : <Loading />;
  const { time, rates, rules } = work.data;
  const views = [time && ['time', 'Timecards'], isProducer && rates && ['rates', 'Rates'], isProducer && rules && ['rules', 'Pay rules']].filter(Boolean); const at = views.some(([v]) => v === view) ? view : views[0]?.[0];
  const View1 = { time: Timecards, rates: Rates, rules: Rules }[at]; const go = (v) => { kept[spot] = v; setView(v); card.show(null); };
  return (
    <View key="pay" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 18, maxWidth: 1040 }}>
      <View style={{ gap: 4 }}>
        <T kind="title" accessibilityRole="header">Rates & Timecards</T>
        {canEdit && at ? <T>{at === 'time' ? cardsLine(time.cards, time.canApprove) : at === 'rates' ? ratesLine(rates.people) : 'These decide when overtime starts and what a late meal costs.'}</T> : <T>Only producers and department heads see everyone's rates and hours. Your own are on your My work page.</T>}
      </View>
      {views.length > 1 && <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}><Choice wrap label="Part of Rates & Timecards" options={views} value={at} onChange={go} /></View>}
      <ErrorNote error={work.error} />
      {View1 && canEdit && <View1 x={x} d={work.data} roomy={room >= 620} />}
      {canEdit && <T kind="small" style={{ maxWidth: 640 }}>This app tracks rates and hours, and hands a clean file to whoever runs payroll. It isn't the employer of record and doesn't pay anyone.</T>}
    </View>
  );
}

function Timecards({ x, d: { time }, roomy }) {
  const { project, card, changed } = x; const a = useAction(); const [filter, setFilter] = useState('waiting'); const [week, setWeek] = useState(''); const [ask, setAsk] = useState(false); const [said, say] = useState('');
  const inWeek = time.cards.filter((k) => !week || k.week === week); const list = only(inWeek, filter); const axis = axisOf(list); const ready = list.filter((k) => isWaiting(k) && !k.problem); const about = ready.reduce((t, k) => t + (k.pay?.grossCents ?? 0), 0);
  const approve = () => a.run(async () => { const o = await post(`/api/projects/${project.id}/timecards/approve`, { ids: ready.map((k) => k.id) }); setAsk(false); say(`Approved ${o.approved}.${o.skipped ? ` ${o.skipped} couldn't be approved yet.` : ''}`); changed(); });
  return (
    <View style={{ gap: 14 }}>
      <View style={[s.bar, { alignItems: 'flex-end' }]}>
        <Pick label="Week" value={week} options={[['', 'All weeks'], ...time.weeks.map((w) => [w.week, `${weekName(w.week, addDays)}${w.week === weekStart(new Date().toISOString().slice(0, 10)) ? ', this week' : ''}`])]} onChange={setWeek} style={{ marginTop: 0, width: 250, maxWidth: '100%' }} />
        <View style={{ maxWidth: '100%' }}><Choice wrap label="Which timecards" options={FILTERS} value={filter} onChange={(v) => { setFilter(v); setAsk(false); }} /></View>
      </View>
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
      {time.canApprove && ready.length > 1 && (ask
        ? <Ask title={`Approve all ${ready.length} timecards?`} yes={`Approve ${ready.length}`} busy={a.busy} onYes={approve} onNo={() => setAsk(false)}><T kind="small">{time.ratesOn ? `About ${cash(about)} before taxes. ` : ''}Their hours and rates are kept as they are today, and count in the budget.</T></Ask>
        : <Btn main onPress={() => setAsk(true)}>Approve all {ready.length} waiting</Btn>)}
      {list.length > 0 && <View style={{ gap: 8 }}><HoursKey />{roomy && <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 8 }}><View style={{ width: 190 }} /><View style={{ flex: 1 }}><Marks axis={axis} /></View><View style={{ width: 132 }} /></View>}</View>}
      {byDay(list).map(([date, cards]) => (
        <View key={date}>
          <T kind="h2" accessibilityRole="header" style={{ marginBottom: 6 }}>{day(date)}</T>
          {!roomy && <View style={{ paddingHorizontal: 8 }}><Marks axis={axis} /></View>}
          {cards.map((k) => {
            const [word, tone] = CARD_STATE[k.status]; const open = () => card.show({ kind: 'time', id: k.id }); const on = card.open?.id === k.id;
            const money = time.canApprove && time.ratesOn ? (k.pay?.rateUnit ? cash(k.pay.grossCents) : 'No rate yet') : ''; const flags = [k.outsideDealDates && 'Outside deal dates', k.problem].filter(Boolean).join('. ');
            return roomy ? (
              <Row key={k.id} on={on} onPress={open}>
                <View style={{ width: 190, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Avatar name={k.personName} size={34} /><View style={{ flex: 1, minWidth: 0 }}><T kind="strong" numberOfLines={1}>{k.personName}</T><T kind="small" numberOfLines={1}>{jobOf(k)}</T></View></View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}><Clips card={k} axis={axis} /><T kind="small">{dayLine(k)}</T>{flags ? <T kind="small" color="#f2b66a">{flags}</T> : null}</View>
                <View style={{ width: 132, alignItems: 'flex-end' }}><T kind="strong">{money}</T><Tag tone={tone}>{word}</Tag></View>
              </Row>
            ) : (
              <Row key={k.id} on={on} onPress={open}>
                <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                  <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{k.personName}</T><Tag tone={tone}>{word}</Tag></View><T kind="strong">{money}</T></View>
                  <Clips card={k} axis={axis} /><T kind="small">{dayLine(k)}</T>{flags ? <T kind="small" color="#f2b66a">{flags}</T> : null}
                </View>
              </Row>
            );
          })}
        </View>
      ))}
      {!list.length && time.cards.length > 0 && <T>{filter === 'waiting' ? 'Nothing is waiting here.' : 'No timecards like that here.'}</T>}
      {time.canApprove && time.cards.some((k) => k.status === 'approved') && <View style={{ gap: 4 }}><SaveSheet path={`/api/projects/${project.id}/timecards.csv${week ? `?week=${week}` : ''}`} name="timecards.csv" note="In the real app, this saves the approved hours as a spreadsheet for payroll.">Save approved hours for payroll</SaveSheet><T kind="small">{week ? 'Only the week you picked.' : 'Every approved timecard, all weeks.'}</T></View>}
    </View>
  );
}

function Rates({ x, d: { rates }, roomy }) {
  const { card } = x;
  return (
    <View style={{ gap: 12 }}>
      <T kind="small" style={{ maxWidth: 640 }}>A rate is shown with the deal memo as an attachment, and each person accepts it on their own page. The agreement itself stays word for word as the lawyer approved it.</T>
      <View>{rates.people.map((p) => {
        const [word, tone] = rateState(p); const more = p.rate && [kitLine(p.rate) && `Kit ${kitLine(p.rate)}`, rateDates(p.rate)].filter(Boolean).join('. '); const what = <><T kind={p.rate ? 'strong' : 'body'} color={p.rate ? undefined : c.muted}>{p.rate ? rateLine(p.rate) : 'No rate yet'}</T>{more ? <T kind="small">{more}</T> : null}</>;
        return (
          <Row key={p.id} top={!roomy} on={card.open?.id === p.id} onPress={() => card.show({ kind: 'rate', id: p.id })}>
            <Avatar name={p.name || p.email} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{p.name || p.email}</T><T kind="small">{jobOf(p)}</T>{!roomy && <View style={{ gap: 2, marginTop: 5 }}>{what}{p.rate && <Tag tone={tone}>{word}</Tag>}</View>}</View>
            {roomy && <><View style={{ flex: 1.2, minWidth: 0 }}>{what}</View><View style={{ width: 170 }}>{p.rate && <Tag tone={tone}>{word}</Tag>}</View></>}
          </Row>
        );
      })}</View>
    </View>
  );
}

function Rules({ x, d }) {
  const { project, changed } = x; const a = useAction(); const [said, say] = useState(''); const [v, set, clear] = useKept(x, `pay-rules:${project.id}`, null); const now = v ?? rulesDraft(d.rules);
  const box = (k, label, hint) => <Field label={label} hint={hint} keyboardType="decimal-pad" value={now[k]} onChangeText={(t) => { say(''); set({ ...now, [k]: t }); }} style={{ flexGrow: 1, flexBasis: 200 }} />;
  const save = () => a.run(async () => { await put(`/api/projects/${project.id}/pay-rules`, rulesBody(now)); clear(); say('Saved. Timecards that are already approved keep the rules they were approved under.'); changed(); });
  return (
    <View style={{ gap: 14, maxWidth: 560 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 }}>
        {box('ot1', 'Hours before time and a half')}{box('ot2', 'Hours before double time')}{box('meal', 'Hours before a meal is late', 'Counted from call, and again from the last meal.')}{box('penalty', 'Each meal penalty ($)', 'Leave it at 0.00 to count them without a cost.')}
      </View>
      <View style={s.bar}><Btn main disabled={!v || a.busy} onPress={save}>Save the rules</Btn><Btn quiet onPress={() => { say(''); set(rulesDraft(DEFAULT_RULES)); }}>Use the usual ones</Btn></View>
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
      <T kind="small">Check these against your union agreement and your state's rules. The app only does the arithmetic.</T>
    </View>
  );
}
const s = StyleSheet.create({ bar: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } });
