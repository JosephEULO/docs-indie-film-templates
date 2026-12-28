// The panel beside getting ready to shoot: a job and who does it, a rehearsal, a place and what's been found for it, a thing to get, or a
// paper. Messages are written here and sent by the person themselves.
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { linkOf, sameName } from '../../../web/src/lib/casting.js';
import * as R from '../../../web/src/lib/ready.js';
import { post } from '../lib/api';
import { todayIs } from '../lib/dates';
import { useAction } from '../lib/hooks';
import { needLine, paperWord, placeLine, short, spotWord, standing, whenOf } from '../lib/ready';
import { c } from '../theme';
import { Fold, passOn, SendLink, Tag } from './CastParts';
import { Check, DayField, TimeField } from './forms';
import { Chip, Chips } from './PrevisParts';
import { useReadyBeside } from './Ready';
import { Avatar, Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const readyTitle = (o) => ({ job: 'Crew', rehearsal: 'Rehearsal', place: 'Place', spot: 'Place', thing: 'To get', paper: 'Paper' })[o.kind];
export default function ReadyCard({ x, open }) {
  const p = useReadyBeside(x); if (!p.now || !p.all) return <Loading />; const gone = <T>That isn't here any more.</T>; const q = { x, p, now: p.now, all: p.all };
  if (open.kind === 'job') { const jobs = R.jobsOf(p.now, p.all); const j = jobs.find((y) => y.id === open.id); return j ? <Job key={j.id} {...q} j={j} jobs={jobs} /> : gone; }
  if (open.kind === 'rehearsal') { const r = p.now.rehearsals.find((y) => y.id === open.id); return r ? <Rehearsal key={r.id} {...q} r={r} /> : gone; }
  if (open.kind === 'place') { const l = R.placesOf(p.now, p.all).find((y) => y.id === open.id); return l ? <Place key={l.id} {...q} l={l} /> : gone; }
  if (open.kind === 'spot') { const n = p.now.spots.find((y) => y.id === open.id); return n ? <Spot key={n.id} {...q} n={R.spotOf(n, p.all)} /> : gone; }
  if (open.kind === 'thing') { const t = R.thingsOf(p.now, p.all).find((y) => y.id === open.id); return t ? <Thing key={t.id} {...q} t={t} /> : gone; }
  const l = R.papersOf(p.now, p.all).find((y) => y.id === open.id); return l ? <Paper key={l.id} {...q} l={l} /> : gone;
}
const Off = ({ children, onPress }) => <Btn small quiet style={{ marginLeft: -12 }} onPress={onPress}>{children}</Btn>;
const H = ({ children }) => <T kind="h2" accessibilityRole="header">{children}</T>;
/** Words to send yourself: the phone's own share sheet, or a copy on a computer. */
function Message({ words, say, label = 'a message to them' }) { const [said, set] = useState(''); return <View style={s.line}><Btn small onPress={async () => set(await passOn(words()))}>{Platform.OS === 'web' ? `Copy ${label}` : `Send ${label}`}</Btn><T kind="small" accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>{said || say}</T></View>; }

function Job({ x, p, now, all, j, jobs }) {
  const { person } = j; const own = j.group === 'own'; const [swap, setSwap] = useState(false); const act = (change, say) => p.act(change, say); const lower = j.name.toLowerCase();
  return (
    <View style={{ gap: 18 }}>
      {own ? <Field label="Job" value={j.name} maxLength={R.LIMITS.name} onChangeText={(job) => p.d.change((n) => R.setIn(n, 'crew', j.id, { job: job || ' ' }))} style={{ marginTop: 0 }} /> : <View style={{ gap: 2 }}><H>{j.name}</H>{j.why ? <T kind="small">{j.why}</T> : null}</View>}
      {j.skip ? <><T>You said this film doesn't need one.</T><Btn onPress={() => act(own ? R.setIn(now, 'crew', j.id, { skip: false }) : R.dropIn(now, 'crew', j.id), `bringing back ${lower}`)}>Bring it back</Btn></>
        : person && !swap ? <Someone key={person.id || person.name} x={x} p={p} now={now} all={all} j={j} jobs={jobs} onSwap={() => setSwap(true)} />
          : <Find p={p} now={now} all={all} j={j} jobs={jobs} onDone={() => setSwap(false)} />}
      {swap ? <Off onPress={() => setSwap(false)}>Keep {person?.name || 'them'}</Off> : !person && !j.skip ? <Off onPress={() => act(R.setIn(now, 'crew', j.id, { skip: true }), `leaving out ${lower}`)}>This film doesn't need one</Off> : null}
      {own && <Off onPress={() => { act({ ...R.freeJob(now, j.id), crew: now.crew.filter((y) => y.id !== j.id) }, 'taking a job off'); x.card.show(null); }}>Take this job off the list</Off>}
    </View>
  );
}

function Find({ p, now, all, j, jobs, onDone }) {
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const here = now.people.map((q) => R.personOf(q, all)).filter((q) => q.id !== j.person?.id); const could = R.couldDo(j.id, all).filter((q) => q.id !== j.person?.card && !here.some((h) => h.card === q.id)); const best = could.filter((q) => q.does); const rest = could.filter((q) => !q.does);
  const give = (who) => { p.act(R.giveJob(p.d.get().now, j.id, who), `giving ${j.name.toLowerCase()} to ${who.name}`); onDone(); };
  const one = (q, say, who) => <View key={q.id} style={s.pick}><Avatar name={q.name || '?'} size={36} /><View style={{ flex: 1, minWidth: 0 }}><T kind="strong">{q.name}</T>{say ? <T kind="small">{say}</T> : null}</View><Btn small accessibilityLabel={`Pick ${q.name}`} onPress={() => give(who)}>Pick</Btn></View>;
  const fromList = (q) => one(q, [q.roles.filter((r) => r !== 'Actor').join(', '), q.available && `free: ${q.available}`].filter(Boolean).join('. '), { card: q.id, name: q.name });
  return (
    <>
      {best.length > 0 && <View style={{ gap: 4 }}><T kind="strong">People you know who do this</T>{best.map(fromList)}</View>}
      {here.length > 0 && <View style={{ gap: 4 }}><T kind="strong">Already on the crew</T>{here.map((q) => one(q, R.jobsFor(jobs, q).map((k) => k.name).join(', '), { card: q.card, name: q.name, email: q.email }))}</View>}
      {rest.length > 0 && <Fold title="Anyone else on your list" lead={`${rest.length} more in What You Got`}>{rest.map(fromList)}</Fold>}
      <View style={{ gap: 10 }}><T kind="strong">{could.length || here.length ? 'Someone new' : 'Who is it?'}</T><Field label="Name" value={name} maxLength={R.LIMITS.name} onChangeText={setName} style={{ marginTop: 0 }} /><Field label="Email" value={email} maxLength={200} autoCapitalize="none" keyboardType="email-address" onChangeText={setEmail} style={{ marginTop: 0 }} /><Btn main={!could.length} disabled={!name.trim()} onPress={() => give({ card: '', name: name.trim(), email: email.trim() })}>Pick them</Btn></View>
    </>
  );
}

function Someone({ x, p, now, all, j, jobs, onSwap }) {
  const { person, listed } = j; const kept = Boolean(person.id); const a = useAction(); const [link, setLink] = useState(''); const mine = R.jobsFor(jobs, person); const kit = R.kitOf(person, all); const film = all.film; const dates = R.datesOf(all); const type = (more) => p.d.change((n) => R.setIn(n, 'people', person.id, more)); const lack = R.missingFor(person); const free = jobs.filter((k) => !k.person && !k.skip && k.id !== j.id); const first = person.name.split(' ')[0] || 'They';
  const add = () => a.run(async () => { await p.d.save(); const r = await post(`/api/projects/${x.project.id}/people`, R.inviteFor(person, mine)); setLink(r.inviteLink ?? ''); await p.d.reload(); }); const st = standing(j); const also = mine.filter((k) => k.id !== j.id);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar name={person.name || '?'} size={44} /><View style={{ flex: 1 }}><T kind="strong">{person.name || 'No name yet'}</T>{also.length > 0 && <T kind="small">Also {also.map((k) => k.name.toLowerCase()).join(', ')}</T>}<Tag tone={st[1]}>{st[0]}</Tag></View></View>
      {kept && !person.card ? <View style={{ gap: 12 }}><Field label="Name" value={person.name} maxLength={R.LIMITS.name} onChangeText={(name) => type({ name })} style={{ marginTop: 0 }} /><Field label="Email" value={person.email} maxLength={200} autoCapitalize="none" keyboardType="email-address" onChangeText={(email) => type({ email })} style={{ marginTop: 0 }} /><Field label="Phone" value={person.phone} maxLength={40} keyboardType="phone-pad" onChangeText={(phone) => type({ phone })} style={{ marginTop: 0 }} /></View>
        : <View style={{ gap: 2 }}>{person.email ? <T selectable>{person.email}</T> : null}{person.phone ? <T selectable>{person.phone}</T> : null}{person.available ? <T>Free: {person.available}</T> : null}{person.card ? <T kind="small">From their card in What You Got.</T> : null}</View>}
      {!listed && kept && (
        <View style={s.part}><H>Ask them</H><T kind="small">{dates.start ? 'The message gives your shoot dates and asks if they\'re free.' : 'There are no shoot dates yet, so the message leaves a blank for them.'}</T>
          <Message words={() => R.offerText(person, { jobs: mine, film, dates })} /><T kind="small">What did they say?</T><Choice label="What did they say" options={R.SAID} value={person.said} onChange={(said) => p.act(R.setIn(p.d.get().now, 'people', person.id, { said }), 'changing their answer')} wrap /></View>)}
      {listed ? <View style={s.part}><H>On the cast and crew list</H><T>{listed.status === 'Invited' ? 'They\'ve been invited to fill in their details.' : `Where they are: ${listed.status.toLowerCase()}.`}</T>{x.has('cast') && <Btn small onPress={() => x.go('cast', { id: listed.id })}>Open their deal memo</Btn>}</View>
        : all.castOn && person.said !== 'no' && <View style={s.got}><H>When they say yes</H><T>{lack ? `Add ${lack}, and they can go on the crew list.` : 'Put them on the crew list. They get an invite to fill in their details, and their deal memo and agreement start there.'}</T><Btn main={person.said === 'yes'} disabled={Boolean(lack) || a.busy} onPress={add}>Add them to the crew list</Btn></View>}
      {link ? <SendLink intro="This is their invite. Send it to them if email is off." link={link} /> : null}<ErrorNote error={a.error} />
      {kit.length > 0 && <View style={s.part}><H>What {first} brings</H>{kit.map((g) => <T key={g.id}>{g.name}{g.count > 1 ? ` (${g.count})` : ''}</T>)}<T kind="small">It's offered under Things, next to what the film needs.</T></View>}
      {free.length > 0 && <View style={s.part}><H>{first} could also do</H><Chips>{free.map((k) => <Chip key={k.id} onPress={() => p.act(R.giveJob(p.d.get().now, k.id, { card: person.card, name: person.name, email: person.email }), `giving ${k.name.toLowerCase()} to ${person.name}`)}>{k.name}</Chip>)}</Chips></View>}
      {kept && <Field label="Note" value={person.note} maxLength={R.LIMITS.note} multiline onChangeText={(note) => type({ note })} style={{ marginTop: 0 }} />}
      <View><Off onPress={onSwap}>Pick someone else</Off>{kept && !j.auto && <Off onPress={() => p.act(R.freeJob(p.d.get().now, j.id), `taking ${person.name || 'someone'} off ${j.name.toLowerCase()}`)}>Take them off this job</Off>}</View>
    </>
  );
}

function Rehearsal({ x, p, now, all, r }) {
  const type = (more) => p.d.change((n) => R.setIn(n, 'rehearsals', r.id, more)); const set = (more, say) => p.act(R.setIn(p.d.get().now, 'rehearsals', r.id, more), say); const actors = R.actorsOf(all); const watch = R.watchRehearsal(r, all); const flip = (k, v, say) => set({ [k]: r[k].includes(v) ? r[k].filter((y) => y !== v) : [...r[k], v] }, say); const link = r.online && linkOf(r.where);
  const inThem = (all.scenes ?? []).filter((q) => !r.who.length || r.who.some((n) => { const part = actors.find((y) => sameName(y.name, n))?.role; return (q.items ?? []).some((i) => i.category === 'cast' && sameName(i.label, part)); })); const spots = r.online ? [] : [...now.spots.map((n) => R.spotOf(n, all)).filter((n) => n.state === 'locked').map((n) => n.name), ...(all.list ?? []).filter((y) => y.kind === 'place' && y.source !== 'rent').map((y) => y.name)].filter((n, i, l) => n && l.indexOf(n) === i).slice(0, 6); const minors = r.who.some((n) => actors.some((y) => y.minor && sameName(y.name, n)));
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 12 }}>
        <Choice label="How you meet" options={[[false, 'In person'], [true, 'Video call']]} value={r.online} onChange={(online) => set({ online, where: '' }, 'changing how you meet')} />
        <View style={{ flexDirection: 'row', gap: 10 }}><DayField label="Day" value={r.on} onChange={(on) => set({ on }, 'changing the day')} clearable style={{ flex: 1.3 }} /><TimeField label="Time" value={r.at} onChange={(at) => set({ at }, 'changing the time')} near={1080} clearable style={{ flex: 1 }} /></View>
        <Field label={r.online ? 'Video call link' : 'Where'} value={r.where} maxLength={R.LIMITS.link} autoCapitalize={r.online ? 'none' : 'sentences'} placeholder={r.online ? 'Your own Zoom, Meet or FaceTime link' : 'A living room is fine'} onChangeText={(where) => type({ where })} style={{ marginTop: 0 }} />
        {spots.length > 0 && !r.where && <Chips>{spots.map((n) => <Chip key={n} onPress={() => set({ where: n }, 'picking where')}>{n}</Chip>)}</Chips>}{link ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(link)}>Join the call</Btn> : null}</View>
      <View style={s.part}><H>Who's coming</H>{actors.length ? <Chips>{actors.map((y) => <Chip key={y.name} on={r.who.some((n) => sameName(n, y.name))} onPress={() => flip('who', y.name, 'changing who comes')}>{y.role ? `${y.name}, ${y.role.charAt(0) + y.role.slice(1).toLowerCase()}` : y.name}</Chip>)}</Chips> : <T kind="small">Actors show up here once they have a part in Casting or are on the cast list.</T>}</View>
      {inThem.length > 0 && <View style={s.part}><H>What you'll work on</H><View>{inThem.map((q) => <Check key={q.id} label={`${q.number}. ${q.heading}`} on={r.scenes.includes(q.number)} onChange={() => flip('scenes', q.number, 'changing the scenes')} />)}</View></View>}
      {watch.length > 0 && <View style={s.warn}>{watch.map((t) => <T key={t}>{t}</T>)}</View>}
      <Field label="Note" value={r.note} maxLength={R.LIMITS.note} multiline placeholder="What to bring, what to try" onChangeText={(note) => type({ note })} style={{ marginTop: 0 }} />
      <Message label={minors ? 'a message to the guardian' : 'a message to them'} words={() => R.rehearsalText(r, { film: all.film, when: r.on ? whenOf(r) : '', minors })} say="It says when, where and which scenes." />
      <Check label="We've had this one" on={r.done} onChange={(done) => set({ done }, done ? 'marking a rehearsal as held' : 'opening a rehearsal again')} />
      <Off onPress={() => { p.act(R.dropIn(p.d.get().now, 'rehearsals', r.id), 'taking a rehearsal off'); x.card.show(null); }}>Take this rehearsal off</Off>
    </View>
  );
}

