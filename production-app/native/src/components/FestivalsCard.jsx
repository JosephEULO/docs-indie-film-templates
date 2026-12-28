// The panel beside the festival run: one festival, the answers for its form, the facts only festivals ask for, the cover letter, or one cut.
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import * as R from '../../../web/src/lib/festivals.js';
import { many } from '../lib/calls';
import { todayIs } from '../lib/dates';
import { useAction } from '../lib/hooks';
import { fileName, packText } from '../lib/marketing';
import { cash } from '../lib/money';
import { short } from '../lib/post';
import { day } from '../lib/schedule';
import { saveFile } from '../lib/saveFile';
import { c } from '../theme';
import { Fold, Tag } from './CastParts';
import { aboutFilm, factsOf, Money, useRunNow } from './Festivals';
import { Check, DayField, Pick, TimeField } from './forms';
import { copyText } from './Listings';
import { Words } from './Plan';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

export const festivalsTitle = (o) => ({ fest: 'Festival', pack: 'What the forms ask for', facts: 'For festivals', cover: 'Cover letter', cut: 'Cut to share' })[o.kind];
const PANELS = { fest: Fest, pack: Pack, facts: Facts, cover: Cover, cut: Cut };
export default function FestivalsCard({ x, open }) { const { kit, p, ready } = useRunNow(x); if (!ready) return <Loading />; const Panel = PANELS[open.kind]; return Panel ? <Panel key={open.id} x={x} kit={kit} p={p} now={p.now} id={open.id} /> : null; }
const F0 = { marginTop: 0 }; const URL = { autoCapitalize: 'none', autoCorrect: false, inputMode: 'url' }; const COPY = Platform.OS === 'web' ? 'Copy' : 'Share';
const H = ({ children, say }) => <View style={{ gap: 3 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small">{say}</T> : null}</View>;
const Go = ({ to, children, main }) => (to ? <Btn small main={main} accessibilityRole="link" onPress={() => Linking.openURL(to)}>{children}</Btn> : null);
const Off = ({ onPress, children = 'Take it off' }) => <Btn small quiet style={{ marginLeft: -12, alignSelf: 'flex-start' }} onPress={onPress}>{children}</Btn>;
function CopyBtn({ text, children = COPY }) { const [word, say] = useState(''); return <View style={s.line}><Btn small onPress={async () => say(await copyText(text))}>{children}</Btn>{word ? <T kind="small" accessibilityLiveRegion="polite">{word}</T> : null}</View>; }

function Fest({ x, kit, p, now, id }) {
  const o = now.list.find((q) => q.id === id); if (!o) return <T>That festival isn&apos;t on the list any more.</T>; const about = aboutFilm(kit); const { today } = about; const at = (n) => n.list.find((q) => q.id === id) ?? o;
  const type = (more) => p.d.change((n) => R.setFest(n, id, typeof more === 'function' ? more(at(n)) : more)); const act = (more, say) => p.act(R.setFest(p.d.get().now, id, typeof more === 'function' ? more(at(p.d.get().now)) : more), say); const row = { x, kit, p, now, o, type, act, about, today };
  const move = (state) => { const d = R.nextDeadline(o, today); act({ state, ...(state === 'sent' && !o.sent_on ? { sent_on: today, paid: o.paid || (d?.fee ?? 0) } : {}), ...(state === 'in' && !o.asks.length ? { asks: R.ASKS.reduce((f, name) => ({ ...f, ...R.addIn(f, 'asks', { name }) }), { asks: [] }).asks } : {}) }, 'saying what they answered'); };
  const lost = o.state === 'no' || o.state === 'out';
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}><Field label="Festival" value={o.name} maxLength={R.LIMITS.name} autoFocus={Platform.OS === 'web' && !o.name} onChangeText={(name) => type({ name })} style={F0} />
        {R.warningsFor(now, o, about).map(([t, tone]) => <T key={t} color={tone === 'bad' ? c.bad : '#f2b66a'}>{t}</T>)}</View>
      <View style={{ gap: 6 }}><T kind="strong">Where it stands</T><Choice wrap label="Where it stands" options={R.STATES} value={o.state} onChange={move} /></View>
      {o.state === '' && <Before {...row} />}{o.state === 'sent' && <Sent {...row} />}{o.state === 'in' && <In {...row} />}
      {lost && <T kind="small">{o.state === 'no' ? 'Most films hear no far more often than yes, and it says little about yours. What you paid still counts in your fees.' : 'What you paid still counts in your fees.'}</T>}
      <View>{o.state !== '' && <Fold title="Deadlines and rules" lead="What you sent it for"><View style={{ gap: 14 }}><Rules {...row} /></View></Fold>}
        <Fold title="Where it is" lead={R.placeOf(o) || 'City and country, so premieres can be worked out'} start={!R.placeOf(o)}><Place {...row} /></Fold>
        <Fold title="Notes" lead={o.note.trim().slice(0, 90)}><Field bare label="Notes" value={o.note} multiline maxLength={R.LIMITS.note} onChangeText={(note) => type({ note })} style={F0} /></Fold></View>
      <Off onPress={() => { p.act(R.dropFest(now, id), 'taking off a festival'); x.card.show(null); }}>Take it off the list</Off>
    </View>
  );
}
const Place = ({ o, type }) => <View style={{ gap: 10 }}><Field label="City" value={o.city} maxLength={80} onChangeText={(city) => type({ city })} style={F0} /><Field label="State or region" value={o.region} maxLength={80} onChangeText={(region) => type({ region })} style={F0} /><Field label="Country" value={o.country} maxLength={80} onChangeText={(country) => type({ country })} style={F0} /></View>;

