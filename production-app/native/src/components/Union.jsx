// The union check (module 'union_check'): does the film need an agreement with SAG-AFTRA, which one fits, and what it asks for. The
// answer is at the top, the questions that decide it are under it, and every figure says where it was read and when.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as U from '../../../web/src/lib/unionCheck.js';
import { get, post, put } from '../lib/api';
import { answerOf, askLine, dependsOn, latestLine, makeUnion, minutesIn, pageWord, priceIn } from '../lib/casting';
import { todayIs } from '../lib/dates';
import { savedWord } from '../lib/draft';
import { useAction } from '../lib/hooks';
import { cash } from '../lib/money';
import { day } from '../lib/schedule';
import { labelOf } from '../lib/screens';
import { c } from '../theme';
import { Fold, Tag } from './CastParts';
import { A, Check, DayField } from './forms';
import { Icon } from './icons';
import { Clash, useOpen } from './Plan';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const unionFor = (x) => (x.kept[`union:${x.project.id}`] ??= makeUnion(x.project.id, { get, put }));
const YN = [['yes', 'Yes'], ['no', 'No']]; const AS = { cast: 'On the cast list', chosen: 'Has a part', reading: 'Auditioning' };

export default function Union({ x }) {
  const p = useOpen(unionFor(x)); const { now, all, ui } = p; const [room, setRoom] = useState(0);
  if (!now || !all) return p.error ? <><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></> : <Loading />;
  const { people, dates } = all; const r = U.bestFor(now); const { need } = U.needOf(now, people); const pick = need === 'yes' ? U.chosenFor(now, r) : null; const says = answerOf(now, people, r); const wide = room >= 640; const set = (more, say) => p.act(more, say);
  return (
    <View key="union" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: 24, maxWidth: 860 }}>
      <View style={s.head}><T kind="small" style={{ flex: 1 }}>Union check, for SAG-AFTRA</T>{ui.undo ? <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${ui.undo}`} onPress={p.undo} hitSlop={8} style={({ hovered }) => [s.undo, hovered && { backgroundColor: c.raised }]}><Icon name="undo" size={18} color={c.muted} /></Pressable> : null}<T kind="small" accessibilityLiveRegion="polite">{ui.clash ? 'Not saved' : savedWord(p)}</T></View>
      {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={U.NAMES} own={[]} />}
      {p.saveError && !ui.clash && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
      <View style={{ gap: 8, maxWidth: 700 }}>
        <T kind="title" accessibilityRole="header" accessibilityLiveRegion="polite" color={says.ok ? c.ok : c.fg}>{says.big}</T><T>{says.say}</T>
        {people.length > 0 ? <View style={{ gap: 4, marginTop: 4 }}>{people.map((q, i) => <T key={i} kind="small">{q.name || 'Someone'}: {AS[q.as].toLowerCase()}{q.role ? ` for ${q.role}`.replace('on the cast list for', 'on the cast list as') : ''}</T>)}</View>
          : <Chips style={{ marginTop: 4 }}><Chip on={now.asked === 'yes'} onPress={() => set({ asked: now.asked === 'yes' ? '' : 'yes' }, 'changing the answer')}>Yes, we want one</Chip><Chip on={now.asked === 'no'} onPress={() => set({ asked: now.asked === 'no' ? '' : 'no' }, 'changing the answer')}>No, nobody in the union</Chip></Chips>}
      </View>
      {need === 'yes' && <>
        {pick && <Deal x={x} p={p} pick={pick} best={r.best} set={set} dates={dates} />}
        <Questions p={p} all={all} now={now} set={set} wide={wide} r={r} />
        <Others now={now} r={r} pick={pick} set={set} />
      </>}
      <Latest x={x} p={p} pages={all.pages} />
    </View>
  );
}

function Num({ label, start, read, onRead, hint, ...q }) { const [v, setV] = useState(start); const bad = read(v) === undefined; return <Field label={label} value={v} onChangeText={(t) => { setV(t); const n = read(t); if (n !== undefined) onRead(n); }} hint={bad ? 'Type a number.' : hint} style={{ marginTop: 0 }} {...q} />; }
const Ask = ({ q, children }) => <View style={{ gap: 7 }}><T>{q}</T>{children}</View>;
function Questions({ p, all, now, set, wide, r }) {
  const [again, setAgain] = useState(0); const { budgets, minutes, dates } = all; const line = askLine(r); const yn = (k, q) => <Ask q={q}><View style={{ maxWidth: 220 }}><Choice label={q} options={YN} value={now[k]} onChange={(v) => set({ [k]: now[k] === v ? '' : v }, 'changing an answer')} /></View></Ask>;
  const flip = (k, v, list) => set({ [k]: list.includes(v) ? list.filter((y) => y !== v) : [...list, v], ...(k === 'has' ? { none: '' } : {}) }, 'changing an answer'); const fill = (more, say) => { set(more, say); setAgain(again + 1); };
  return (
    <View style={s.part}>
      <View><T kind="h2" accessibilityRole="header">About the film</T><T kind="small">{line || 'Change an answer and the agreement above changes with it.'}</T></View>
      <View key={again} style={{ flexDirection: wide ? 'row' : 'column', gap: 14 }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 6 }}><Num label="Whole budget ($)" start={now.budget === null ? '' : String(now.budget / 100)} read={priceIn} onRead={(budget) => p.d.change({ budget })} keyboardType="decimal-pad" placeholder="12000" />
          {budgets && <View style={s.line}>{[['a', 'A'], ['b', 'B']].map(([k, l]) => budgets[k] > 0 && budgets[k] !== now.budget && <Btn key={k} small quiet style={{ marginLeft: -12 }} onPress={() => fill({ budget: budgets[k] }, `using the ${l} budget`)}>Use the {l} budget, {cash(budgets[k])}</Btn>)}</View>}
          <T kind="small">Count deferred pay and what's lent to you if the union asks. It decides what counts.</T></View>
        <View style={{ flex: wide ? 1 : undefined, gap: 6 }}><Num label="Running time, in minutes" start={now.minutes === null ? '' : String(now.minutes)} read={minutesIn} onRead={(m) => p.d.change({ minutes: m })} keyboardType="number-pad" placeholder="12" />{minutes !== null && minutes !== now.minutes ? <Btn small quiet style={{ marginLeft: -12 }} onPress={() => fill({ minutes }, 'using the plan\'s length')}>Use {minutes}, from the story plan</Btn> : null}</View>
      </View>
      {yn('usa', 'Does it all shoot in the United States?')}
      {yn('school', 'Is it for a class at a school?')}
      <Ask q="Where will people see it?"><Chips>{U.SHOWS.map(([k, l]) => <Chip key={k} on={now.shows.includes(k)} onPress={() => flip('shows', k, now.shows)}>{l}</Chip>)}</Chips></Ask>
      <Ask q="Does it have any of these?"><Chips>{U.HAS.map(([k, l]) => <Chip key={k} on={now.has.includes(k)} onPress={() => flip('has', k, now.has)}>{l}</Chip>)}<Chip on={now.none === 'yes'} onPress={() => set({ none: now.none === 'yes' ? '' : 'yes', has: [] }, 'changing an answer')}>None of these</Chip></Chips></Ask>
      {yn('paid', 'Has anyone already paid for the right to show it?')}
      <Ask q="What's the first day anyone works? A rehearsal or a travel day counts."><View style={s.line}><DayField label="First day of work" value={now.firstDay || dates.shootStart} onChange={(firstDay) => set({ firstDay }, 'changing the first day')} style={{ width: 200, marginTop: 0 }} />{now.firstDay && dates.shootStart && now.firstDay !== dates.shootStart ? <Btn small quiet onPress={() => set({ firstDay: '' }, 'using the first shoot day')}>Use the first shoot day</Btn> : !now.firstDay && dates.shootStart ? <T kind="small">The first shoot day.</T> : null}</View></Ask>
      <T kind="small">Making episodes for the web, or a vertical series? The union has other agreements for those. <A href={U.ONLINE}>See them on its site</A></T>
    </View>
  );
}

function Deal({ x, p, pick, best, set, dates }) {
  const router = useRouter(); const { now, all } = p; const { a, state } = pick; const steps = U.stepsFor(a); const n = steps.filter((y) => U.isDone(now, y.id)).length; const by = U.applyBy(now, dates, a); const last = U.applyLast(now, dates); const today = todayIs(); const first = U.firstDay(now, dates); const applied = U.isDone(now, `${a.id}:apply`);
  const when = applied || !by ? '' : last < today ? `The union asks for at least 4 to 6 weeks, and work starts ${day(first)}. Call them now, or move the dates.` : by < today ? `Apply now. The union asks for 4 to 6 weeks, and work starts ${day(first)}.` : `Apply by ${day(by)}, six weeks before work starts.`;
  return (
    <View style={s.deal}>
      <View style={{ gap: 4 }}><T kind="h2" accessibilityRole="header">{a.name}</T><T>{a.about} {a.limit}.</T></View>
      {state === 'ask' && <T color="#f2b66a">There are still questions open below, so check it once they're answered.</T>}
      {best && best.a.id !== a.id && <View style={s.line}><T kind="small" style={{ flexShrink: 1 }}>You picked this one. {best.a.name} looks like the best fit.</T><Btn small quiet onPress={() => set({ picked: '' }, 'going back to the best fit')}>Use that one</Btn></View>}
      <View style={{ gap: 6 }}><T><T kind="strong">Pay. </T>{U.payFor(a, first)}</T>{when ? <T color={by < today ? '#f2b66a' : c.fg}><T kind="strong" color={by < today ? '#f2b66a' : c.fg}>When. </T>{when}</T> : null}<T><T kind="strong">Cost. </T>There's no fee to sign up, though a deposit can be asked for.</T></View>
      <Btn small accessibilityRole="link" onPress={() => Linking.openURL(a.url)}>Read it and apply on the union's site</Btn>
      <View><T kind="strong" style={{ marginTop: 6 }}>What it asks for</T><T kind="small">{n ? `${n} of ${steps.length} done` : 'Tick each one off as it\'s done.'}</T>
        {steps.map((y) => { const on = U.isDone(now, y.id); const who = now.done.find((z) => z.id === y.id); return <View key={y.id} style={s.step}><View style={{ flex: 1 }}><Check label={y.label} on={on} onChange={() => set(U.tick(p.d.get().now, y.id, all.me, today), on ? 'unticking a step' : 'ticking off a step')} />{who?.by ? <T kind="small" style={{ marginLeft: 34 }}>{who.by}{who.on ? `, ${day(who.on)}` : ''}</T> : null}</View>{!on && y.at && x.has(y.at) ? <Btn small quiet style={{ alignSelf: 'center' }} accessibilityLabel={`Open ${labelOf(y.at)}`} onPress={() => router.navigate(x.to(y.at))}>{labelOf(y.at)}</Btn> : null}</View>; })}</View>
      <T kind="small">The agreements the film uses for everyone else stay as they are. If the union's contract and ours say different things for an actor, ask a lawyer which one counts before they sign.</T>
    </View>
  );
}

function Others({ now, r, pick, set }) {
  const list = r.all.filter((y) => y.a.id !== pick?.a.id); const fits = list.filter((y) => y.state === 'fits').length;
  return (
    <Fold title="The other agreements" lead={fits ? `${fits === 1 ? 'One more' : `${fits} more`} would fit too.` : 'And why each one doesn\'t fit.'}>
      {list.map(({ a, no, ask, state }) => <View key={a.id} style={s.other}><View style={{ flex: 1, gap: 3 }}><T kind="strong">{a.name}</T><T kind="small">{a.limit}.</T>{state === 'no' ? no.map((w) => <T key={w}>{w}</T>) : <T>{state === 'fits' ? a.about : dependsOn(ask)}</T>}</View><View style={{ gap: 6, alignItems: 'flex-end' }}><Tag tone={state === 'fits' ? 'ok' : ''}>{state === 'fits' ? 'Fits too' : state === 'no' ? 'Doesn\'t fit' : 'Might fit'}</Tag>{state !== 'no' && <Btn small quiet onPress={() => set({ picked: a.id }, `picking the ${a.name}`)}>Use this one</Btn>}</View></View>)}
    </Fold>
  );
}

function Latest({ x, p, pages }) {
  const a = useAction(); const [said, say] = useState(''); const go = () => a.run(async () => { say(''); await p.d.save(); const r = await post(`/api/projects/${x.project.id}/union/pages`); await p.d.reload(); say(r.pages.some((y) => y.state === 'changed') ? '' : r.missed ? '' : 'Checked just now.'); });
  return (
    <View style={s.part}>
      <View style={{ gap: 4 }}><T kind="h2" accessibilityRole="header">Is this still right?</T><T>{latestLine(pages)}</T></View>
      <View style={s.line}><Btn disabled={a.busy} onPress={go}>{a.busy ? 'Reading the union\'s pages' : 'Check the latest'}</Btn>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</View><ErrorNote error={a.error} />
      <Fold title="Where each answer comes from" lead={`${U.PAGES.length} pages, most of them the union's own`}>
        {U.PAGES.map((q) => { const at = pages.find((y) => y.id === q.id); const [w, tone] = pageWord(at ?? {}); return <View key={q.id} style={s.other}><View style={{ flex: 1, gap: 2 }}><T><A href={q.url}>{q.name}</A></T><T kind="small">Read here as: {q.says}</T></View><Tag tone={tone}>{at?.state ? w : `Read ${day(U.CHECKED)}`}</Tag></View>; })}
        <T kind="small" style={{ marginTop: 8 }}><A href={U.FAQ}>SAGindie's questions and answers</A> is a good read for a first film.</T>
      </Fold>
      <T kind="small">This is a guide, and it isn't legal advice. The union decides which agreement your film gets.</T>
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }, undo: { width: 36, height: 32, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, part: { gap: 18, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 20 },
  deal: { gap: 14, padding: 18, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, step: { flexDirection: 'row', alignItems: 'center', gap: 8 }, other: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.soft },
});