function Place({ x, p, now, all, l }) {
  const add = (more, say) => { const n = R.blank('spots', { place: l.id, state: 'idea', ...more }); p.act({ spots: [...p.d.get().now.spots, n] }, say); return n; }; const could = R.listPlaces(now, all, l.id);
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 2 }}><H>{l.name}</H><T kind="small">{placeLine(l)}</T></View>
      {l.spots.map((n) => { const w = spotWord(n); return <Pressable key={n.id} accessibilityRole="button" onPress={() => x.card.show({ kind: 'spot', id: n.id })} style={({ hovered }) => [s.spot, n.state === 'locked' && { borderColor: c.ok }, hovered && { backgroundColor: c.head }]}><T kind="strong">{n.name || 'No name yet'}</T>{n.address ? <T kind="small">{n.address}</T> : null}<Tag tone={w[1]}>{w[0]}</Tag></Pressable>; })}
      {could.length > 0 && <View style={{ gap: 4 }}><T kind="strong">Places you've got</T>{could.map((q) => <View key={q.id} style={s.pick}><View style={{ flex: 1 }}><T>{q.name}</T><T kind="small">{[{ own: 'Yours', borrow: 'You can borrow it', rent: 'To rent' }[q.source], q.address].filter(Boolean).join(', ')}</T></View><Btn small accessibilityLabel={`Try ${q.name}`} onPress={() => add({ card: q.id, name: q.name }, `trying ${q.name}`)}>Try it</Btn></View>)}</View>}
      <Btn main={!l.spots.length && !could.length} onPress={() => { const n = add({}, 'adding a place'); x.card.show({ kind: 'spot', id: n.id }); }}>{l.spots.length ? 'Add another option' : 'Add one you found'}</Btn>
    </View>
  );
}

