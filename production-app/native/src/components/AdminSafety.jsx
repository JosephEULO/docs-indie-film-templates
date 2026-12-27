// Super Admin's side of keeping people safe: what was reported, who is leaving, and the terms everyone agrees to.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { get, post, put } from '../lib/api';
import { aboutWhat, dayOf, DID, left, outcomes, picksOf, reasonOf, studioFate, takers, termsTrouble } from '../lib/account';
import { many } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { useAction, useLoad } from '../lib/hooks';
import { useSession } from '../lib/session';
import { c } from '../theme';
import { Sure, Who } from './AdminParts';
import { A, DayField, Pick } from './forms';
import { Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

const Wait = ({ r }) => (r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />);
const isOn = (d, id) => d.modules.some((m) => m.id === id && m.enabled);
const Off = ({ children }) => <T kind="small">{children}</T>;

export function Reports({ d, open }) {
  const { reload: again } = useSession(); const r = useLoad(() => get('/api/admin/reports'), []); if (!r.data) return <Wait r={r} />;
  const waiting = r.data.reports.filter((x) => x.status === 'open'); const closed = r.data.reports.filter((x) => x.status !== 'open'); const done = async () => { await r.reload(); again(); };
  return (
    <View style={{ gap: 28 }}>
      <View style={{ gap: 4 }}><T>What people reported, with a child's safety first. The person it's about isn't told.</T>{!isOn(d, 'safety') && <Off>Report and block is switched off, so nobody sees the Report button yet.</Off>}</View>
      <View><T kind="h2" accessibilityRole="header">Waiting for an answer</T>{!waiting.length && <T>Nothing is waiting.</T>}{waiting.map((x) => <OneReport key={x.id} x={x} open={open} onDone={done} />)}</View>
      {closed.length > 0 && <View><T kind="h2" accessibilityRole="header">Closed</T>{closed.map((x) => <Who key={x.id} name={aboutWhat(x)} line={`${reasonOf(x.reason)}. ${DID[x.outcome] ?? 'Closed'}, ${dayOf(x.closedAt)}`} />)}</View>}
    </View>
  );
}
function OneReport({ x, open, onDone }) {
  const a = useAction(); const urgent = x.reason === 'child_safety'; const to = x.kind === 'project' ? `/project/${x.targetId}` : x.kind === 'story' && x.studio ? `/studio/${x.studio.id}/story/${x.targetId}` : x.studio ? `/studio/${x.studio.id}` : null;
  const close = (outcome) => a.run(async () => { await post(`/api/admin/reports/${x.id}/close`, { outcome }); await onDone(); });
  return (
    <View style={[s.report, urgent && { borderLeftWidth: 3, borderLeftColor: c.bad, paddingLeft: 14 }]}>
      <View><T kind="strong" color={urgent ? c.bad : undefined}>{reasonOf(x.reason)}</T><T kind="small">{aboutWhat(x)}{x.studio ? `, ${x.studio.name}` : ''}. Sent by {x.reporter.name}, {dayOf(x.createdAt)}</T></View>
      {x.excerpt && x.kind !== 'person' ? <View style={s.words}><T>{x.excerpt}</T></View> : null}{x.note ? <T>{x.reporter.name} added: {x.note}</T> : null}
      {to && <Btn small quiet style={s.edge} onPress={() => open(to)}>{x.kind === 'project' ? 'Open the project' : x.kind === 'story' ? 'Open the idea' : 'Open the studio'}</Btn>}
      <View style={s.line}>{outcomes(x.kind).map(([k, l]) => (k === 'removed' && x.kind === 'comment' ? <Sure key={k} small ask={l} sure="Take it away" why="The words are replaced for everyone. This can't be undone." disabled={a.busy} onSure={() => close(k)} /> : <Btn key={k} small disabled={a.busy} onPress={() => close(k)}>{l}</Btn>))}</View>
      {x.kind !== 'comment' && <T kind="small">{x.kind === 'person' ? 'The app doesn\'t do this by itself. Take them off the team or project first, then close the report.' : 'The app doesn\'t take this one away by itself. Remove it where it is first, then close the report.'}</T>}<ErrorNote error={a.error} />
    </View>
  );
}

export function Deletions({ d }) {
  const { reload: again } = useSession(); const r = useLoad(() => get('/api/admin/deletions'), []); if (!r.data) return <Wait r={r} />; const { waiting, done, days } = r.data; const changed = async () => { await r.reload(); again(); };
  return (
    <View style={{ gap: 28 }}>
      <View style={{ gap: 4 }}><T>{days ? `An account is held for ${many(days, 'day')} after someone asks to delete it, in case they change their mind.` : 'An account is erased at the next daily clean-up after someone asks.'} Then it's erased, whether or not you've approved it.</T>{!isOn(d, 'account_delete') && <Off>Delete account is switched off, so nobody can ask yet.</Off>}</View>
      <View><T kind="h2" accessibilityRole="header">Waiting</T>{!waiting.length && <T>Nobody has asked to leave.</T>}{waiting.map((x) => <Leaving key={x.id} x={x} onDone={changed} />)}</View>
      <Days days={days} onDone={r.reload} />
      {done.length > 0 && <View><T kind="h2" accessibilityRole="header">Erased</T>{done.map((x) => <Who key={x.id} name={`Erased ${dayOf(x.finishedAt)}`} line={`Asked ${dayOf(x.requestedAt)}. ${x.withoutApproval ? 'It finished by itself on its date.' : 'A Super Admin approved it.'}`} />)}</View>}
    </View>
  );
}
function Leaving({ x, onDone }) {
  const a = useAction(); const [picks, setPicks] = useState({});
  const approve = () => a.run(async () => { await post(`/api/admin/deletions/${x.id}/approve`, { confirm: true, studios: picksOf(x.studios, picks) }); await onDone(); });
  return (
    <View style={s.report}>
      <View><T kind="strong">{x.name}</T><T kind="small">{x.email}, asked {dayOf(x.requestedAt)}</T></View>
      <T color={x.late ? c.bad : undefined}>{x.late ? `Was due ${dayOf(x.finishBy)}` : `Will be erased on ${dayOf(x.finishBy)}, ${left(x.daysLeft)}`}</T>
      {x.studios.map((z) => (z.outcome === 'handover' && !x.approvedAt ? <Pick key={z.id} label={`Who takes over ${z.name}`} value={picks[z.id] ?? z.to?.id} options={takers(z)} onChange={(v) => setPicks({ ...picks, [z.id]: v })} style={{ maxWidth: 360 }} /> : <View key={z.id}><T kind="strong">{z.name}</T><T kind="small">{studioFate(z)}</T></View>))}
      {x.approvedAt ? <T color={c.ok}>You approved it on {dayOf(x.approvedAt)}. {x.name} can still change their mind until the date.</T>
        : <Sure ask="Approve" sure={`Approve deleting ${x.name}'s account`} why={x.late || x.daysLeft < 1 ? 'It\'s erased right away, and nobody can bring it back.' : `Nothing is erased before ${dayOf(x.finishBy)}, and they can still change their mind until then.`} disabled={a.busy} onSure={approve} />}
      <ErrorNote error={a.error} />
    </View>
  );
}
function Days({ days, onDone }) {
  const [n, set] = useState(String(days)); const a = useAction(); const good = /^\d{1,2}$/.test(n) && Number(n) <= 90;
  return (
    <View style={{ gap: 4 }}><T kind="h2" accessibilityRole="header">How long an account is held</T><T kind="small">From 0 to 90 days. People who have already asked keep the date they were told.</T>
      <View style={s.line}><Field label="Days" value={n} onChangeText={(v) => set(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" inputMode="numeric" style={{ width: 90 }} /><Btn style={{ alignSelf: 'flex-end' }} disabled={!good || Number(n) === days || a.busy} onPress={() => a.run(async () => { await put('/api/admin/deletions/days', { days: Number(n) }); await onDone(); })}>Save</Btn></View><ErrorNote error={a.error} />
    </View>
  );
}

export function TermsPages({ d }) {
  const { terms, loadTerms } = useSession(); const a = useAction(); const [said, say] = useState(''); const [f, set] = useState({ version: todayIs(), termsUrl: terms?.termsUrl ?? '', privacyUrl: terms?.privacyUrl ?? '' }); const trouble = termsTrouble(f); const [tried, setTried] = useState(false);
  const publish = () => a.run(async () => { say(''); await post('/api/admin/terms', f); await loadTerms(); setTried(false); say('Saved. Everyone is asked to agree to these the next time they change something.'); });
  return (
    <View style={{ gap: 24, maxWidth: 620 }}>
      <View style={{ gap: 4 }}><T>Members agree to these before they add or change anything. Reading works without it.</T>{!isOn(d, 'terms') && <Off>Terms is switched off, so nobody is asked yet. The app never writes the terms: use the ones your lawyer approved.</Off>}</View>
      {terms && <View><T kind="h2" accessibilityRole="header">In use now</T><Fact k="Dated" v={dayOf(`${terms.version}T12:00:00`)} /><T><A href={terms.termsUrl}>Terms of use</A> and <A href={terms.privacyUrl}>privacy policy</A></T></View>}
      <View><T kind="h2" accessibilityRole="header">{terms ? 'Use new ones' : 'Add the terms'}</T>
        <DayField label="The date on them" value={f.version} onChange={(v) => set({ ...f, version: v })} style={{ maxWidth: 260 }} />
        <Field label="Address of the terms of use" value={f.termsUrl} onChangeText={(v) => set({ ...f, termsUrl: v.trim() })} autoCapitalize="none" autoCorrect={false} keyboardType="url" inputMode="url" placeholder="https://" />
        <Field label="Address of the privacy policy" value={f.privacyUrl} onChangeText={(v) => set({ ...f, privacyUrl: v.trim() })} autoCapitalize="none" autoCorrect={false} keyboardType="url" inputMode="url" placeholder="https://" />
        <View style={{ marginTop: 14, gap: 8 }}>{tried && trouble ? <T color={c.bad} accessibilityLiveRegion="polite">{trouble}</T> : null}
          {trouble ? <Btn small onPress={() => setTried(true)}>Use these terms</Btn> : <Sure ask="Use these terms" sure="Ask everyone to agree" why="Everyone, you included, has to agree to these before their next change." disabled={a.busy} onSure={publish} />}
          {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} /></View></View>
    </View>
  );
}
const s = StyleSheet.create({
  report: { gap: 10, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: c.soft, alignItems: 'flex-start' }, words: { alignSelf: 'stretch', padding: 12, borderRadius: 4, backgroundColor: c.raised }, line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, edge: { marginLeft: -12 },
});
