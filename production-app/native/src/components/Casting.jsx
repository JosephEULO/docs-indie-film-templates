// Casting (module 'casting'): the roles and the faces reading for each one, the notice that goes out, and everyone who's auditioning.
// Opening a role or a person puts them in the panel beside this. The app posts nothing and writes to nobody by itself.
import { useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as C from '../../../web/src/lib/casting.js';
import { get, put } from '../lib/api';
import { clock } from '../lib/calls';
import { andList, makeCasting, onList, rolesLine, sidesLine } from '../lib/casting';
import { todayIs } from '../lib/dates';
import { useDraft, useLayout } from '../lib/hooks';
import { day } from '../lib/schedule';
import { c, f } from '../theme';
import { passOn, Tag } from './CastParts';
import { Ask } from './DayExtras';
import { DayField } from './forms';
import { Clash, useOpen } from './Plan';
import { Chip, Chips, TopBar } from './PrevisParts';
import { Avatar, Btn, ErrorNote, Field, Loading, T } from './ui';

/** Kept where the project keeps things, so the screen and the panel beside it hold the same sheet. */
export const castingFor = (x) => (x.kept[`casting:${x.project.id}`] ??= makeCasting(x.project.id, { get, put }));
export const useCastingBeside = (x) => { const p = castingFor(x); return { ...useDraft(p.d), ...p }; };
export const filmOf = (all) => ({ ...all.film });

const TABS = [['roles', 'Roles'], ['notice', 'Notice'], ['people', 'Auditions']];
export const SAY_TINT = { yes: c.ok, maybe: '#f2b66a', no: c.bad };

/** A face, with what people thought as dots along its foot, and a gold ring for whoever has the part. */
export function Face({ t, marks = [], on, size = 40 }) {
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <View style={[s.ring, { borderRadius: size * 0.24 + 4 }, on && { borderColor: c.gold }]}><Avatar name={t.name || '?'} size={size} /></View>
      <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>{marks.filter((m) => m.say).slice(0, 5).map((m) => <View key={m.id} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: SAY_TINT[m.say] }} />)}</View>
    </View>
  );
}
export const marksLine = (marks) => C.SAYS.map(([k, l]) => [marks.filter((m) => m.say === k).length, l.toLowerCase()]).filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(', ');

