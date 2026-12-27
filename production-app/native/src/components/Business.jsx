// Production business setup (module 'biz_setup'). When the script is done the app asks whether to prepare it for pre-production; a yes
// opens the LLC, the EIN, the project bank account and Wrapbook, in order. The producer does each one on its official site. This screen
// keeps the step, the date and what is on hand, and has no box for a private number. The steps and state facts are the web version's own.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CHECKED, LINKS, PAPERS, STATE_FACTS, STATES, STATUSES, STEPS, doneCount, nextStep, noticeDue, papersFor } from '../../../web/src/lib/bizSetup.js';
import { get, patch, put } from '../lib/api';
import { todayIs } from '../lib/dates';
import { useAction, useLoad } from '../lib/hooks';
import { day } from '../lib/schedule';
import { dayOf } from '../lib/story';
import { c, f } from '../theme';
import { A, Check, DayField, Pick } from './forms';
import { Icon } from './icons';
import { Btn, ErrorNote, Field, Loading, T } from './ui';

const QUESTION = 'Do you want to prepare this for pre-production?';
const WHAT = 'You\'d set up the film\'s company, its EIN, a project bank account and Wrapbook, and gather the paperwork each one asks for.';
const at = (id, more = '') => `/api/projects/${id}/business${more}`;

const Ask = ({ busy, onAnswer }) => (
  <View style={[s.ask, { borderColor: c.gold, backgroundColor: c.goldWash }]}>
    <T kind="h2">{QUESTION}</T><T>{WHAT}</T>
    <View style={s.row}><Btn main disabled={busy} onPress={() => onAnswer('yes')}>Yes, prepare it</Btn><Btn disabled={busy} onPress={() => onAnswer('later')}>Not yet</Btn></View>
  </View>
);

/** On the Story page: "The script is done", then the question, then where the setup stands. Shows nothing while the module is off. */
export function ScriptDone({ x }) {
  const { project, modules, reload, to } = x; const on = modules.find((m) => m.id === 'biz_setup')?.on; const router = useRouter();
  const r = useLoad(() => (on ? get(at(project.id)) : Promise.resolve(null)), [project.id, on]); const a = useAction();
  if (!on || !r.data) return null;
  const { setup, canEdit, canMark } = r.data; const yes = setup.answer === 'yes';
  const mark = (done) => a.run(async () => { await put(at(project.id, '/script'), { done }); await r.reload(); });
  const answer = (v) => a.run(async () => { await put(at(project.id, '/answer'), { answer: v }); if (v === 'yes') { reload(); router.push(to('business')); } else await r.reload(); });
  const open = <Btn small onPress={() => router.push(to('business'))}>Open business setup</Btn>;
  let body;
  if (!setup.scriptDoneAt) {
    if (!canMark) return null;
    body = <View style={s.ask}><T kind="small">{yes ? 'You\'re back to writing. Business setup keeps its place.' : x.modules.some((m) => m.id === 'review_lock' && m.on) ? 'Finished writing? Locking the script says so, or say it here. Then pre-production can start.' : 'Finished writing? Say so, and pre-production can start.'}</T><View style={s.row}><Btn small disabled={a.busy} onPress={() => mark(true)}>The script is done</Btn>{yes && open}</View></View>;
  } else if (setup.answer === '' && canEdit) body = <Ask busy={a.busy} onAnswer={answer} />;
  else {
    body = (
      <View style={s.ask}>
        <T kind="small">Script marked done {dayOf(setup.scriptDoneAt)}{setup.scriptDoneBy ? ` by ${setup.scriptDoneBy}` : ''}. {yes ? `Business setup: ${doneCount(setup)} of ${STEPS.length} steps done.` : canEdit ? 'Pre-production can start whenever you want.' : 'A producer decides when pre-production starts.'}</T>
        <View style={s.row}>{yes ? open : canEdit && <Btn small main disabled={a.busy} onPress={() => answer('yes')}>Prepare for pre-production</Btn>}{canMark && <Btn small quiet disabled={a.busy} onPress={() => mark(false)}>Keep writing</Btn>}</View>
      </View>
    );
  }
  return <View>{body}<ErrorNote error={a.error} /></View>;
}

