// The panel beside the dates board: a date someone added, one the app reads from elsewhere, the film's own days, or the
// post-production plan.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PAGES } from '../../../web/src/lib/pages.js';
import { POST_STEPS, PROJECT_DAYS, REMIND, STATES } from '../../../web/src/lib/datesBoard.js';
import { del, patch, post, put } from '../lib/api';
import { aboutOf, countdown, draftOf, titleOf } from '../lib/datesBoard';
import { todayIs } from '../lib/dates';
import { useAction } from '../lib/hooks';
import { useKept } from '../lib/project';
import { day } from '../lib/schedule';
import { c } from '../theme';
import { Ask } from './DayExtras';
import { DayField, Pick } from './forms';
import { Btn, Choice, ErrorNote, Fact, Field, Loading, T } from './ui';

export const dateTitle = (o) => ({ new: 'New date', post: 'Post-production', days: 'The film\'s days' })[o.id] ?? 'Date';
export default function DateCard({ x, open }) {
  const d = x.work.data; if (!d) return <Loading />;
  if (open.id === 'days') return <Days x={x} d={d} names={PROJECT_DAYS} />; if (open.id === 'post') return <Post x={x} d={d} />;
  const card = d.cards.find((k) => k.id === open.id); if (!card && open.id !== 'new') return x.work.loading ? <Loading /> : <T>That isn't on the board any more.</T>;
  if (card?.auto) return <Auto x={x} d={d} card={card} />;
  return card && !d.canEdit ? <Read card={card} /> : <Edit x={x} d={d} card={card} open={open} />;
}
const TONE = { bad: c.bad, warn: '#f2b66a', soon: c.gold, ok: c.ok, quiet: c.muted };
const Top = ({ card }) => { const [left, tone] = countdown(card, todayIs()); return <View style={{ gap: 2 }}><T kind="h2">{titleOf(card)}</T><T kind="strong" color={TONE[tone]}>{left}</T></View>; };
const pageOf = (id) => PAGES.find((p) => p.id === id)?.label;

const Read = ({ card }) => <View style={{ gap: 12 }}><Top card={card} /><View><Fact k="Due" v={day(card.due)} /><Fact k="Who" v={card.whoName} /><Fact k="Part" v={pageOf(card.page)} /><Fact k="Progress" v={STATES[card.state]} /><Fact k="Note" v={card.note} /></View></View>;

// Where each kind of date is really kept, and the button that goes there.
const HOME = { copies: ['cast', 'Open Cast & Crew'], lock: ['cast', 'Open Cast & Crew'], release: ['cast', 'Open Cast & Crew'], sheet: ['calls', 'Open Call Sheets'], right: ['cot', 'Open Chain of Title'], festival: ['festivals', 'Open Festivals'], deliver: ['distribution', 'Open Distribution'], send: ['send_out', 'Open Send it out'], money: ['money', 'Open Cash in, cash out'] };
const CARD = { right: 'item', festival: 'fest', deliver: 'item', send: 'place', money: 'report' };
const DAYS = { prep: 'prep', shoot_start: 'shootStart', shoot_end: 'shootEnd', lock: 'lock', release: 'release' };
function Auto({ x, d, card }) {
  const home = HOME[card.auto]; const own = DAYS[card.auto];
  return (
    <View style={{ gap: 16 }}>
      <Top card={card} />
      <View><Fact k="Day" v={day(card.due)} />{card.doneOn ? <Fact k="Done" v={day(card.doneOn)} /> : null}{card.auto === 'copies' && card.n > 3 ? <Fact k="People" v={`${card.n} in all`} /> : null}</View>
      <T>{aboutOf(card)}</T>
      <View style={s.line}>
        {home && x.has(home[0]) && <Btn main={!own} onPress={() => x.go(home[0], card.opens && CARD[card.auto] ? { kind: card.what === 'offer' ? 'offer' : CARD[card.auto], id: card.opens } : null)}>{home[1]}</Btn>}
        {own && d.canSetDays && <Btn onPress={() => x.card.show({ id: 'days' })}>Change the day</Btn>}
      </View>
    </View>
  );
}

