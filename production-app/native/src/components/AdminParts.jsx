// The parts of Super Admin. Each reads the same answer from the server, and everything changed here goes in the activity log.
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { del, get, post, put } from '../lib/api';
import { many, when } from '../lib/calls';
import { useAction, useLayout, useLoad } from '../lib/hooks';
import { day } from '../lib/schedule';
import { useSession } from '../lib/session';
import { c } from '../theme';
import { DayField } from './forms';
import { Avatar, Btn, ErrorNote, Field, Loading, T, Toggle } from './ui';

const GROUPS = [['core', 'Always on'], ['mvp', 'The first version'], ['phase2', 'Added since'], ['service', 'Services and access'], ['later', 'Not built yet, or built early']];

export function Switches({ d, reload }) {
  const { reload: again, loadTerms } = useSession(); const a = useAction(); const [said, say] = useState('');
  const flip = (m) => (enabled) => a.run(async () => { await put(`/api/admin/modules/${m.id}`, { enabled }); await reload(); if (['invite_only', 'my_dashboard', 'studio_list', 'activity_log', 'account_delete', 'safety', 'terms'].includes(m.id)) again(); if (m.id === 'terms') loadTerms(); });
  return (
    <View>
      <T>Switching a module on makes it available to every project. A producer can still switch it off for theirs. New ones start off.</T><ErrorNote error={a.error} />
      {GROUPS.map(([g, title]) => { const list = d.modules.filter((m) => m.phase === g); return list.length > 0 && <View key={g} style={{ marginTop: 22 }}><T kind="h2" accessibilityRole="header">{title}</T>{list.map((m) => <View key={m.id} style={s.row}><T kind="strong" style={{ flex: 1 }}>{m.label}</T><Toggle label={m.label} on={m.enabled} disabled={g === 'core' || a.busy} onChange={flip(m)} /></View>)}</View>; })}
      <View style={{ marginTop: 28, gap: 8 }}><T kind="h2" accessibilityRole="header">Reminders</T><T>They go out once a day by themselves. This sends today's now, to anyone who hasn't had theirs.</T><Btn small disabled={a.busy} onPress={() => a.run(async () => { const o = await post('/api/admin/reminders'); say(o.queued ? `${many(o.queued, 'reminder')} ready to go` : 'Nobody is due a reminder today'); })}>Run today's reminders</Btn>{said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}</View>
    </View>
  );
}

export function Access() {
  const { reload: again } = useSession(); const a = useAction(); const r = useLoad(() => get('/api/admin/access'), []); const [email, setEmail] = useState(''); const [said, say] = useState('');
  if (!r.data) return r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />;
  const { inviteOnly, waiting, letIn, invited } = r.data; const act = (fn, word) => a.run(async () => { say(''); await fn(); say(word); await r.reload(); again(); }); const decide = (u, action, word) => act(() => put(`/api/admin/access/${u.id}`, { action }), word);
  const invite = () => a.run(async () => { say(''); const o = await post('/api/admin/access/invites', { email: email.trim() }); setEmail(''); say(o.joined ? 'They can start a studio now' : 'Invited. They get in when they sign in with that address.'); await r.reload(); });
  return (
    <View style={{ gap: 28 }}>
      <View><T>{inviteOnly ? 'Starting a studio is by invitation. Cast, crew and teammates still come in through their own invites.' : 'Any collective member can start a studio. To make it by invitation, switch Invite only on under Module switches.'}</T><ErrorNote error={a.error} />{said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 8 }}>{said}</T> : null}</View>
      <View><T kind="h2" accessibilityRole="header">Waiting for an answer</T>{!waiting.length && <T>Nobody is waiting.</T>}
        {waiting.map((u) => <Who key={u.id} name={u.name} line={`${u.email}, asked ${day(u.requested_at)}`} more={u.request_note}><Btn small main disabled={a.busy} onPress={() => decide(u, 'let_in', `${u.name} can start a studio now`)}>Let in</Btn><Btn small quiet disabled={a.busy} accessibilityLabel={`Dismiss ${u.name}'s request`} onPress={() => decide(u, 'dismiss', 'Dismissed. They can ask again.')}>Dismiss</Btn></Who>)}</View>
      <View><T kind="h2" accessibilityRole="header">Invite someone</T><T>The app doesn't email them. Tell them to sign in with this address.</T>
        <View style={s.ask}><Field label="Their email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={email} onChangeText={setEmail} onSubmitEditing={() => email.trim() && invite()} style={{ flexGrow: 1, flexBasis: 240 }} /><Btn style={{ alignSelf: 'flex-end' }} disabled={a.busy || !email.trim()} onPress={invite}>Invite</Btn></View></View>
      <View><T kind="h2" accessibilityRole="header">Who can start a studio</T>{!letIn.length && !invited.length && <T>Nobody yet.</T>}
        {letIn.map((u) => <Who key={u.id} name={u.name} line={u.email}><Sure small ask="Remove" sure={`Remove ${u.name}`} disabled={a.busy} onSure={() => decide(u, 'remove', `${u.name} can't start new studios. The ones they have stay.`)} /></Who>)}
        {invited.map((i) => <Who key={i.email} name={i.email} line="Invited, hasn't signed in yet"><Btn small quiet disabled={a.busy} accessibilityLabel={`Cancel the invite for ${i.email}`} onPress={() => act(() => del(`/api/admin/access/invites?email=${encodeURIComponent(i.email)}`), 'Invite cancelled')}>Cancel</Btn></Who>)}</View>
    </View>
  );
}

