// The panel beside casting: a role with the pages to read and everyone reading for it, or a person with their tape, their time and what
// the team thought of them.
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as C from '../../../web/src/lib/casting.js';
import { post } from '../lib/api';
import { clock } from '../lib/calls';
import { inviteFor, onList, sidesLine, sidesPage } from '../lib/casting';
import { useAction } from '../lib/hooks';
import { printPage } from '../lib/print';
import { pagesOf } from '../lib/scenes';
import { c } from '../theme';
import { passOn, SendLink } from './CastParts';
import { Face, filmOf, marksLine, SAY_TINT, UnionFirst, useCastingBeside } from './Casting';
import { Check, DayField, TimeField } from './forms';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const castingTitle = (o) => (o.kind === 'role' ? 'Role' : 'Audition');
export default function CastingCard({ x, open }) {
  const p = useCastingBeside(x); if (!p.now || !p.all) return <Loading />;
  if (open.kind === 'role') { const r = p.now.roles.find((y) => y.id === open.id); return r ? <Role key={r.id} x={x} p={p} r={r} /> : <T>That role isn't here any more.</T>; }
  const t = p.now.tries.find((y) => y.id === open.id); return t ? <Try key={t.id} x={x} p={p} t={t} /> : <T>That person isn't here any more.</T>;
}
const Off = ({ children, onPress }) => <Btn small quiet style={{ marginLeft: -12 }} onPress={onPress}>{children}</Btn>;

function Role({ x, p, r }) {
  const { now, all } = p; const a = useAction(); const type = (more) => p.d.change((n) => C.setRole(n, r.id, more)); const set = (more, say) => p.act(C.setRole(p.d.get().now, r.id, more), say); const inScenes = C.scenesFor(r.name, all.scenes); const sides = C.sidesOf(r, all.scenes); const read = C.readersOf(now, r); const got = C.whoHas(now, r);
  const about = C.aboutOf(all.people.find((q) => C.sameName(q.name, r.name))); const flip = (n) => { const at = sides.map((q) => q.number); set({ scenes: at.includes(n) ? at.filter((q) => q !== n) : [...at, n] }, 'changing the pages to read'); };
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 12 }}><Field label="Role" value={r.name} maxLength={C.LIMITS.name} placeholder="The night baker" onChangeText={(name) => type({ name })} style={{ marginTop: 0 }} />
        <Chips>{C.TYPES.map((k) => <Chip key={k} on={r.type === k} onPress={() => set({ type: k }, 'changing the size of the role')}>{k}</Chip>)}</Chips>
        <Field label="What the notice says about them" value={r.about} maxLength={C.LIMITS.about} multiline placeholder="Age, manner, what they want" onChangeText={(v) => type({ about: v })} style={{ marginTop: 0 }} />
        {about && about !== r.about.trim() ? <Off onPress={() => set({ about }, 'using the character bible')}>Use what the character bible says</Off> : null}</View>
      <View style={s.part}><T kind="h2" accessibilityRole="header">Pages to read</T>
        {inScenes.length ? <><T kind="small">{sides.length ? `${sidesLine(sides)}.` : 'No scenes picked, so there\'s nothing to read.'} {r.scenes === null ? 'These are the scenes where they say the most. Change them if others show more.' : ''}</T>
          <View>{inScenes.map(({ s: q, words }) => <Check key={q.id} label={`${q.number}. ${q.heading}, ${pagesOf(q.eighths)} ${q.eighths > 8 ? 'pages' : 'page'}${words ? '' : ', no lines'}`} on={sides.some((z) => z.number === q.number)} onChange={() => flip(q.number)} />)}</View>
          <View style={s.line}><Btn disabled={!sides.length || a.busy} onPress={() => a.run(async () => { await printPage(sidesPage(r, sides, all.film.title)); })}>Print or save the pages</Btn>{r.scenes !== null && <Off onPress={() => set({ scenes: null }, 'going back to the suggested pages')}>Go back to the suggested ones</Off>}</View><ErrorNote error={a.error} /></>
          : <T kind="small">{all.scenes.length ? `Nobody called ${r.name || 'this'} is in the script. Use the name the script uses and their scenes show up here.` : 'Their scenes show up here once the script is in Script & Breakdown.'}</T>}</View>
      <View style={s.part}><T kind="h2" accessibilityRole="header">Reading for it</T>
        {read.map((t) => { const marks = C.marksFor(now, t.id); const on = t.id === r.who; return (
          <View key={t.id} style={s.reader}><Pressable accessibilityRole="button" onPress={() => x.card.show({ kind: 'try', id: t.id })} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Face t={t} marks={marks} on={on} size={36} /><View style={{ flex: 1 }}><T kind="strong">{t.name || 'No name yet'}</T><T kind="small">{on ? 'Has the part' : marksLine(marks) || 'Nobody has said yet'}</T></View></Pressable>
            <Btn small quiet={on} accessibilityLabel={on ? `Take the part back from ${t.name}` : `Give ${t.name} the part`} onPress={() => set({ who: on ? '' : t.id }, on ? 'taking the part back' : `giving ${t.name || 'someone'} the part`)}>{on ? 'Take it back' : 'Give them the part'}</Btn></View>); })}
        {!read.length && <T kind="small">Nobody yet.</T>}
        <Btn small onPress={() => { const t = C.newTry({ roles: [r.id] }); p.act({ tries: [...now.tries, t] }, 'adding someone'); x.card.show({ kind: 'try', id: t.id }); }}>Add someone for this role</Btn>
        {got && <UnionFirst x={x} all={all} names={got.union === 'yes' ? [got.name] : []} />}</View>
      <Off onPress={() => { p.act(C.dropRole(p.d.get().now, r.id), `taking out ${r.name || 'a role'}`); x.card.show(null); }}>Take this role out</Off>
    </View>
  );
}