function Spot({ x, p, now, all, n }) {
  const type = (more) => p.d.change((m) => R.setIn(m, 'spots', n.id, more)); const live = Boolean(n.card && (all.list ?? []).some((y) => y.id === n.card)); const link = linkOf(n.link); const l = R.placesOf(now, all).find((q) => q.id && q.id === n.place); const back = l && <Off onPress={() => x.card.show({ kind: 'place', id: l.id })}>All options for {l.name}</Off>;
  const state = (v) => (v === 'locked' ? p.act(R.lockSpot(p.d.get().now, n.id), `locking ${n.name || 'a place'}`) : p.act(R.setIn(p.d.get().now, 'spots', n.id, { state: v }), 'changing where it stands'));
  return (
    <View style={{ gap: 18 }}>
      {back}{live ? <View style={{ gap: 2 }}><H>{n.name}</H>{n.address ? <T selectable>{n.address}</T> : null}{[n.contact, n.phone].some(Boolean) && <T selectable>{[n.contact, n.phone].filter(Boolean).join(', ')}</T>}<T kind="small">From its card in What You Got.</T></View>
        : <View style={{ gap: 12 }}><Field label="Name" value={n.name} maxLength={R.LIMITS.name} placeholder="Moonlight Diner" onChangeText={(name) => type({ name })} style={{ marginTop: 0 }} /><Field label="Address" value={n.address} maxLength={200} onChangeText={(address) => type({ address })} style={{ marginTop: 0 }} /><Field label="Who says yes there" value={n.contact} maxLength={R.LIMITS.name} placeholder="The owner or manager" onChangeText={(contact) => type({ contact })} style={{ marginTop: 0 }} /><Field label="Their phone" value={n.phone} maxLength={40} keyboardType="phone-pad" onChangeText={(phone) => type({ phone })} style={{ marginTop: 0 }} /></View>}
      <View style={{ gap: 8 }}><Choice label="Where it stands" options={R.SPOT} value={n.state} onChange={state} />{n.state === 'locked' ? <T kind="small">{l?.days.length ? `Needed ${l.days.map((d) => (d.date ? short(d.date) : `day ${d.n}`)).join(', ')}. ` : ''}Its release is under Paperwork now.</T> : <T kind="small">Lock it once the owner agrees to your dates.</T>}</View>
      <Field label="Link to photos" value={n.link} maxLength={R.LIMITS.link} autoCapitalize="none" keyboardType="url" placeholder="A Drive or Photos album" hint={n.link.trim() && !link ? 'That doesn\'t look like a web address.' : undefined} onChangeText={(v) => type({ link: v })} style={{ marginTop: 0 }} />{link ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(link)}>Open the photos</Btn> : null}
      <Field label="Note" value={n.note} maxLength={R.LIMITS.note} multiline placeholder="Power, noise, parking, bathrooms, what it costs" onChangeText={(note) => type({ note })} style={{ marginTop: 0 }} />
      <Off onPress={() => { p.act(R.dropIn(p.d.get().now, 'spots', n.id), `taking off ${n.name || 'a place'}`); x.card.show(l ? { kind: 'place', id: l.id } : null); }}>Take this one off</Off>
    </View>
  );
}