export default function Business({ x }) {
  const { project, reload } = x; const r = useLoad(() => get(at(project.id)), [project.id]); const [fresh, setFresh] = useState(null); const a = useAction(); const [room, setRoom] = useState(0);
  if (!r.data) return r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />;
  const { setup, canEdit } = fresh || r.data;
  const answer = (v) => a.run(async () => { setFresh(await put(at(project.id, '/answer'), { answer: v })); if (v === 'yes') reload(); });
  const save = (change) => a.run(async () => {
    try { setFresh(await patch(at(project.id), { ...change, baseVersion: setup.version })); }
    catch (e) { if (e.data?.code === 'conflict') setFresh({ ...(fresh || r.data), setup: e.data.setup }); throw e; }
  });
  if (setup.answer !== 'yes') {
    return (
      <View style={{ gap: 14, maxWidth: 620 }}>
        <T kind="title" accessibilityRole="header">Business setup</T>
        {canEdit && setup.scriptDoneAt && setup.answer === '' ? <Ask busy={a.busy} onAnswer={answer} /> : (
          <View style={{ gap: 12 }}>
            <T kind="h2">{setup.scriptDoneAt ? 'Ready when you are' : 'This opens when the script is done'}</T>
            <T>{WHAT} {canEdit ? 'You can also start now.' : 'A producer on this project starts it.'}</T>
            {canEdit && <Btn main disabled={a.busy} onPress={() => answer('yes')}>Prepare for pre-production</Btn>}
          </View>
        )}
        <ErrorNote error={a.error} />
      </View>
    );
  }
  // The key makes this a fresh view when the steps open: a browser only starts measuring a view that asked for it from the start.
  const wide = room >= 720; const p = { setup, canEdit, busy: a.busy, save };
  return (
    <View key="steps" onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={wide ? { flexDirection: 'row', gap: 28, alignItems: 'flex-start' } : { gap: 24 }}>
        <View style={[{ maxWidth: 660 }, wide && { flex: 1 }]}>
          <View style={[s.between, { marginBottom: 18 }]}><T kind="title" accessibilityRole="header">Business setup</T><T kind="small" accessibilityLiveRegion="polite">{doneCount(setup)} of {STEPS.length} steps done</T></View>
          <Company {...p} /><ErrorNote error={a.error} /><Steps {...p} /></View>
        <View style={[{ gap: 18, maxWidth: 520 }, wide && { width: 250 }]}>
          <View style={{ gap: 5 }}><T kind="strong">What stays out of the app</T><T kind="small">Social Security numbers, the EIN, bank account numbers and passwords. Type those only on the official site that asks. Here you keep the step, the date and what's on hand.</T></View>
          <View style={{ gap: 5 }}><T kind="strong">Check before you file</T><T kind="small">Fees and rules here were read on the official pages on {day(CHECKED)} and can change. This isn't legal or tax advice, so ask your lawyer or accountant when you're unsure.</T></View>
          {setup.updatedByName ? <T kind="small">Last changed by {setup.updatedByName}, {dayOf(setup.updatedAt)}.</T> : null}
        </View>
      </View>
    </View>
  );
}