export default function Casting({ x }) {
  const p = useOpen(castingFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); const scroll = useRef(null); const { now, all, ui } = p;
  if (!now || !all) return p.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={p.error} /><Btn onPress={p.d.reload}>Try again</Btn></View> : <Loading />;
  const phone = layout === 'compact'; const pad = phone ? 14 : 20; const tab = ui.tab ?? 'roles'; const go = (id) => { p.d.look({ tab: id }); scroll.current?.scrollTo({ y: 0, animated: false }); }; const parts = { x, p, now, all, go, width: Math.min(wide, 980) - pad * 2 };
  return (
    <View key="casting" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: pad - 12 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><TopBar list={[]} p={p} canEdit phone={false} tabs={TABS} tab={tab} onTab={go} /></View></View></View>
      {wide > 0 && (
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 8, paddingBottom: 48 }}>
          <View style={{ width: parts.width, alignSelf: 'center', gap: 20 }}>
            {p.saveError && !ui.clash && <View style={s.line}><T color={c.bad} style={{ flexShrink: 1 }}>{p.saveError.message}</T><Btn small onPress={p.d.save}>Try again</Btn></View>}
            {ui.clash && <Clash clash={ui.clash} settle={p.settle} names={C.NAMES} own={['notice']} />}
            {tab === 'notice' ? <Notice {...parts} /> : tab === 'people' ? <People {...parts} /> : <Roles {...parts} />}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

/** Someone in the union got a part, and the union hasn't cleared the film. It's the one thing here that can stop a shoot. */
export function UnionFirst({ x, all, names }) {
  const router = useRouter(); if (!names.length || !all.unionOn || all.cleared) return null; const one = names.length === 1;
  return <View style={s.stop}><T kind="strong">Settle the union before {andList(names)} {one ? 'signs' : 'sign'}</T><T>{one ? 'A SAG-AFTRA member' : 'SAG-AFTRA members'} can't work on a film until its company has signed with the union.</T>{x.has('union') ? <Btn small onPress={() => router.navigate(x.to('union'))}>Open the union check</Btn> : <T kind="small">A producer can open the union check.</T>}</View>;
}

function Roles({ x, p, now, all, go, width }) {
  const { card } = x; const roomy = width >= 600; const left = C.offered(all, now.roles); const made = (list) => list.map(({ name, type, about }) => C.newRole({ name, type, about })); const chosen = now.roles.map((r) => C.whoHas(now, r)).filter(Boolean); const toList = chosen.filter((t) => all.castOn && !onList(t, all.cast));
  const add = () => { const r = C.newRole(); p.act({ roles: [...now.roles, r] }, 'adding a role'); card.show({ kind: 'role', id: r.id }); };
  if (!now.roles.length) {
    return (
      <View style={{ gap: 14, maxWidth: 560, paddingTop: 6 }}><T kind="title" accessibilityRole="header">Who does the film need?</T>
        {left.length > 0 ? <><T>{left.length === 1 ? 'There\'s 1 character' : `There are ${left.length} characters`} in the story: {andList(left.map((o) => o.name))}. Bring them in and each one gets the pages to read, picked from the script.</T><View style={s.line}><Btn main onPress={() => p.act({ roles: made(left) }, 'bringing in the roles')}>Bring in {left.length === 1 ? 'the role' : 'the roles'}</Btn><Btn quiet onPress={add}>Start with one of my own</Btn></View></>
          : <><T>Add the first role. Once there's a script in Script & Breakdown, its characters are offered here with the pages each one reads.</T><Btn main onPress={add}>Add a role</Btn></>}</View>
    );
  }
  return (
    <>
      <View style={{ gap: 2 }}><T kind="title" accessibilityRole="header">Roles</T><T kind="small">{rolesLine(now, left.length)}</T></View>
      <UnionFirst x={x} all={all} names={chosen.filter((t) => t.union === 'yes').map((t) => t.name)} />
      <View>
        {now.roles.map((r) => {
          const got = C.whoHas(now, r); const read = C.readersOf(now, r); const on = card.open?.kind === 'role' && card.open.id === r.id; const line = sidesLine(C.sidesOf(r, all.scenes)); const listed = got && onList(got, all.cast);
          const faces = <View style={s.faces}>{read.slice(0, roomy ? 6 : 5).map((t) => <Face key={t.id} t={t} marks={C.marksFor(now, t.id)} on={t.id === r.who} size={roomy ? 40 : 36} />)}{read.length > (roomy ? 6 : 5) && <T kind="small">and {read.length - (roomy ? 6 : 5)} more</T>}{!read.length && <T kind="small" color={c.faint}>Nobody reading yet</T>}</View>;
          return (
            <Pressable key={r.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${r.name || 'No name yet'}, ${r.type}. ${got ? `${got.name} has the part` : `${read.length} reading`}`} onPress={() => card.show({ kind: 'role', id: r.id })} style={({ hovered }) => [s.role, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>
              <View style={{ flex: 1.1, minWidth: 0, gap: 2 }}><T kind="h2">{r.name || 'No name yet'}</T><T kind="small">{[r.type, line].filter(Boolean).join('. ')}</T>{got && <View style={{ marginTop: 4 }}><Tag tone="ok">{got.name || 'Someone'}{listed ? `, ${listed.status.toLowerCase()}` : ' has the part'}</Tag></View>}{!roomy && <View style={{ marginTop: 8 }}>{faces}</View>}</View>
              {roomy && <View style={{ flex: 1 }}>{faces}</View>}
            </Pressable>
          );
        })}
      </View>
      <View style={s.line}>{left.length > 0 && <Btn onPress={() => p.act({ roles: [...now.roles, ...made(left)] }, 'bringing in the roles')}>Add {left.length < 4 ? andList(left.map((o) => o.name)) : `${left.length} from the story`}</Btn>}<Btn quiet={left.length > 0} onPress={add}>Add a role</Btn></View>
      {toList.length > 0 && <View style={s.next}><T kind="strong">Next, the cast list</T><T>{andList(toList.map((t) => t.name || 'Someone'))} {toList.length === 1 ? 'isn\'t' : 'aren\'t'} on it yet. Open {toList.length === 1 ? 'their card' : 'each one\'s card'} to add them, and their invite and deal memo start from there.</T></View>}
      {!now.tries.length && <T kind="small">When the roles are right, write the notice. <T kind="small" color={c.gold} accessibilityRole="link" onPress={() => go('notice')} style={{ textDecorationLine: 'underline' }}>Go to the notice</T></T>}
    </>
  );
}

const grow = Platform.OS === 'web' ? { fieldSizing: 'content' } : null;
function Notice({ x, p, now, all, width }) {
  const { change } = p.d; const router = useRouter(); const film = filmOf(all); const [said, say] = useState(''); const [place, setPlace] = useState({ name: '', link: '' }); const own = Boolean(now.notice.trim()); const words = C.noticeOf(now, film); const gaps = C.blanks(words); const lack = C.lacks(now, { dates: film.dates }); const two = width >= 620; const half = two ? { flex: 1, marginTop: 0 } : { marginTop: 0 };
  const post = (name, link = '') => p.act({ posted: [...now.posted, { id: C.newId('p'), name, link, on: todayIs() }] }, 'adding a place'); const firstIn = now.posted.some((y) => y.name === C.FIRST_PLACE);
  return (
    <>
      <View style={{ gap: 2 }}><T kind="title" accessibilityRole="header">Casting notice</T><T kind="small">Written from the film. Fill in what's missing, change any of the words, then copy it to wherever you post.</T></View>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}><T style={{ flexShrink: 1 }}>{film.dates.start ? `Shoots ${C.whenLine(film.dates)}.` : 'The film has no shoot dates yet. People need them before they audition, so they know if they\'re free.'}</T>{!film.dates.start && (x.has('schedule') || x.has('settings')) && <Btn small onPress={() => router.navigate(x.to(x.has('schedule') ? 'schedule' : 'settings'))}>Set the dates</Btn>}</View>
        <View style={{ flexDirection: two ? 'row' : 'column', gap: 12 }}><Field label="Where it shoots" value={now.place} maxLength={C.LIMITS.line} placeholder="Newark, New Jersey" onChangeText={(v) => change({ place: v })} style={half} /><Field label="What it pays" value={now.pay} maxLength={C.LIMITS.line} placeholder="$100 a day, meals and a copy" onChangeText={(v) => change({ pay: v })} style={half} /></View>
        <View style={{ flexDirection: two ? 'row' : 'column', gap: 12 }}><Field label="Where to send a tape" value={now.reply} maxLength={C.LIMITS.line} autoCapitalize="none" placeholder="An email or a link" onChangeText={(v) => change({ reply: v })} style={half} /><DayField label="Last day to answer" value={now.until} onChange={(v) => change({ until: v })} clearable style={two ? { flex: 1, marginTop: 0 } : { marginTop: 0 }} /></View>
      </View>
      <View style={{ gap: 10 }}>
        <TextInput accessibilityLabel="The notice" multiline scrollEnabled={Platform.OS === 'web'} maxLength={C.LIMITS.notice} maxFontSizeMultiplier={1.5} value={words} onChangeText={(notice) => { say(''); change({ notice: notice.trim() ? notice : '' }); }} style={[s.paper, grow]} />
        {own ? <View style={s.line}><T kind="small" style={{ flexShrink: 1 }}>These are your words now, so changing the film or the boxes above doesn't change them.</T><Btn small quiet onPress={() => p.act({ notice: '' }, 'starting the notice over')}>Write it from the film again</Btn></View> : null}
        {gaps.length > 0 && <T color="#f2b66a">Still to fill in: {andList([...new Set(gaps.map((g) => g.slice(1, -1)))])}.</T>}
        {!gaps.length && own && lack.length > 0 && <T kind="small">Check it says {andList(lack)}.</T>}
        <View style={s.line}><Btn main disabled={gaps.length > 0} onPress={async () => say(await passOn(words))}>{Platform.OS === 'web' ? 'Copy the notice' : 'Share the notice'}</Btn>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</View>
      </View>
      <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 18 }}>
        <View><T kind="h2" accessibilityRole="header">Where it's posted</T><T kind="small">So you know where to take it down once the parts are gone.</T></View>
        {now.posted.map((y) => { const link = C.linkOf(y.link); return <View key={y.id} style={s.post}><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{y.name}</T><T kind="small">{y.on ? `Posted ${day(y.on)}` : 'No date'}</T></View>{link ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(link)}>Open</Btn> : null}<Btn small quiet accessibilityLabel={`Take ${y.name} off this list`} onPress={() => p.act({ posted: now.posted.filter((z) => z.id !== y.id) }, 'taking a place off')}>Taken down</Btn></View>; })}
        {!firstIn && <View style={s.next}><T kind="strong">Start with {C.FIRST_PLACE.replace(/^T/, 't')}</T><T>It's for members who are 18 and over, so a part for someone younger needs another place.</T><Btn small onPress={() => post(C.FIRST_PLACE)}>I've posted it there</Btn></View>}
        <View style={{ flexDirection: two ? 'row' : 'column', gap: 10, alignItems: two ? 'flex-end' : 'stretch' }}><Field label="Somewhere else" value={place.name} maxLength={C.LIMITS.name} placeholder="A casting site or a group" onChangeText={(name) => setPlace({ ...place, name })} style={half} /><Field label="Link to the post" value={place.link} maxLength={C.LIMITS.link} autoCapitalize="none" keyboardType="url" onChangeText={(link) => setPlace({ ...place, link })} style={half} /><Btn disabled={!place.name.trim()} style={two && { alignSelf: 'flex-end' }} onPress={() => { post(place.name.trim(), place.link.trim()); setPlace({ name: '', link: '' }); }}>Add it</Btn></View>
      </View>
    </>
  );
}

function People({ x, p, now, all, width }) {
  const { card } = x; const [only, setOnly] = useState(''); const [ask, setAsk] = useState(false); const today = todayIs(); const roomy = width >= 600; const pick = now.roles.some((r) => r.id === only) ? only : ''; const rows = C.inOrder(now, now.tries.filter((t) => !pick || t.roles.includes(pick)), today); const rest = C.others(now); const full = now.roles.length > 0 && now.roles.every((r) => C.whoHas(now, r));
  const add = () => { const t = C.newTry({ roles: pick ? [pick] : now.roles.length === 1 ? [now.roles[0].id] : [] }); p.act({ tries: [...now.tries, t] }, 'adding someone'); card.show({ kind: 'try', id: t.id }); }; const nameOf = (id) => now.roles.find((r) => r.id === id)?.name; const group = (state) => rows.filter((r) => r.state === state);
  return (
    <>
      <View style={s.head}><View style={{ flexShrink: 1, gap: 2 }}><T kind="title" accessibilityRole="header">Auditions</T><T kind="small">Only people who can edit this film see these. The ones who audition never see what you write about them here.</T></View><Btn main onPress={add}>Add someone</Btn></View>
      {now.roles.length > 1 && now.tries.length > 0 && <Chips><Chip on={!pick} onPress={() => setOnly('')}>Every role</Chip>{now.roles.map((r) => <Chip key={r.id} on={pick === r.id} onPress={() => setOnly(pick === r.id ? '' : r.id)}>{r.name || 'No name yet'}</Chip>)}</Chips>}
      {!rows.length && <T style={{ maxWidth: 560 }}>{pick ? 'Nobody is reading for this part yet.' : 'When someone answers the notice, add them here with the link to their tape, or a day and time for a live audition.'}</T>}
      {Object.keys(C.STATES).sort((a, b) => ['watch', 'after', 'booked', 'ask', 'seen', 'chosen'].indexOf(a) - ['watch', 'after', 'booked', 'ask', 'seen', 'chosen'].indexOf(b)).map((state) => { const list = group(state); return list.length > 0 && (
        <View key={state}><T kind="h2" accessibilityRole="header" style={{ marginBottom: 4 }}>{C.STATES[state]}</T>
          {list.map(({ t }) => {
            const marks = C.marksFor(now, t.id); const on = card.open?.kind === 'try' && card.open.id === t.id; const when = t.on && state !== 'chosen' ? `${day(t.on).replace(/, \d{4}$/, '')}${t.at !== null ? `, ${clock(t.at)}` : ''}` : ''; const said = marksLine(marks); const more = [when, said].filter(Boolean).join('. ');
            return (
              <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => card.show({ kind: 'try', id: t.id })} style={({ hovered }) => [s.person, on ? { backgroundColor: c.goldWash } : hovered && { backgroundColor: c.head }]}>
                <Face t={t} marks={marks} on={state === 'chosen'} /><View style={{ flex: 1.2, minWidth: 0 }}><T kind="strong">{t.name || 'No name yet'}</T><T kind="small">{[t.roles.map(nameOf).filter(Boolean).join(', ') || 'No part picked', t.minor && 'under 18', t.union === 'yes' && 'SAG-AFTRA'].filter(Boolean).join(', ')}</T>{!roomy && more ? <T kind="small" color={c.fg}>{more}</T> : null}</View>
                {roomy && <T style={{ flex: 1 }} color={more ? c.fg : c.faint}>{more || C.WAYS.find(([k]) => k === t.way)[1].replace('Not set', '')}</T>}
              </Pressable>
            );
          })}
        </View>
      ); })}
      {full && rest.length > 0 && (ask ? <Ask title={`Take ${rest.length === 1 ? '1 person' : `${rest.length} people`} off?`} yes="Take them off" onNo={() => setAsk(false)} onYes={() => { p.act(C.clearOthers(now), 'clearing the others'); setAsk(false); card.show(null); }}><T>Their names, contacts, tapes and what was said about them go. Undo works while you're here.</T></Ask>
        : <View style={s.next}><T kind="strong">Every part is cast</T><T>You don't need to keep the other people's details any more.</T><Btn small onPress={() => setAsk(true)}>Take off everyone who wasn't chosen</Btn></View>)}
    </>
  );
}


const s = StyleSheet.create({
  ring: { padding: 2, borderWidth: 2, borderColor: 'transparent' }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: c.soft }, faces: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: c.soft },
  post: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }, next: { gap: 8, padding: 14, borderRadius: 6, backgroundColor: c.head, borderWidth: 1, borderColor: c.line }, stop: { gap: 8, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: '#f2b66a', backgroundColor: c.head },
  paper: { minHeight: 300, padding: 18, borderRadius: 4, backgroundColor: '#fbf8ef', color: '#17140c', fontFamily: f.body, fontSize: 15, lineHeight: 22, textAlignVertical: 'top' },
});