function Thing({ x, p, t }) {
  const { a } = t; const keep = { name: t.name, kind: t.kind }; const type = (more) => p.d.change((n) => R.setIn(n, 'things', t.id, { ...keep, ...more })); const set = (more, say) => p.act(R.setIn(p.d.get().now, 'things', t.id, { ...keep, ...more }), say); const need = !['', 'own', 'without'].includes(a.source); const left = t.have.filter((y) => R.takeFrom(y).from !== a.from);
  return (
    <View style={{ gap: 18 }}>
      {t.own ? <View style={{ gap: 12 }}><Field label="What is it?" value={t.name} maxLength={R.LIMITS.name} onChangeText={(name) => type({ name })} style={{ marginTop: 0 }} /><Chips>{R.KINDS.map(([k, l]) => <Chip key={k} on={t.kind === k} onPress={() => set({ kind: k }, 'changing what kind it is')}>{l}</Chip>)}</Chips></View> : <View style={{ gap: 2 }}><H>{t.name}</H>{needLine(t) ? <T kind="small">{needLine(t)}</T> : null}</View>}
      {left.length > 0 && a.source !== 'without' && <View style={{ gap: 4 }}><T kind="strong">You've got something that could do</T>{left.map((y) => <View key={y.id} style={s.pick}><View style={{ flex: 1 }}><T>{y.name}</T><T kind="small">{y.ownerName ? `${y.ownerName}'s` : { own: 'Yours', borrow: `Borrowed${y.from ? ` from ${y.from}` : ''}`, rent: `Rented${y.from ? ` from ${y.from}` : ''}` }[y.source]}</T></View><Btn small accessibilityLabel={`Use ${y.name}`} onPress={() => set(R.takeFrom(y), `using ${y.name}`)}>Use it</Btn></View>)}</View>}
      <View style={{ gap: 8 }}><T kind="strong">Where it's coming from</T><Chips>{R.FROM.map(([k, l]) => <Chip key={k} on={a.source === k} onPress={() => set({ source: a.source === k ? '' : k }, 'changing where it comes from')}>{l}</Chip>)}</Chips></View>
      {a.source !== 'without' && <Field label={a.source === 'rent' ? 'Which rental house' : a.source === 'buy' ? 'Which shop' : a.source === 'make' ? 'Who\'s making it' : 'Who has it'} value={a.from} maxLength={R.LIMITS.line} onChangeText={(from) => type({ from })} style={{ marginTop: 0 }} />}
      {need && <DayField label={a.source === 'rent' ? 'Pickup day' : 'Have it by'} value={a.by} onChange={(by) => set({ by }, 'changing the day')} clearable style={{ marginTop: 0 }} />}
      {a.source !== 'without' && <Check label="It's in our hands" on={a.got} onChange={(got) => set({ got }, got ? 'ticking it off' : 'unticking it')} />}
      <Field label="Note" value={a.note} maxLength={R.LIMITS.note} multiline placeholder="Size, color, how many" onChangeText={(note) => type({ note })} style={{ marginTop: 0 }} />
      {t.own && <Off onPress={() => { p.act(R.dropIn(p.d.get().now, 'things', t.id), `taking off ${t.name || 'something'}`); x.card.show(null); }}>Take this off the list</Off>}
    </View>
  );
}

const COT = { needed: 'Needed', requested: 'Requested', received: 'Received', signed: 'Signed', not_needed: 'Not needed' };
function Paper({ x, p, all, l }) {
  const { a, cot } = l; const act = useAction(); const type = (more) => p.d.change((n) => R.setIn(n, 'papers', l.id, more)); const set = (more, say) => p.act(R.setIn(p.d.get().now, 'papers', l.id, more), say); const link = linkOf(a.link); const canAdd = all.cotOn && l.cat !== 'other' && !cot;
  const add = () => act.run(async () => { await p.d.save(); await post(`/api/projects/${x.project.id}/cot/items`, { category: l.cat, title: l.name, status: 'needed' }); await p.d.reload(); }); const late = a.until && a.until < (R.datesOf(all).end || todayIs());
  return (
    <View style={{ gap: 18 }}>
      {l.own ? <Field label="What is it?" value={l.name} maxLength={R.LIMITS.name} onChangeText={(name) => type({ name: name || ' ' })} style={{ marginTop: 0 }} /> : <View style={{ gap: 2 }}><H>{l.name}</H><T kind="small">{l.why}</T></View>}
      {cot ? <View style={s.part}><H>Kept in Chain of Title</H><T>{cot.title}</T><Tag tone={paperWord(l)[1]}>{COT[cot.status]}</Tag>{x.has('cot') && <Btn small onPress={() => x.go('cot')}>Open Chain of Title</Btn>}</View>
        : <>
          {canAdd && <View style={s.got}><T>Keep it in Chain of Title, so it's in the packet a festival or distributor asks for.</T><Btn main disabled={act.busy} onPress={add}>Add it there</Btn><ErrorNote error={act.error} /></View>}
          <Choice label="Where it stands" options={R.PAPER} value={a.state} onChange={(state) => set({ state }, 'changing where it stands')} wrap />
          <Field label="Who it's with" value={a.who} maxLength={R.LIMITS.line} placeholder="The film office, the insurer, the owner" onChangeText={(who) => type({ who })} style={{ marginTop: 0 }} />
          <DayField label="Good until" value={a.until} onChange={(until) => set({ until }, 'changing the day')} clearable style={{ marginTop: 0 }} />{late ? <T color="#f2b66a">That's before the shoot is over.</T> : null}
          <Field label="Link to the paper" value={a.link} maxLength={R.LIMITS.link} autoCapitalize="none" keyboardType="url" hint={a.link.trim() && !link ? 'That doesn\'t look like a web address.' : undefined} onChangeText={(v) => type({ link: v })} style={{ marginTop: 0 }} />{link ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(link)}>Open it</Btn> : null}
          <Field label="Note" value={a.note} maxLength={R.LIMITS.note} multiline onChangeText={(note) => type({ note })} style={{ marginTop: 0 }} /></>}
      {l.own && <Off onPress={() => { p.act(R.dropIn(p.d.get().now, 'papers', l.id), 'taking a paper off'); x.card.show(null); }}>Take this off the list</Off>}
    </View>
  );
}
const s = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, part: { gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line }, pick: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingVertical: 4 },
  got: { gap: 10, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, warn: { gap: 6, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: '#f2b66a', backgroundColor: c.head }, spot: { gap: 3, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line },
});