function Company({ setup, canEdit, busy, save }) {
  const [name, setName] = useState(setup.companyName); const keep = () => name.trim() !== setup.companyName && save({ companyName: name });
  const kind = (k, title, line) => {
    const on = setup.companyKind === k;
    return (
      <Pressable accessibilityRole="radio" accessibilityLabel={`${title}. ${line}`} aria-checked={on} accessibilityState={{ checked: on, disabled: !canEdit || busy }} disabled={!canEdit || busy} onPress={() => save({ companyKind: k })} style={({ hovered }) => [s.kind, hovered && { borderColor: c.faint }, on && { borderColor: c.gold, backgroundColor: c.goldWash }]}>
        <View style={[s.radio, on && { borderColor: c.gold }]}>{on && <View style={s.dot} />}</View><View style={{ flex: 1 }}><T kind="strong">{title}</T><T kind="small">{line}</T></View>
      </Pressable>
    );
  };
  return (
    <View>
      <T kind="h2" style={{ marginBottom: 10 }}>Which company makes this film?</T>
      <View accessibilityRole="radiogroup" accessibilityLabel="Which company makes this film?" style={s.two}>{kind('film', 'A new LLC for this film', 'The film gets a company of its own.')}{kind('existing', 'A company we already have', 'The film runs under your production company.')}</View>
      <View style={s.two}>
        <Field label="Company name" maxLength={120} value={name} editable={canEdit} placeholder={setup.companyKind === 'existing' ? 'Your production company' : 'The name on the filing'} onChangeText={setName} onBlur={keep} style={s.half} />
        <Pick label="State" empty="Pick a state" value={setup.state} disabled={!canEdit || busy} options={Object.entries(STATES)} onChange={(v) => save({ state: v })} style={s.half} />
      </View>
    </View>
  );
}