function Try({ x, p, t }) {
  const { now, all } = p; const type = (more) => p.d.change((n) => C.setTry(n, t.id, more)); const set = (more, say) => p.act(C.setTry(p.d.get().now, t.id, more), say); const [said, say] = useState(''); const marks = C.marksFor(now, t.id); const mine = marks.find((m) => m.id === `${t.id}|${all.me.id}`); const tape = C.linkOf(t.tape); const live = ['live', 'person'].includes(t.way); const meet = C.linkOf(t.where);
  const mark = (more, word) => (word ? p.act(C.setMark(p.d.get().now, t.id, all.me, more), word) : p.d.change((n) => C.setMark(n, t.id, all.me, more))); const roles = now.roles.filter((r) => t.roles.includes(r.id)); const has = now.roles.filter((r) => r.who === t.id);
  const [had] = useState(has.length > 0);   // given just now, the next step opens where the button was. Otherwise it's the first thing on the card
  const words = () => C.askText(t, { title: all.film.title, dates: all.film.dates, roles, time: t.at !== null ? clock(t.at) : '' });
  return (
    <View style={{ gap: 18 }}>
      {had && has.length > 0 && <Got x={x} p={p} t={t} has={has} />}
      <View style={{ gap: 12 }}><Field label="Name" value={t.name} maxLength={C.LIMITS.name} onChangeText={(name) => type({ name })} style={{ marginTop: 0 }} />
        <Check label="They're under 18" on={t.minor} onChange={(minor) => set({ minor, ...(minor ? { email: '', phone: '' } : { guardian: '', guardianEmail: '' }) }, minor ? 'marking them as under 18' : 'marking them as 18 or over')} />
        {t.minor ? <><T kind="small">Everything goes through their parent or guardian. A child's own phone and email aren't kept here.</T><Field label="Parent or guardian" value={t.guardian} maxLength={C.LIMITS.name} onChangeText={(guardian) => type({ guardian })} style={{ marginTop: 0 }} /><Field label="Their email" value={t.guardianEmail} maxLength={200} autoCapitalize="none" keyboardType="email-address" onChangeText={(guardianEmail) => type({ guardianEmail })} style={{ marginTop: 0 }} /></>
          : <><Field label="Email" value={t.email} maxLength={200} autoCapitalize="none" keyboardType="email-address" onChangeText={(email) => type({ email })} style={{ marginTop: 0 }} /><Field label="Phone" value={t.phone} maxLength={40} keyboardType="phone-pad" onChangeText={(phone) => type({ phone })} style={{ marginTop: 0 }} /></>}
        {now.roles.length > 0 && <View style={{ gap: 6 }}><T kind="small">Reading for</T><Chips>{now.roles.map((r) => <Chip key={r.id} on={t.roles.includes(r.id)} onPress={() => set({ roles: t.roles.includes(r.id) ? t.roles.filter((q) => q !== r.id) : [...t.roles, r.id] }, 'changing the part')}>{r.name || 'No name yet'}</Chip>)}</Chips></View>}
        <View style={{ gap: 6 }}><T kind="small">In the actors' union?</T><Choice label="In the actors' union" options={C.UNIONS} value={t.union} onChange={(union) => set({ union }, 'changing the union answer')} /></View></View>
      <View style={s.part}><T kind="h2" accessibilityRole="header">The audition</T>
        <Chips>{C.WAYS.slice(1).map(([k, l]) => <Chip key={k} on={t.way === k} onPress={() => set({ way: t.way === k ? '' : k }, 'changing how they audition')}>{l}</Chip>)}</Chips>
        {live && <><View style={{ flexDirection: 'row', gap: 10 }}><DayField label="Day" value={t.on} onChange={(on) => set({ on }, 'changing the day')} clearable style={{ flex: 1.3 }} /><TimeField label="Time" value={t.at} onChange={(at) => set({ at }, 'changing the time')} near={1080} bare clearable style={{ flex: 1 }} /></View>
          <Field label={t.way === 'live' ? 'Video call link' : 'Address'} value={t.where} maxLength={C.LIMITS.link} autoCapitalize="none" placeholder={t.way === 'live' ? 'Your own Zoom, Meet or FaceTime link' : 'Where they come to'} onChangeText={(where) => type({ where })} style={{ marginTop: 0 }} />{t.way === 'live' && meet ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(meet)}>Join the call</Btn> : null}
          <Check label={t.minor ? 'Their parent or guardian said yes to being recorded' : 'They said yes to being recorded'} on={t.record} onChange={(record) => set({ record }, 'changing the recording answer')} />{!t.record && <T kind="small">Ask before you record. Some places make it a rule.</T>}</>}
        {t.way !== '' && <><Field label={live ? 'Link to the recording' : 'Link to their tape'} value={t.tape} maxLength={C.LIMITS.link} autoCapitalize="none" keyboardType="url" placeholder="Drive, Dropbox, Vimeo or YouTube" onChangeText={(v) => type({ tape: v })} hint={t.tape.trim() && !tape ? 'That doesn\'t look like a web address.' : undefined} style={{ marginTop: 0 }} />{tape ? <Btn main={!mine?.say} accessibilityRole="link" onPress={() => Linking.openURL(tape)}>Watch it</Btn> : null}</>}
        {t.way !== '' && !tape && <View style={s.line}><Btn small onPress={async () => say(await passOn(words()))}>{Platform.OS === 'web' ? 'Copy a message to them' : 'Send them a message'}</Btn>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : <T kind="small" style={{ flexShrink: 1 }}>It asks them to read, with the dates. Attach their pages.</T>}</View>}</View>
      <View style={s.part}><T kind="h2" accessibilityRole="header">What you thought</T>
        <Choice label="What you thought" options={C.SAYS} value={mine?.say ?? ''} onChange={(v) => mark({ say: mine?.say === v ? '' : v }, 'changing what you thought')} />
        <Field label="Your note" value={mine?.note ?? ''} maxLength={C.LIMITS.note} multiline placeholder="What worked, and what you'd ask them to try" onChangeText={(note) => mark({ note })} style={{ marginTop: 0 }} />
        {marks.filter((m) => m !== mine).map((m) => <View key={m.id} style={s.said}><View style={[s.dot, { backgroundColor: SAY_TINT[m.say] ?? c.faint }]} /><View style={{ flex: 1 }}><T kind="strong">{m.by || 'A teammate'}{m.say ? `: ${m.say}` : ''}</T>{m.note ? <T>{m.note}</T> : null}</View></View>)}
        {roles.filter((r) => r.who !== t.id).map((r) => <Btn key={r.id} onPress={() => p.act(C.setRole(p.d.get().now, r.id, { who: t.id }), `giving ${t.name || 'someone'} the part`)}>{r.who ? `Give them ${r.name || 'the part'} instead of ${C.whoHas(now, r)?.name || 'someone else'}` : `Give them the part of ${r.name || 'this role'}`}</Btn>)}</View>
      {!had && has.length > 0 && <Got x={x} p={p} t={t} has={has} />}
      <Off onPress={() => { p.act(C.dropTry(p.d.get().now, t.id), `taking off ${t.name || 'someone'}`); x.card.show(null); }}>Take them off, with everything about them</Off>
    </View>
  );
}