function Edit({ x, d, card, open }) {
  const { project, changed } = x; const a = useAction(); const [said, say] = useState(''); const [sure, setSure] = useState(false); const [v, set, clear] = useKept(x, `date:${card?.id ?? project.id}`, null); const now = v ?? draftOf(card, open.page); const put1 = (p) => { say(''); set({ ...now, ...p }); };
  const save = () => a.run(async () => {
    const body = { ...now, due: now.due || null, who: now.who || null };
    if (card) { const only = Object.fromEntries(Object.entries(body).filter(([k, y]) => y !== (card[k] ?? null))); await patch(`/api/dates/${card.id}`, only); clear(); say('Saved.'); } else { const r = await post(`/api/projects/${project.id}/dates`, body); clear(); x.card.show({ id: r.id }); }
    changed();
  });
  return (
    <View style={{ gap: 18 }}>
      {card && <Top card={card} />}
      <View>
        {open.pick && <T style={{ marginBottom: 8 }}>Pick the new day, then save.</T>}
        {!card?.step && <Field label="What's due" value={now.title} onChangeText={(title) => put1({ title })} maxLength={120} placeholder="Send the rough cut to the composer" style={{ marginTop: 0 }} />}
        <DayField label="Day" value={now.due} onChange={(due) => put1({ due })} style={card?.step && { marginTop: 0 }} />
        {now.due ? <Btn small quiet style={s.pull} onPress={() => put1({ due: '' })}>Leave the day open</Btn> : null}
        <Pick label="Who it's with" value={now.who} options={[['', 'Nobody in particular'], ...d.team.map((p) => [p.id, p.name])]} onChange={(who) => put1({ who })} />
        <Pick label="Show it on their dashboard" value={now.remind} options={REMIND} onChange={(remind) => put1({ remind })} />
        {!card?.step && <Pick label="Part of the film" value={now.page} options={PAGES.map((p) => [p.id, p.label])} onChange={(page) => put1({ page })} />}
        <T kind="small" style={{ marginTop: 12, marginBottom: 5 }}>Progress</T><Choice label="Progress" options={Object.entries(STATES)} value={now.state} onChange={(state) => put1({ state })} />
        <Field label="Note" multiline value={now.note} onChangeText={(note) => put1({ note })} maxLength={1000} />
        <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>{said}</T> : null}
        <Btn main style={{ marginTop: 14 }} disabled={!v || a.busy || !now.title.trim()} onPress={save}>{card ? 'Save changes' : 'Add the date'}</Btn>
      </View>
      {card && (sure ? <Ask title={`Take "${card.title}" off the board?`} yes="Take it off" no="Keep it" busy={a.busy} onNo={() => setSure(false)} onYes={() => a.run(async () => { await del(`/api/dates/${card.id}`); clear(); x.card.show(null); changed(); })} /> : <Btn small quiet style={s.pull} onPress={() => setSure(true)}>Take it off the board</Btn>)}
    </View>
  );
}

/** A list of days, one under the other. `names` is [key, label] pairs; `locked` ones can only be read. */
const List = ({ names, now, set, locked = [] }) => names.map(([k, label], i) => (
  <View key={k} style={s.row}><DayField label={label} value={now[k] ?? ''} disabled={locked.includes(k)} onChange={(v) => set({ ...now, [k]: v })} style={[{ flex: 1 }, !i && { marginTop: 0 }]} />{now[k] && !locked.includes(k) ? <Btn small quiet style={{ alignSelf: 'flex-end', marginBottom: 4 }} accessibilityLabel={`Clear ${label.toLowerCase()}`} onPress={() => set({ ...now, [k]: '' })}>Clear</Btn> : null}</View>
));
function Days({ x, d, names }) {
  const { project, changed, reload } = x; const a = useAction(); const [said, say] = useState(''); const [v, set, clear] = useKept(x, `days:${project.id}`, null); const now = v ?? d.days; const wrong = now.shootStart && now.shootEnd && now.shootEnd < now.shootStart;
  return (
    <View style={{ gap: 14 }}>
      <T kind="small">The schedule, the board and what cast and crew are owed all count from these.</T>
      <View><List names={names} now={now} set={(n) => { say(''); set(n); }} locked={d.canSetDays ? [] : names.map(([k]) => k)} /></View>
      {wrong && <T color={TONE.warn}>The last shoot day is before the first.</T>}
      <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}
      {d.canSetDays && <Btn main disabled={!v || a.busy || wrong} onPress={() => a.run(async () => { await patch(`/api/projects/${project.id}`, { dates: now }); clear(); say('Saved.'); changed(); reload(); })}>Save the days</Btn>}
    </View>
  );
}
function Post({ x, d }) {
  const { project, changed, reload } = x; const a = useAction(); const [said, say] = useState(''); const have = Object.fromEntries(POST_STEPS.map(([k]) => [k, (k === 'lock' ? d.days.lock : d.cards.find((z) => z.step === k)?.due) ?? ''])); const [v, set, clear] = useKept(x, `post:${project.id}`, null); const now = v ?? have;
  return (
    <View style={{ gap: 14 }}>
      <T kind="small">In the order the work happens. Leave out what you don't need.{d.days.shootEnd ? ` You finish shooting on ${day(d.days.shootEnd)}.` : ''}</T>
      <View><List names={POST_STEPS} now={now} set={(n) => { say(''); set(n); }} locked={d.canSetDays ? [] : ['lock']} /></View>
      {!d.canSetDays && <T kind="small">Only a producer can move picture lock, because it sets when copies are due.</T>}
      <ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}
      <Btn main disabled={!v || a.busy} onPress={() => a.run(async () => { const { lock, ...rest } = now; await put(`/api/projects/${project.id}/dates/post`, { days: d.canSetDays ? now : rest }); clear(); say('Saved. The steps are on the board.'); changed(); reload(); })}>Save the plan</Btn>
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, pull: { marginLeft: -12 }, row: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 } });