function Steps({ setup, canEdit, busy, save }) {
  const next = nextStep(setup); const [picked, setPicked] = useState(null);   // null follows the next step; a tap opens any other one early
  const open = picked ?? next; const existing = setup.companyKind === 'existing';
  return (
    <View style={{ marginTop: 26 }}>
      {STEPS.map((x, i) => {
        const now = setup.steps[x.id] || { status: 'todo', date: '' }; const isOpen = open === x.id; const done = now.status === 'done'; const name = (existing && x.existing) || x.title;
        const set = (status, date = now.date) => { save({ step: { id: x.id, status, date } }); if (status === 'done') setPicked(null); };
        const said = done ? `Done${now.date ? ` ${day(now.date)}` : ''}` : now.status === 'doing' ? 'Waiting' : x.id === next ? 'Next' : 'Not started';
        return (
          <View key={x.id} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ alignItems: 'center' }}>
              <View style={[s.num, isOpen && { borderColor: c.gold }, done && { backgroundColor: c.ok, borderColor: c.ok }]}>{done ? <Icon name="done" size={17} color="#0b1f13" /> : <Text style={[s.numText, isOpen && { color: c.gold }]}>{i + 1}</Text>}</View>
              {i < STEPS.length - 1 && <View style={{ flex: 1, width: 2, backgroundColor: done ? c.ok : c.line }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: 20 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Step ${i + 1}, ${name}, ${said}`} accessibilityState={{ expanded: isOpen }} aria-expanded={isOpen} onPress={() => setPicked(isOpen ? '' : x.id)} style={s.head}>
                <T kind="h2" style={{ fontSize: 18, flexShrink: 1 }}>{name}</T><Text style={[s.said, said === 'Next' && { color: c.gold, fontFamily: f.bold }, said === 'Waiting' && { color: c.fg }]}>{said}</Text>
              </Pressable>
              {x.id === 'llc' && noticeDue(setup) && <T color="#f2b66a" style={{ marginTop: 4 }}>Run the newspaper notice and file its certificate by {day(noticeDue(setup))}, 120 days from the date you entered. {isOpen ? 'Tick it off below once it\'s filed.' : 'Open this step to tick it off.'}</T>}
              {isOpen && (
                <View style={{ gap: 12, paddingTop: 6 }}>
                  <Guide id={x.id} setup={setup} existing={existing} />
                  <View>{papersFor(setup, x).map((p) => <Check key={p} label={PAPERS[p]} on={setup.papers[p]} disabled={!canEdit || busy} onChange={(v) => save({ paper: { id: p, on: v } })} />)}</View>
                  <View style={s.two}>
                    <Pick label="Where it stands" value={now.status} disabled={!canEdit || busy} options={Object.entries(STATUSES)} onChange={(v) => set(v)} style={s.tight} />
                    {done && <DayField label={(existing && x.existingDate) || x.date} value={now.date} disabled={!canEdit || busy} onChange={(d) => set('done', d)} style={s.tight} />}
                  </View>
                  {canEdit && !done && <Btn main disabled={busy} onPress={() => set('done', todayIs())}>Mark this step done</Btn>}
                </View>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const Li = ({ children }) => <View style={{ flexDirection: 'row', gap: 9 }}><View style={s.bullet} /><T style={{ flex: 1 }}>{children}</T></View>;
function Guide({ id, setup, existing }) {
  const st = STATE_FACTS[setup.state];
  if (id === 'llc') {
    if (existing) return <T>The bank and Wrapbook ask for these. Find the paper your state sent when the company was approved, and your operating agreement. If a yearly report is due, file it first.</T>;
    return (
      <View style={s.guide}><T>You file on your state's own site, and the state charges the fee.</T>
        {st ? <>{st.facts.map((x) => <Li key={x}>{x}</Li>)}<T><A href={st.url}>{st.page}</A></T></>
          : <T>{setup.state ? `This guide doesn't have ${STATES[setup.state]}'s fees yet, so read them on the state's own site.` : 'Pick your state above to see what it asks for.'} The IRS keeps <A href={LINKS.states}>a list that leads to every state's business site</A>.</T>}</View>
    );
  }
  if (id === 'ein') {
    if (existing) return <T>Your company already has one. Find the letter the IRS sent with it, because the bank and Wrapbook ask for it. Keep the number on the letter, not here.</T>;
    return (
      <View style={s.guide}><T>An EIN is the company's tax ID. The IRS gives it at no charge on <A href={LINKS.ein}>its own page</A>, so skip any site that charges.</T>
        <Li>File the LLC with the state first. The IRS says an application can be delayed without it.</Li><Li>The IRS asks for the Social Security or taxpayer number of the person in charge. Type it there, never here.</Li><Li>Finish in one sitting. The form closes after 15 quiet minutes and can't be saved.</Li><Li>Print the confirmation letter at the end.</Li>
        {st?.ein && <T kind="small">{st.ein}</T>}</View>
    );
  }
  if (id === 'bank') {
    return (
      <View style={s.guide}><T>One account for this film keeps its money apart from yours{existing ? ' and from your other films' : ''}. Bring these, and ask your bank for its own list first:</T>
        {['certificate', 'ein_letter', 'agreement'].map((p) => <Li key={p}>{PAPERS[p]}{setup.papers[p] ? ' (on hand)' : ' (still to find)'}</Li>)}<Li>Your photo ID</Li>
        <T>Ask for a card for each department, so spending sorts itself. Keep the account number with the bank.</T></View>
    );
  }
  return (
    <View style={s.guide}><T>Wrapbook runs payroll for cast and crew. The app never contacts them; you do.</T>
      <Li>Fill in <A href={LINKS.wrapbook}>Wrapbook's contact form</A>. Their team <A href={LINKS.wrapbookCompany}>sets the company up</A> and invites you.{existing ? ' Already on Wrapbook? Tick the first two.' : ''}</Li>
      <Li>Create this film as a project there. Its <A href={LINKS.wrapbookComp}>workers' compensation application</A> goes in when you finish.</Li></View>
  );
}
const s = StyleSheet.create({
  ask: { gap: 10, padding: 16, borderWidth: 1, borderColor: c.line, borderRadius: 6, maxWidth: 660 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  between: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'baseline' },
  two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 10 }, half: { flexGrow: 1, flexBasis: 220 }, tight: { flexGrow: 1, flexBasis: 200, marginTop: 0 },
  kind: { flexGrow: 1, flexBasis: 240, flexDirection: 'row', gap: 12, padding: 14, borderWidth: 1, borderColor: c.line, borderRadius: 6 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' }, dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.gold },
  num: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: c.line, alignItems: 'center', justifyContent: 'center', marginVertical: 6 }, numText: { fontFamily: f.display, fontSize: 15, color: c.muted },
  head: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', columnGap: 12 }, said: { fontFamily: f.mid, fontSize: 13, color: c.muted },
  guide: { gap: 8 }, bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.faint, marginTop: 8 },
});