/** Its deadlines with what each one costs, where to send it, and the rules that can shut a film out. */
function Rules({ o, type, act }) {
  const set = (id, more) => (f) => R.setIn(f, 'deadlines', id, more);
  return (
    <>
      <View style={{ gap: 10 }}><T kind="strong">Deadlines</T>
        {o.deadlines.map((d) => <View key={d.id} style={s.part}><Field label="Which one" value={d.name} maxLength={40} placeholder="Early bird" onChangeText={(name) => type(set(d.id, { name }))} style={F0} /><View style={s.two}><DayField label="Day" value={d.on} clearable onChange={(on) => act(set(d.id, { on }), 'changing a deadline')} style={[F0, s.half]} /><Money label="Fee" cents={d.fee} max={R.LIMITS.fee} onChange={(fee) => type(set(d.id, { fee }))} style={s.half} /></View><Off onPress={() => act((f) => R.dropIn(f, 'deadlines', d.id), 'taking off a deadline')} /></View>)}
        {o.deadlines.length < R.LIMITS.deadlines && <Btn small style={{ alignSelf: 'flex-start' }} onPress={() => act((f) => R.addIn(f, 'deadlines', { name: ['Early bird', 'Regular', 'Late', 'Extended'][f.deadlines.length] ?? '' }), 'adding a deadline')}>{o.deadlines.length ? 'Add another' : 'Add a deadline'}</Btn>}</View>
      <Pick label="Where you send it" value={o.via} options={R.VIA} onChange={(via) => act({ via }, 'saying where it\'s sent')} style={F0} />
      <Field label="Its page" value={o.link} maxLength={R.LIMITS.link} {...URL} onChangeText={(link) => type({ link })} style={F0} />
      <Field label="Category" value={o.category} maxLength={R.LIMITS.category} placeholder="Narrative short" onChangeText={(category) => type({ category })} style={F0} />
      <View style={{ gap: 4 }}><Pick label="Premiere it asks for" value={o.wants} options={R.WANTS} onChange={(wants) => act({ wants }, 'changing the premiere it asks for')} style={F0} /><Check label="The film can't be online yet" on={o.offline} onChange={(offline) => act({ offline }, 'changing its rules')} /></View>
      <Field label="Longest film it takes, in minutes" value={o.longest ? String(o.longest) : ''} inputMode="numeric" maxLength={3} onChangeText={(t) => type({ longest: Number(t.replace(/\D/g, '')) || 0 })} style={F0} />
    </>
  );
}
function Before({ x, kit, o, today, ...q }) {
  const d = R.nextDeadline(o, today); const link = linkOf(o.link); const to = link || (o.via === 'filmfreeway' ? R.FILMFREEWAY : '');
  return (
    <View style={{ gap: 16 }}>
      <View style={s.box}><T kind="strong">{d ? `${d.name || 'Next deadline'}: ${day(d.on)}${d.fee ? `, ${cash(d.fee)}` : ''}` : 'Send it yourself, then say so here'}</T><T kind="small">{o.via === 'filmfreeway' ? 'FilmFreeway takes films only from you, so open it, copy your answers across, and send it there.' : 'Open its page, copy your answers across, and send it there.'}</T><View style={s.line}><Go to={to}>{link ? 'Open its page' : 'Open FilmFreeway'}</Go><Btn small onPress={() => x.card.show({ kind: 'pack', id: 'pack' })}>Your answers</Btn></View></View>
      <Rules {...q} o={o} />
      {o.deadlines.some((k) => k.fee > 0) && <Fold title="Ask them to drop the fee" lead="Many say yes to a small film that asks early"><View style={{ gap: 10 }}><T selectable>{R.waiverFor(o, { kit: kit.now, from: kit.all.from, film: kit.all.film })}</T><CopyBtn text={R.waiverFor(o, { kit: kit.now, from: kit.all.from, film: kit.all.film })} /></View></Fold>}
    </View>
  );
}
function Sent({ o, type, act }) {
  return <View style={{ gap: 12 }}><View style={s.two}><DayField label="Sent" value={o.sent_on} clearable onChange={(sent_on) => act({ sent_on }, 'changing the day it was sent')} style={[F0, s.half]} /><Money label="What you paid" cents={o.paid} max={R.LIMITS.fee} onChange={(paid) => type({ paid })} style={s.half} /></View><DayField label="The day they answer" value={o.hears} clearable onChange={(hears) => act({ hears }, 'changing the day they answer')} style={F0} /><Field label="Tracking number" value={o.tracking} maxLength={60} autoCapitalize="characters" autoCorrect={false} onChangeText={(tracking) => type({ tracking })} style={F0} /><T kind="small">FilmFreeway writes to you when the answer changes. When it does, change it here too.</T></View>;
}
function In({ x, kit, p, now, o, type, act, about, today }) {
  const says = R.premiereAt(now.list, o, about.home); const left = o.asks.filter((a) => !a.done).length;
  return (
    <View style={{ gap: 18 }}>
      <Tell x={x} p={p} o={o} film={kit.all.film} today={today} />
      <View style={{ gap: 10 }}><H>When it plays</H>
        {o.shows.map((q) => <View key={q.id} style={s.part}><View style={s.two}><DayField label="Day" value={q.on} clearable onChange={(on) => act((f) => R.setIn(f, 'shows', q.id, { on }), 'changing a screening')} style={[F0, s.half]} /><TimeField label="Time" value={q.at} near={1140} clearable onChange={(v) => act((f) => R.setIn(f, 'shows', q.id, { at: v === null ? null : ((v % 1440) + 1440) % 1440 }), 'changing a screening')} style={[F0, s.half]} /></View><Field label="Where" value={q.venue} maxLength={R.LIMITS.name} onChangeText={(venue) => type((f) => R.setIn(f, 'shows', q.id, { venue }))} style={F0} /><Field label="Tickets" value={q.tickets} maxLength={R.LIMITS.link} placeholder="The link to buy them" {...URL} onChangeText={(tickets) => type((f) => R.setIn(f, 'shows', q.id, { tickets }))} style={F0} /><Check label="You'll talk to the audience after" on={q.talk} onChange={(talk) => act((f) => R.setIn(f, 'shows', q.id, { talk }), 'changing a screening')} /><Off onPress={() => act((f) => R.dropIn(f, 'shows', q.id), 'taking off a screening')} /></View>)}
        {o.shows.length < R.LIMITS.shows && <Btn small style={{ alignSelf: 'flex-start' }} onPress={() => act((f) => R.addIn(f, 'shows', { on: f.starts }), 'adding a screening')}>{o.shows.length ? 'Add another screening' : 'Add a screening'}</Btn>}
        <View style={s.two}><DayField label="Festival starts" value={o.starts} clearable onChange={(starts) => act({ starts }, 'changing its days')} style={[F0, s.half]} /><DayField label="Ends" value={o.ends} clearable onChange={(ends) => act({ ends }, 'changing its days')} style={[F0, s.half]} /></View>
        {says ? <T>This would be the {says.replace(/^(World|International)/, (w) => w.toLowerCase()).replace('Premiere', 'premiere')}. <T kind="small">Worked out from the festivals here. The festival has the last word.</T></T> : null}</View>
      <View style={{ gap: 6 }}><DayField label="Keep it quiet until" value={o.quiet} clearable onChange={(quiet) => act({ quiet }, 'changing the quiet day')} style={F0} /><T kind="small">Many festivals announce their films first. Until that day, nothing about it goes on the film&apos;s page, and nobody gets pictures to post.</T></View>
      <Fold title="What they asked for" lead={o.asks.length ? (left ? `${many(left, 'thing')} left to send` : 'All sent') : 'Files, days and guest names'} start={left > 0}><View style={{ gap: 4 }}>{o.asks.map((a) => <Asked key={a.id} a={a} type={type} act={act} />)}{o.asks.length < R.LIMITS.asks && <Btn small style={{ alignSelf: 'flex-start', marginTop: 6 }} onPress={() => act((f) => R.addIn(f, 'asks'), 'adding something they asked for')}>Add something</Btn>}</View></Fold>
      <Fold title="Awards" lead={o.awards.map((a) => [R.AWARDS.find(([k]) => k === a.kind)[1], a.name].filter(Boolean).join(', ')).join('. ') || 'They go in the laurels'}><View style={{ gap: 10 }}>{o.awards.map((a) => <View key={a.id} style={s.part}><Pick label="Award" value={a.kind} options={R.AWARDS} onChange={(kind) => act((f) => R.setIn(f, 'awards', a.id, { kind }), 'changing an award')} style={F0} /><Field label="For" value={a.name} maxLength={R.LIMITS.name} placeholder="Best short film" onChangeText={(name) => type((f) => R.setIn(f, 'awards', a.id, { name }))} style={F0} /><Off onPress={() => act((f) => R.dropIn(f, 'awards', a.id), 'taking off an award')} /></View>)}{o.awards.length < R.LIMITS.awards && <Btn small style={{ alignSelf: 'flex-start' }} onPress={() => act((f) => R.addIn(f, 'awards'), 'adding an award')}>Add an award</Btn>}</View></Fold>
      <View style={{ gap: 8 }}><Field label="Your film on their schedule" value={o.schedule} maxLength={R.LIMITS.link} placeholder="The link to its page there" {...URL} onChangeText={(schedule) => type({ schedule })} style={F0} />{linkOf(o.schedule) ? <View style={s.line}><Go to={linkOf(o.schedule)}>Open it</Go>{x.has('listings') && <Btn small onPress={() => x.go('listings', { kind: 'proof', id: 'proof' })}>Use it for IMDb</Btn>}</View> : <T kind="small">This is the proof IMDb looks for before it adds a film.</T>}</View>
      <Fold title="What you paid" lead={o.paid ? cash(o.paid) : 'Nothing yet'}><Money label="What you paid" cents={o.paid} max={R.LIMITS.fee} onChange={(paid) => type({ paid })} /></Fold>
    </View>
  );
}
function Asked({ a, type, act }) {
  const [open, setOpen] = useState(!a.name);
  if (!open) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ flex: 1 }}><Check label={a.name} on={a.done} onChange={(done) => act((f) => R.setIn(f, 'asks', a.id, { done }), done ? 'ticking something off' : 'taking back a tick')} /></View><Btn small quiet accessibilityLabel={`Change ${a.name}`} onPress={() => setOpen(true)}>{a.by ? short(a.by) : 'Day'}</Btn></View>;
  return <View style={[s.part, { marginVertical: 6 }]}><Field label="What" value={a.name} maxLength={R.LIMITS.name} onChangeText={(name) => type((f) => R.setIn(f, 'asks', a.id, { name }))} style={F0} /><DayField label="By" value={a.by} clearable onChange={(by) => act((f) => R.setIn(f, 'asks', a.id, { by }), 'changing the day')} style={F0} /><View style={s.line}><Btn small disabled={!a.name} onPress={() => setOpen(false)}>Done</Btn><Btn small quiet onPress={() => act((f) => R.dropIn(f, 'asks', a.id), 'taking something off')}>Take it off</Btn></View></View>;
}
/** The news for everybody who has signed. It goes to their own page, with things to post. */
function Tell({ x, p, o, film, today }) {
  const told = p.all.told[o.id]; const [again, setAgain] = useState(false); const [words, setWords] = useState(null); const a = useAction(); const text = words ?? (told?.words || R.newsFor(o, film)); const quiet = R.hushed(o, today);
  if (!o.name) return null; if (told && !again) return <View style={s.box}><Tag tone="ok">The cast and crew know</Tag><T>{told.seen ? `${told.seen} of ${many(p.all.people, 'person', 'people')} ${told.seen === 1 ? 'has' : 'have'} looked.` : `Told ${short(told.at.slice(0, 10))}. Nobody has looked yet.`}</T>{x.isProducer ? <Btn small style={{ alignSelf: 'flex-start' }} onPress={() => setAgain(true)}>Tell them again</Btn> : null}</View>;
  if (!x.isProducer) return <View style={s.box}><T>A producer tells the cast and crew. Then each of them gets pictures and words to post.</T></View>; if (!p.all.people) return <View style={s.box}><T kind="strong">Nobody to tell yet</T><T kind="small">Once people have signed, they get the news on their own page, with pictures and words to post.</T></View>;
  const go = () => a.run(async () => { await p.d.save(); const { saveError } = p.d.get(); if (saveError) throw saveError; await p.tell(o.id, text); await p.d.reload(); setAgain(false); setWords(null); });
  return <View style={[s.box, { borderColor: c.gold }]}><T kind="strong">Tell the cast and crew</T><T kind="small">It goes to the {many(p.all.people, 'person who has signed', 'people who have signed')}, on their own page. {quiet ? `They're asked to keep it to themselves until ${short(o.quiet)}, and get things to post from that day.` : 'They get pictures, cuts and words to post.'}</T><Field label="What to say" multiline value={text} maxLength={1000} onChangeText={setWords} style={F0} /><View style={s.line}><Btn main disabled={a.busy || !text.trim()} onPress={go}>{a.busy ? 'Telling them' : 'Tell them'}</Btn>{again && <Btn quiet onPress={() => setAgain(false)}>Not now</Btn>}</View><ErrorNote error={a.error} /></View>;
}