export function AllStudios({ d, open, log }) {
  const wide = useWindowDimensions().width >= 600; const has = (x, gap) => `${many(x.projects, 'project')}${gap}${many(x.team, 'person', 'people')} on the team`;
  return (
    <View><T style={{ marginBottom: 10 }}>Opening someone else's studio from here is as Super Admin, and what you change in it is logged.</T>
      {d.studios.map((x) => <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Pressable accessibilityRole="link" onPress={() => open(`/studio/${x.id}`)} style={({ hovered }) => [s.row, { flex: 1 }, hovered && { backgroundColor: c.head }]}><View style={{ flex: 1 }}><T kind="strong">{x.name}</T><T kind="small">Owner: {x.owner_name}</T>{!wide && <T kind="small">{has(x, ', ')}</T>}</View>{wide && <T kind="small" style={{ textAlign: 'right' }}>{has(x, '\n')}</T>}</Pressable>{log && <Btn small quiet style={{ alignSelf: 'center' }} accessibilityLabel={`What's been done in ${x.name}`} onPress={() => open(`/admin/activity?studio=${x.id}`)}>Activity</Btn>}</View>)}
      {!d.studios.length && <T style={{ marginTop: 10 }}>No studios yet.</T>}
    </View>
  );
}

export function AllPeople({ d, me, reload, log, open }) {
  const [q, setQ] = useState(''); const find = q.trim().toLowerCase(); const list = d.users.filter((u) => !find || `${u.name} ${u.email}`.toLowerCase().includes(find));
  return <View>{d.users.length > 5 && <Field label="Find someone" value={q} onChangeText={setQ} autoCorrect={false} autoCapitalize="none" placeholder="Name or email" />}<View style={{ marginTop: 10 }}>{list.map((u) => <Person key={u.id} u={u} me={me} reload={reload} see={log && (() => open(`/admin/activity?person=${u.id}`))} />)}</View>{!list.length && <T>Nobody matches "{q}".</T>}</View>;
}
function Person({ u, me, reload, see }) {
  const [open, setOpen] = useState(false); const a = useAction(); const admin = u.role === 'super_admin'; const paid = u.paid_until?.slice(0, 10) || ''; const [until, setUntil] = useState(paid); const change = (b) => a.run(async () => { await put(`/api/admin/users/${u.id}`, b); await reload(); });
  return (
    <View style={s.person}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(!open)} style={({ hovered }) => [s.head, hovered && { backgroundColor: c.head }]}><Avatar name={u.name} /><View style={{ flex: 1, minWidth: 0 }}><T kind="strong" numberOfLines={1}>{u.name}{u.id === me.id ? ' (you)' : ''}</T><T kind="small" numberOfLines={1}>{u.email}</T></View><T kind="small" color={admin ? c.gold : undefined}>{admin ? 'Super Admin' : u.source === 'community' ? 'Member' : 'Signs in by email'}</T></Pressable>
      {open && (
        <View style={s.more}>
          <T kind="small">Last here {when(u.last_seen_at)}</T>{see && <Btn small onPress={see}>See what they've done</Btn>}
          {u.source !== 'community' && !admin && <View style={s.ask}><DayField label="Can start studios until" value={until} onChange={setUntil} style={{ flexGrow: 1, flexBasis: 200 }} /><Btn small disabled={a.busy || until === paid} onPress={() => change({ paidUntil: until || null })}>Save the date</Btn></View>}
          {u.id === me.id ? <T kind="small">Another Super Admin can change your access.</T> : admin
            ? <Sure ask="Take away Super Admin" sure={`Take it away from ${u.name}`} disabled={a.busy} onSure={() => change({ role: 'user' })} />
            : <Sure ask="Make them a Super Admin" sure={`Give ${u.name} everything`} why="They'll be able to open and change every studio, person and switch in the app." disabled={a.busy} onSure={() => change({ role: 'super_admin' })} />}
          <ErrorNote error={a.error} />
        </View>
      )}
    </View>
  );
}

