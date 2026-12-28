// One person's own page on a project: their profile, the deal memo, signing, and later their copy and their credit. Only they see it.
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import { get, post } from '../../lib/api';
import { COPIES, doing, memoLines, owedLine } from '../../lib/cast';
import { useAction, useLayout, useLoad } from '../../lib/hooks';
import { clock } from '../../lib/calls';
import { day } from '../../lib/schedule';
import { useSession } from '../../lib/session';
import { c } from '../../theme';
import { Agreement, SendLink, Tag, Track } from '../../components/CastParts';
import { TextConsent, useAddon } from '../../components/DayExtras';
import Flag from '../../components/Flag';
import { Check } from '../../components/forms';
import { Btn, ErrorNote, Fact, Field, Loading, T } from '../../components/ui';
import MyFestivals from '../../components/MyFestivals';
import MyOwed from '../../components/MyOwed';
import MyPay from '../../components/MyPay';
import MyPhoto from '../../components/MyPhoto';
import Workspace from '../../components/Workspace';

export default function Work() {
  const { id } = useLocalSearchParams(); const { me } = useSession(); const { layout } = useLayout(); const [room, setRoom] = useState(0); const a = useAction(); const [said, say] = useState(''); const [guardian, setGuardian] = useState(null);
  const r = useLoad(() => get(`/api/me/work/${id}`), [id]);
  // Their own profile, when they have one, so a phone number isn't typed for every film.
  const own = useLoad(() => (me.hasProfile ? get('/api/me/profile').then((x) => x.profile, () => null) : Promise.resolve(null)), [me.hasProfile]);
  const act = (path, body, word) => a.run(async () => { say(''); const out = await post(`/api/me/work/${id}/${path}`, body); say(word); await r.reload(); return out; });
  const back = { to: '/work', label: 'Back to my work' }; const wide = room >= 860;
  if (!r.data) return <Workspace title="My work" back={back}>{r.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />}</Workspace>;
  const { person: p, project, signatures, document } = r.data; const at = p.storedStatus; const x = { p, act, busy: a.busy, document }; const early = ['Invited', 'Profile complete'].includes(at);
  const now = (
    <View style={{ gap: 16 }}>
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
      {at === 'Profile complete' && <T>Your profile is in. The producer sends your deal memo next.</T>}
      {early && (own.loading ? <Loading /> : <Profile key={p.id} {...x} own={own.data} />)}
      {at === 'Memo sent' && <Answer {...x} />}
      {at === 'Memo agreed' && <Sign {...x} onSign={async (f) => { const out = await act('sign', f, 'Signed'); if (out?.guardianLink) setGuardian(out.guardianLink); }} />}
      {guardian && <SendLink intro="Email is off, so send this signing link to your guardian yourself." link={guardian} />}
      {at === 'Awaiting guardian' && <T>You signed. Your guardian, {p.guardianName}, signs next. Nothing counts as signed until they do.</T>}
      {at === 'Awaiting countersign' && <T>You signed. The producer countersigns next, and then the agreement counts for both of you.</T>}
      {['Signed', 'Wrapped'].includes(at) && <><MyFestivals id={id} /><Copies {...x} /></>}
      {at !== 'Invited' && <MyPhoto id={id} />}
      <MyDays id={id} /><MyPay id={id} title={project.title} /><MyOwed id={id} />
    </View>
  );
  const papers = (
    <View style={{ gap: 24 }}>
      {!early && <View><T kind="h2" accessibilityRole="header">Your deal memo</T>{memoLines(p).map(([k, v]) => <Fact key={k} k={k} v={v} />)}</View>}
      {!early && !['Signed', 'Wrapped'].includes(at) && <View><T kind="h2" accessibilityRole="header">When you get your copy</T>{p.delivery.items.map((i) => <Fact key={i.kind} k={i.kind === 'scenes' ? 'Scenes' : 'Full copy'} v={i.due ? owedLine(i) : `${i.kind === 'scenes' ? p.delivery.setting.scenesDays : p.delivery.setting.fullDays} days after ${i.triggerLabel}`} />)}</View>}
      <View style={{ gap: 6 }}><T kind="h2" accessibilityRole="header">Your agreement</T><Agreement document={document} signatures={signatures} /></View>
      <TextConsent id={id} phone={p.phone} />
      <Flag kind="project" id={project.id} what="this project" label="Report this project" style={{ marginLeft: -12 }} />
    </View>
  );
  const readFirst = !wide && ['Memo sent', 'Memo agreed'].includes(at); // one column: the memo and agreement come before the button that agrees to them
  return (
    <Workspace title={project.title} under="My work" back={back}>
      <ScrollView keyboardShouldPersistTaps="handled" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 48, gap: 22, width: '100%', maxWidth: 1040 }}>
        <View style={{ gap: 10, maxWidth: 620 }}><View><T kind="title" accessibilityRole="header">{project.title}</T><T>{doing(p)}, {project.type.toLowerCase()}</T></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 }}><Tag tone={p.tone}>{p.status}</Tag>{p.side && <Tag tone={p.sideTone}>{p.side}</Tag>}</View><Track stage={p.stage} named /></View>
        <View style={wide ? { flexDirection: 'row', gap: 40, alignItems: 'flex-start' } : { gap: 28 }}>{readFirst ? papers : <View style={wide && { flex: 1.25 }}>{now}</View>}{readFirst ? now : <View style={wide && { flex: 1 }}>{papers}</View>}</View>
      </ScrollView>
    </Workspace>
  );
}