/** They have the part. The cast list is the next stop: the invite, the deal memo and the agreement are made from there. */
function Got({ x, p, t, has }) {
  const { all } = p; const a = useAction(); const router = useRouter(); const [link, setLink] = useState(''); const on = onList(t, all.cast); const lack = C.missingFor(t); const names = has.map((r) => r.name || 'the part').join(' and ');
  const add = () => a.run(async () => { await p.d.save(); const r = await post(`/api/projects/${x.project.id}/people`, inviteFor(t, { ...has[0], name: has.map((q) => q.name).join(' / ') })); setLink(r.inviteLink ?? ''); await p.d.reload(); });
  return (
    <View style={s.got}><T kind="h2">They're playing {names}</T>
      <UnionFirst x={x} all={all} names={t.union === 'yes' ? [t.name || 'they'] : []} />
      {!all.castOn ? <T kind="small">Cast & Crew is switched off, so there's no cast list to add them to.</T> : on ? <><T>On the cast list. {on.status === 'Invited' ? 'They\'ve been invited to fill in their details.' : `Where they are: ${on.status.toLowerCase()}.`}</T>{x.has('cast') && <Btn small onPress={() => x.go('cast', { id: on.id })}>Open their deal memo</Btn>}</>
        : t.minor ? <><T>Add them in Cast & Crew. Their parent or guardian signs beside them.</T>{x.has('cast') && <Btn small onPress={() => router.navigate(x.to('cast'))}>Open Cast & Crew</Btn>}</>
          : <><T>{lack ? `Add ${lack} below, and they can go on the cast list.` : 'Put them on the cast list. They get an invite to fill in their details, and their deal memo and agreement start there.'}</T><Btn main disabled={Boolean(lack) || a.busy} onPress={add}>Add them to the cast list</Btn></>}
      {link ? <SendLink intro="This is their invite. Send it to them if email is off." link={link} /> : null}<ErrorNote error={a.error} /></View>
  );
}
const s = StyleSheet.create({
  part: { gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, reader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  said: { flexDirection: 'row', gap: 10, paddingVertical: 4 }, dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 }, got: { gap: 10, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.gold, backgroundColor: c.goldWash },
});