const plain = (action) => { const w = action.replace(/^admin_/, '').replace(/_/g, ' '); return w[0].toUpperCase() + w.slice(1); };
export function Activity({ d }) {
  const [more, show] = useState(40); const { layout } = useLayout(); const studio = (id) => d.studios.find((x) => x.id === id)?.name;
  return (
    <View><T style={{ marginBottom: 10 }}>The latest {d.activity.length} things done in the app, newest first.</T>
      {d.activity.slice(0, more).map((x, i) => <View key={i} style={[s.row, layout === 'compact' && { flexDirection: 'column', alignItems: 'flex-start', gap: 0 }]}><View style={{ flex: layout === 'compact' ? undefined : 1 }}><T><T kind="strong">{x.actor_name || 'A guardian'}</T>  {plain(x.action)}{x.detail?.person ? `: ${x.detail.person}` : x.detail?.name ? `: ${x.detail.name}` : ''}</T><T kind="small">{[studio(x.studio_id), x.action.startsWith('admin_') && 'as Super Admin'].filter(Boolean).join(', ')}</T></View><T kind="small">{when(x.at)}</T></View>)}
      {d.activity.length > more && <Btn small style={{ marginTop: 14 }} onPress={() => show(more + 60)}>Show more</Btn>}
    </View>
  );
}

/** Something that takes a second press, with what it does said in between. */
export function Sure({ ask, sure, why, onSure, disabled, small }) {
  const [on, set] = useState(false);
  if (!on) return <Btn small quiet={small} disabled={disabled} onPress={() => set(true)}>{ask}</Btn>;
  return <View style={{ gap: 8, flexShrink: 1 }}>{why && <T>{why}</T>}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Btn small main disabled={disabled} onPress={() => { set(false); onSure(); }}>{sure}</Btn><Btn small quiet onPress={() => set(false)}>Keep as is</Btn></View></View>;
}
export const Who = ({ name, line, more, children }) => <View style={[s.row, { flexWrap: 'wrap' }]}><View style={{ flexGrow: 1, flexBasis: 200, flexShrink: 1 }}><T kind="strong">{name}</T><T kind="small">{line}</T>{more ? <T style={{ marginTop: 4 }}>{more}</T> : null}</View><View style={{ flexDirection: 'row', gap: 6, flexShrink: 1 }}>{children}</View></View>;
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.soft }, ask: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' },
  person: { borderBottomWidth: 1, borderBottomColor: c.soft }, head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 }, more: { paddingLeft: 44, paddingBottom: 18, gap: 12, alignItems: 'flex-start' },
});
