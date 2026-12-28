// What the panel on the right says about a project, and who is on the studio's team.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { del, post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { day, span } from '../lib/schedule';
import { useSession } from '../lib/session';
import { c } from '../theme';
import Flag from './Flag';
import { Icon } from './icons';
import { Avatar, Btn, Choice, ErrorNote, Fact, Field, T } from './ui';

const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1) : '');

export function ProjectFacts({ project, people, role, openable }) {
  const router = useRouter();
  if (!project) return <T kind="small">Choose a project to see its details here.</T>;
  const d = project.dates ?? {};
  return (
    <View>
      <T kind="h2">{project.title}</T>
      <View style={{ marginTop: 8 }}>
        <Fact k="Type" v={project.type} /><Fact k="Phase" v={project.status} />
        <Fact k="Shoot" v={d.shootStart ? span(d.shootStart, d.shootEnd) : 'No dates yet'} />
        <Fact k="Picture lock" v={day(d.lock)} />
        {people !== undefined && <Fact k="Cast and crew" v={String(people)} />}
        {project.settings && <Fact k="Signing" v={project.settings.signing === 'docusign' ? 'DocuSign' : 'In the app'} />}
        <Fact k="Your role" v={cap(role)} />
      </View>
      {openable && <Btn main style={{ marginTop: 14 }} onPress={() => router.push(`/project/${project.id}`)}>Open project</Btn>}
    </View>
  );
}

export function Team({ studioId, data, onChanged }) {
  const { role, asAdmin, team, invites } = data; const { me } = useSession();
  const canManage = asAdmin || ['owner', 'producer'].includes(role); const canRemove = asAdmin || role === 'owner';
  const [email, setEmail] = useState(''); const [title, setTitle] = useState(''); const [as, setAs] = useState('editor'); const [said, setSaid] = useState('');
  const a = useAction();
  const add = () => a.run(async () => { setSaid(''); const r = await post(`/api/studios/${studioId}/team`, { email: email.trim(), role: as, title: title.trim() }); setEmail(''); setTitle(''); setSaid(r.joined ? 'Added to the studio.' : 'Invited. They join when they sign in.'); onChanged(); });
  const row = (key, name, line, remove, say, who) => (
    <View key={key} style={s.person}>
      <Avatar name={name} /><View style={{ flex: 1, minWidth: 0 }}><T kind="strong" numberOfLines={1}>{name}</T><T kind="small" numberOfLines={1}>{line}</T></View>
      {who && <Flag kind="person" id={who} what={name} person={{ id: who, name }} />}
      {remove && <Pressable accessibilityRole="button" accessibilityLabel={say} hitSlop={12} disabled={a.busy} onPress={() => a.run(async () => { await remove(); onChanged(); })}><Icon name="close" size={16} color={c.muted} /></Pressable>}
    </View>
  );
  return (
    <View>
      {team.map((t) => row(t.user_id, t.name, t.title && t.title.toLowerCase() !== t.role ? `${t.title}, ${t.role}` : cap(t.role), canRemove && t.role !== 'owner' && t.user_id !== me.id ? () => del(`/api/studios/${studioId}/team/${t.user_id}`) : null, `Remove ${t.name}`, t.user_id))}
      {invites.map((i) => row(i.email, i.email, `Invited as ${i.role}`, canManage ? () => del(`/api/studios/${studioId}/invites?email=${encodeURIComponent(i.email)}`) : null, `Cancel invite for ${i.email}`))}
      {canManage && (
        <View style={s.add}>
          <T kind="strong">Add a teammate</T>
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="off" inputMode="email" />
          <Field label="Title (optional)" value={title} onChangeText={setTitle} placeholder="1st AD" />
          <View style={{ marginVertical: 12 }}><Choice label="Role" value={as} onChange={setAs} options={[['producer', 'Producer'], ['editor', 'Editor'], ['viewer', 'Viewer']]} /></View>
          <Btn disabled={a.busy || !email.includes('@')} onPress={add}>{a.busy ? 'Adding…' : 'Add'}</Btn>
          {said ? <T kind="small" accessibilityLiveRegion="polite" style={{ marginTop: 8 }}>{said}</T> : null}
        </View>
      )}
      <ErrorNote error={a.error} />
      <T kind="small" style={{ marginTop: 18 }}>Only this team can see the studio. Cast and crew see just their own page on a project. Super Admins can open every studio, and what they change is logged.</T>
      {role !== 'owner' && <Flag kind="studio" id={studioId} what="this studio" label="Report this studio" style={{ marginTop: 6, marginLeft: -12 }} />}
    </View>
  );
}
const s = StyleSheet.create({ person: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48 }, add: { marginTop: 14, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line } });