/** The call sheets they were on, so they can show they worked that set. */
function MyDays({ id }) {
  const r = useAddon(`/api/me/work/${id}/days`, [id]); if (!r.data?.days.length) return null;
  return (
    <View>
      <T kind="h2" accessibilityRole="header">Your days on set</T><T kind="small">Each one opens the call sheet you were on, as it went out. Print it when you need to show you were there.</T>
      {r.data.days.map((d) => <Link key={d.id} href={`/call/${d.id}`} asChild><Pressable style={StyleSheet.flatten([s.dayRow])}><View style={{ flex: 1 }}><T kind="strong">Day {d.dayNumber}{d.date ? `, ${day(d.date)}` : ''}{d.unit ? `, ${d.unit}` : ''}</T><T kind="small">{[d.role, `${clock(d.call)} to ${clock(d.wrap)}`, d.location].filter(Boolean).join(', ')}</T></View>{d.confirmed && <Tag tone="ok">Confirmed</Tag>}</Pressable></Link>)}
    </View>
  );
}
function Profile({ p, act, busy, own }) {
  const [f, setF] = useState({ legalName: p.profile.legalName || p.name, phone: p.phone || own?.phone || '', imdb: p.profile.imdb || own?.imdb || '', noImdb: Boolean(p.profile.noImdb), address: p.profile.address || '', under18: p.isMinor, guardianName: p.guardianName || '', guardianEmail: p.guardianEmail || '' });
  const box = (k, label, q) => <Field label={label} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} autoCorrect={false} {...q} />;
  return (
    <View style={s.panel}>
      <T kind="h2" accessibilityRole="header">Your profile</T>
      {box('legalName', 'Legal name, as it goes on the agreement', { autoCapitalize: 'words', autoComplete: 'name' })}{box('phone', 'Phone', { keyboardType: 'phone-pad', autoComplete: 'tel' })}{box('address', 'Mailing address', { autoCapitalize: 'words' })}
      {!f.noImdb && box('imdb', 'IMDb page', { keyboardType: 'url', autoCapitalize: 'none', placeholder: 'https://www.imdb.com/name/' })}
      <View style={{ marginTop: 8 }}><Check label="No IMDb page yet" on={f.noImdb} onChange={(noImdb) => setF({ ...f, noImdb, ...(noImdb ? { imdb: '' } : {}) })} /><Check label="I'm under 18" on={f.under18} onChange={(under18) => setF({ ...f, under18 })} /></View>
      {f.under18 && <><T kind="small">Your parent or guardian signs with you.</T>{box('guardianName', 'Guardian\'s name', { autoCapitalize: 'words' })}{box('guardianEmail', 'Guardian\'s email', { keyboardType: 'email-address', autoCapitalize: 'none' })}</>}
      <Btn main={p.storedStatus === 'Invited'} style={{ marginTop: 16 }} disabled={busy || f.legalName.trim().length < 2} onPress={() => act('profile', f, 'Profile saved')}>{p.storedStatus === 'Invited' ? 'Save profile' : 'Save changes'}</Btn>
    </View>
  );
}
function Answer({ act, busy }) {
  const [words, setWords] = useState('');
  return (
    <View style={s.panel}>
      <T kind="h2" accessibilityRole="header">Your deal memo is ready</T><T style={{ marginVertical: 8 }}>Read the memo and the agreement on this page before you agree.</T>
      <Btn main disabled={busy} onPress={() => act('memo', { agree: true }, 'You agreed to the memo')}>I agree to this memo</Btn>
      <Field label="Or ask for a change" multiline maxLength={1000} value={words} onChangeText={setWords} style={{ marginTop: 20 }} />
      <Btn style={{ marginTop: 10 }} disabled={busy || !words.trim()} onPress={async () => { if (await act('memo', { comment: words }, 'Sent to the producer')) setWords(''); }}>Send to the producer</Btn>
    </View>
  );
}
function Sign({ p, busy, onSign }) {
  const legal = p.profile.legalName || p.name; const [typedName, setName] = useState(''); const [confirm, setConfirm] = useState(false);
  return (
    <View style={s.panel}>
      <T kind="h2" accessibilityRole="header">Sign your agreement</T><T style={{ marginTop: 6 }}>Read the agreement on this page first. Then type your legal name, {legal}, exactly.</T>
      <Field label="Your legal name" value={typedName} onChangeText={setName} autoCapitalize="words" autoCorrect={false} />
      <Check label="I have read and agree to sign this agreement." on={confirm} onChange={setConfirm} />
      {p.isMinor && <T kind="small">Because you're under 18, {p.guardianName} signs too.</T>}
      <Btn main style={{ marginTop: 12 }} disabled={busy || !confirm || !typedName.trim()} onPress={() => onSign({ typedName, confirm })}>Sign</Btn>
    </View>
  );
}
function Copies({ p, act, busy }) {
  const [problem, setProblem] = useState(null); const { items } = p.delivery; const late = items.some((i) => i.deliveredLate) && !items.some((i) => i.late);
  return (
    <View style={s.panel}>
      <T kind="h2" accessibilityRole="header">Your copy</T>
      <View>{items.map((i) => <Fact key={i.kind} k={i.kind === 'scenes' ? 'Scenes' : 'Full copy'} v={i.deliveredAt ? `Delivered ${day(i.deliveredAt)}` : owedLine(i)} />)}</View>
      {p.deliveries.map((d) => (
        <View key={d.id} style={s.copy}>
          <View style={s.line}><View style={{ flexGrow: 1 }}><T kind="strong">{d.kind === 'unfinished' ? 'Unfinished cut' : COPIES.find(([k]) => k === d.kind)?.[1]}</T><T kind="small">Sent {day(d.delivered_at)}</T></View><Btn small accessibilityRole="link" onPress={() => Linking.openURL(d.link)}>Open the files</Btn></View>
          {d.received_at ? <Tag tone="ok">You have it</Tag> : <>
            {d.problem ? <T kind="small">You told the producer: {d.problem}</T> : null}
            <View style={s.line}><Btn small main disabled={busy} onPress={() => act('receipt', { deliveryId: d.id }, 'Thanks. The producer can see you have it.')}>I got it</Btn>{problem?.id !== d.id && <Btn small quiet onPress={() => setProblem({ id: d.id, words: '' })}>Something's wrong</Btn>}</View>
            {problem?.id === d.id && <View style={{ gap: 8 }}><Field label="What's wrong with it?" value={problem.words} maxLength={500} onChangeText={(words) => setProblem({ ...problem, words })} style={{ marginTop: 0 }} /><View style={s.line}><Btn small disabled={busy || !problem.words.trim()} onPress={async () => { if (await act('receipt', { deliveryId: d.id, problem: problem.words }, 'Sent to the producer')) setProblem(null); }}>Tell the producer</Btn><Btn small quiet onPress={() => setProblem(null)}>Cancel</Btn></View></View>}</>}
        </View>
      ))}
      {p.kind === 'actor' && late && p.side === 'Deadline missed' && <View style={s.copy}><T kind="strong">Your copy arrived late</T><T>Under your agreement, the producer's use of your image was paused. You can restore it now.</T><Btn disabled={busy} onPress={() => act('restore', {}, 'Image use restored')}>Restore image use</Btn></View>}
      {p.credit?.submitted && !p.credit?.live && <View style={s.copy}><T>The producer submitted your credit. Tell them once you can see it.</T><Btn disabled={busy} onPress={() => act('credit-live', {}, 'Thanks. That finishes this project.')}>My credit is live</Btn></View>}
    </View>
  );
}
const s = StyleSheet.create({
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.soft },
  panel: { padding: 16, borderRadius: 6, backgroundColor: c.head }, copy: { gap: 10, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.line, marginTop: 6 }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