function Pack({ x, kit, p }) {
  const w = factsOf(kit, p); const pack = R.packOf(w); const [said, say] = useState({ id: '', word: '' }); const copy = async (r) => say({ id: r.id, word: await copyText(r.value) }); const to = (r) => (!r.fix || (r.fix.room && !x.has(r.fix.room)) ? null : () => (r.fix.room ? x.go(r.fix.room, r.fix.card) : x.card.show(r.fix.card)));
  return (
    <View style={{ gap: 18 }}>
      <H say="FilmFreeway keeps your film once it's typed in, so this is mostly a one-time job. Each answer comes from the rest of the app.">{pack.ready ? 'Everything is here' : `${many(pack.left.length, 'thing')} missing`}</H>
      <View style={s.line}><Go to={R.FILMFREEWAY}>Open FilmFreeway</Go><Btn small onPress={async () => say({ id: 'file', word: await saveFile(fileName(w.film.title, 'for festivals.txt'), packText(w.film.title, pack.groups), 'text/plain') })}>Save it as a file</Btn>{said.id === 'file' && said.word ? <T kind="small">{said.word}</T> : null}</View>
      {pack.groups.map(([name, rows]) => <View key={name}><T kind="strong" style={{ marginBottom: 2 }}>{name}</T>{rows.map((r) => { const go = to(r); return (
        <View key={r.id} style={s.answer}><View style={{ flex: 1, minWidth: 0, gap: 2 }}><T kind="small">{r.name}</T>{r.value ? <T selectable numberOfLines={r.value.length > 220 ? 4 : undefined}>{r.value}</T> : <T color={r.state === 'missing' ? '#f2b66a' : c.muted}>{r.state === 'missing' ? 'Still missing' : 'Fine to leave out'}</T>}{r.say ? <T kind="small">{r.say}</T> : null}{said.id === r.id && said.word ? <T kind="small" color={c.ok} accessibilityLiveRegion="polite">{said.word}</T> : null}</View>
          <View style={{ alignItems: 'flex-end' }}>{r.value && !r.file ? <Btn small quiet accessibilityLabel={`${COPY} ${r.name}`} onPress={() => copy(r)}>{COPY}</Btn> : null}{go && !r.value ? <Btn small accessibilityLabel={`Add ${r.name}`} onPress={go}>Add</Btn> : null}</View></View>); })}</View>)}
    </View>
  );
}
function Facts({ p, now }) {
  const box = (k, label, q = {}) => <Field label={label} value={now[k]} maxLength={R.LIMITS.fact} onChangeText={(v) => p.d.change({ [k]: v })} style={F0} {...q} />; const yes = (k, label, say) => <View style={{ gap: 6 }}><T kind="strong">{label}</T><Choice label={label} options={R.YES_NO} value={now[k]} onChange={(v) => p.act({ [k]: v }, `saying ${R.NAMES[k]}`)} />{say ? <T kind="small">{say}</T> : null}</View>;
  return (
    <View style={{ gap: 14 }}>
      <H say="Festivals ask for these, and nothing else in the app does.">For festivals</H>
      {box('screener', 'Link to watch the film', { maxLength: R.LIMITS.link, placeholder: 'A private link, like Vimeo', ...URL, hint: 'If it has a password, type that in on their site. It\'s never kept here.' })}
      <DayField label="Finished on" value={now.finished} clearable onChange={(finished) => p.act({ finished }, 'saying when it was finished')} style={F0} />
      {yes('online', 'Can anyone watch it online now?', 'A few festivals turn those down. A private link doesn\'t count.')}{yes('first_film', 'Is it your first film?', 'Some festivals charge first-time filmmakers less, or have a prize for them.')}{yes('student', 'Is it a student film?')}
      {box('shot_in', 'Country it was shot in')}{box('format', 'Camera format', { placeholder: 'Digital, 4K' })}<View style={{ gap: 6 }}>{box('aspect', 'Shape of the picture')}{!now.aspect && <Chips>{['16:9', '1.85:1', '2.39:1', '4:3'].map((v) => <Chip key={v} onPress={() => p.act({ aspect: v }, 'picking the shape')}>{v}</Chip>)}</Chips>}</View>
      {box('cost', 'What it cost', { hint: 'You can leave this out. Festivals ask, and few say why.' })}{box('rights', 'Who has the rights to show it', { maxLength: R.LIMITS.rights, placeholder: 'All rights available' })}
    </View>
  );
}
function Cover({ kit, p, now }) {
  const start = () => p.act({ cover: R.coverFor({ kit: kit.now, from: kit.all.from, film: kit.all.film, now }) }, 'starting the letter');
  return <View style={{ gap: 14 }}><H say="Who you are, why this film, and why you'd love to show it there. A few sentences is plenty.">Cover letter</H>{!now.cover.trim() && <Btn small style={{ alignSelf: 'flex-start' }} onPress={start}>Start from your kit</Btn>}<Words label="Cover letter" value={now.cover} max={R.LIMITS.cover} canEdit min={260} hint="Hello," onChange={(cover) => p.d.change({ cover })} />{now.cover.trim() ? <CopyBtn text={now.cover} /> : null}</View>;
}
function Cut({ x, kit, p, now, id }) {
  const q = now.cuts.find((k) => k.id === id); if (!q) return <T>That cut isn&apos;t on the list any more.</T>; const type = (more) => p.d.change((n) => R.setCut(n, id, more)); const act = (more, say) => p.act(R.setCut(p.d.get().now, id, more), say); const people = kit.all.people.filter((k) => k.signed || q.who.includes(k.id));
  return (
    <View style={{ gap: 14 }}>
      <Field label="Name" value={q.name} maxLength={R.LIMITS.name} placeholder="Teaser, 30 seconds" onChangeText={(name) => type({ name })} style={F0} />
      <Field label="Link" value={q.link} maxLength={R.LIMITS.link} placeholder="Where they can download it" {...URL} onChangeText={(link) => type({ link })} style={F0} hint="Vimeo, Dropbox or Google Drive. Make sure anyone with the link can download it." />{linkOf(q.link) ? <Go to={linkOf(q.link)}>Open it</Go> : null}
      <View style={{ gap: 6 }}><T kind="strong">Shape</T><Choice label="Shape" options={R.SHAPES} value={q.shape} onChange={(shape) => act({ shape }, 'changing the shape')} /></View>
      <View style={{ gap: 8 }}><T kind="strong">Who gets it</T><T kind="small">{q.who.length ? 'Only the people you pick.' : 'Everyone who has signed. Pick people if this one is just for them.'}</T><Chips>{people.map((k) => <Chip key={k.id} on={q.who.includes(k.id)} onPress={() => act({ who: q.who.includes(k.id) ? q.who.filter((w) => w !== k.id) : [...q.who, k.id] }, 'changing who gets a cut')}>{k.credit || k.name}</Chip>)}</Chips></View>
      <Off onPress={() => { p.act({ cuts: now.cuts.filter((k) => k.id !== id) }, 'taking off a cut'); x.card.show(null); }}>Take it off the list</Off>
    </View>
  );
}
const s = StyleSheet.create({
  box: { gap: 8, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, part: { gap: 10, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.line },
  two: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, half: { flexGrow: 1, flexShrink: 1, flexBasis: 130 }, answer: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.soft },
});
