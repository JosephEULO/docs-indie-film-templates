// The panel beside the marketing kit: one of the words, a picture, somebody's photo, the credits, the facts, or the contact and links.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import * as K from '../../../web/src/lib/marketing.js';
import { post } from '../lib/api';
import { useAction } from '../lib/hooks';
import { pickPictures, shrink } from '../lib/pickPictures';
import { c } from '../theme';
import { Tag } from './CastParts';
import { Check, Pick } from './forms';
import { Shot, useKitBeside } from './Marketing';
import { Words } from './Plan';
import { Chip, Chips } from './PrevisParts';
import { Btn, ErrorNote, Fact, Field, Loading, T } from './ui';

export const marketingTitle = (o) => ({ word: 'Words', pic: 'Picture', person: 'Photo', credits: 'Credits', facts: 'Facts', links: 'Contact and links' })[o.kind];
export default function MarketingCard({ x, open }) {
  const p = useKitBeside(x); if (!p.now || !p.all) return <Loading />; const { now, all } = p; const q = { x, p, now, all }; const { kind, id } = open;
  if (kind === 'word') return <Word key={id} {...q} w={K.WORDS.find((w) => w.id === id)} />; if (kind === 'credits') return <Credits {...q} />; if (kind === 'facts') return <Facts {...q} />; if (kind === 'links') return <Links {...q} />;
  if (kind === 'pic') { const k = now.pics.find((y) => y.id === id); return k ? <Picture key={id} {...q} k={k} /> : <T>That picture isn't here any more.</T>; } const who = all.people.find((y) => y.id === id); return who ? <Person key={id} {...q} who={who} /> : <T>They aren't on the film any more.</T>;
}
const H = ({ children }) => <T kind="h2" accessibilityRole="header">{children}</T>; const F0 = { marginTop: 0 }; const Off = ({ children, onPress }) => <Btn small quiet style={{ marginLeft: -12 }} onPress={onPress}>{children}</Btn>;

/** Three ways to say it, from the guide, on the person's own key. Nothing is used until they pick one. */
export function Ways({ projectId, what, guide, before, onPick, enough = true }) {
  const [ways, set] = useState(null); const a = useAction(); if (!guide?.on) return null; const ask = () => a.run(async () => { await before?.(); set((await post(`/api/projects/${projectId}/marketing/words`, { what })).ways); });
  return (
    <View style={{ gap: 10 }}>
      <T kind="strong">From the guide</T>{ways?.map((w) => <View key={w.id} style={s.way}><T>{w.text}</T><T kind="small">{w.why}</T><Btn small accessibilityLabel={`Use this one: ${w.text.slice(0, 60)}`} onPress={() => onPick(w.text)}>Use this one</Btn></View>)}
      {!enough ? <T kind="small">Write a logline first. The guide works from what the film says about itself.</T> : guide.connected ? <Btn small disabled={a.busy} onPress={ask}>{a.busy ? 'Reading about your film' : ways ? 'Ask for others' : 'Ask for three ways to say it'}</Btn> : <T kind="small">Add your own Claude, Gemini or OpenAI key on your dashboard, and the guide can suggest a few to start from.</T>}<ErrorNote error={a.error} />
    </View>
  );
}
function Word({ x, p, now, all, w }) {
  const own = now[w.id]; const text = K.said(now, all.from, w.id); const from = K.borrowed(now, all.from, w.id); const n = K.wordsIn(text); const set = (v, say) => p.act({ [w.id]: v }, say); const oneLine = ['tagline', 'logline'].includes(w.id);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 3 }}><H>{w.name}</H><T kind="small">{w.say}</T></View>
      {from ? <><View style={s.box}><T>{text}</T><T kind="small">This comes from {w.from}, and changes when that does.</T></View><Btn small onPress={() => set(text, `copying the ${w.name.toLowerCase()} here`)}>Write a different one here</Btn></>
        : <><Words label={w.name} value={own} max={w.most} canEdit onChange={(v) => p.d.change({ [w.id]: oneLine ? v.replace(/\n/g, ' ') : v })} hint={HINT[w.id]} min={oneLine ? 74 : w.id === 'short' ? 140 : 240} /><T kind="small">{w.id === 'tagline' ? `${own.length} of ${w.most} letters` : `${n.toLocaleString('en-US')} ${n === 1 ? 'word' : 'words'}`}{w.id === 'short' && n > 75 ? '. Festivals often cut it after 50 to 75.' : ''}</T>{all.from[w.id] && own.trim() ? <Off onPress={() => set('', `going back to ${w.from}`)}>Go back to the one from {w.from}</Off> : null}</>}
      {w.guide && <Ways projectId={x.project.id} what={w.id} guide={all.guide} before={p.d.save} enough={all.hasStory || Boolean(K.said(now, all.from, 'logline') || now.short || now.long || now.treatment)} onPick={(t) => set(t, `picking a ${w.name.toLowerCase()}`)} />}
    </View>
  );
}
const HINT = { tagline: 'One line, under ten words', logline: 'A night-shift radio host', short: 'What happens, in the present tense', long: 'Set it up, bring in the trouble, and stop before the ending', statement: 'I made this because', treatment: 'The whole story, as it happens' };

function Picture({ x, p, now, all, k }) {
  const type = (more) => p.d.change((n) => K.setIn(n, 'pics', k.id, more)); const act = (more, say) => p.act(K.setIn(p.d.get().now, 'pics', k.id, more), say); const held = K.heldBack(k, all.people); const same = now.pics.filter((q) => (q.kind === 'poster') === (k.kind === 'poster')); const first = (k.kind === 'poster' ? K.posterOf(now) : K.leadStill(now))?.id === k.id;
  const lead = () => p.act({ pics: now.pics.map((q) => (same.includes(q) ? { ...q, lead: q.id === k.id, ...(q.id === k.id && { off: false }) } : q)) }, k.kind === 'poster' ? 'choosing the poster' : 'choosing the picture across the top');
  return (
    <View style={{ gap: 16 }}>
      <Shot p={p} of={k} large fit="contain" style={{ width: '100%', aspectRatio: Math.max(0.7, k.w / k.h), borderRadius: 4 }} />
      {held ? <View style={s.box}><T color="#f2b66a">{held} It stays off the film's page until then.</T></View> : null}
      <Pick label="What it is" value={k.kind} options={K.KINDS} onChange={(kind) => act({ kind, lead: false }, 'changing what a picture is')} style={F0} />
      {first ? <Tag tone="ok">{k.kind === 'poster' ? 'This is the poster' : 'It goes across the top of the film\'s page'}</Tag> : <Btn small onPress={lead}>{k.kind === 'poster' ? 'Use this as the poster' : 'Put it across the top of the page'}</Btn>}
      {k.kind !== 'poster' && <Check label="Show it on the film's page" on={!k.off} onChange={(on) => act({ off: !on }, on ? 'showing a picture' : 'leaving a picture off')} />}
      {all.castOn && all.people.length > 0 && <View style={{ gap: 8 }}><T kind="strong">Who's in it</T><Chips>{all.people.map((q) => <Chip key={q.id} on={k.who.includes(q.id)} onPress={() => act({ who: k.who.includes(q.id) ? k.who.filter((y) => y !== q.id) : [...k.who, q.id] }, 'saying who\'s in a picture')}>{q.name}</Chip>)}</Chips></View>}
      <Field label="Caption" value={k.caption} maxLength={K.LIMITS.caption} placeholder="June at the bus stop" onChangeText={(caption) => type({ caption })} style={F0} /><Field label={k.kind === 'poster' ? 'Who designed it' : 'Who took it'} value={k.by} maxLength={K.LIMITS.name} autoCapitalize="words" onChangeText={(by) => type({ by })} style={F0} />
      <Off onPress={() => { p.act(K.dropIn(now, 'pics', k.id), 'taking out a picture'); x.card.show(null); }}>Take it out of the kit</Off>
    </View>
  );
}
function Person({ x, p, who }) {
  const [id, words, tone] = K.faceState(who); const a = useAction(); const face = who.face; const theirs = face?.has && !face.byProducer; const add = () => a.run(async () => { const [file] = await pickPictures(1); if (file) { const r = await p.face(who.id, file, shrink); p.d.look({}); await p.d.reload(); return r; } return null; });
  const next = { stopped: 'Their agreement says the producer can\'t use their image until they have their copy. Once it\'s delivered and they restore it, everything here comes back by itself.', none: 'They can add one from their own page, under this film. Or put one in for them, and they say if it\'s OK.', unsigned: 'Once they\'ve signed their agreement, this counts.', waiting: 'It\'s on their page for this film, waiting for a yes.', guardian: 'Their guardian has a link of their own to look at it and answer.', ok: 'It can go on the film\'s page and to festivals. They can take it back at any time, and it comes off at once.' }[id];
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 3 }}><H>{who.credit}</H><T kind="small">{who.kind === 'actor' ? `Plays ${who.role}` : who.role}</T><Tag tone={tone}>{words}</Tag></View>
      {face?.has && <Shot p={p} of={{ id: who.id, colors: face.colors }} large say={who.name} style={{ width: '100%', aspectRatio: 0.8, borderRadius: 4 }} />}
      <T>{next}</T>{face?.bio ? <View style={{ gap: 4 }}><T kind="strong">What they wrote about themselves</T><T>{face.bio}</T></View> : null}
      {theirs ? <T kind="small">They added this one themselves, so only they can change it.</T> : <Btn small disabled={a.busy} onPress={add}>{a.busy ? 'Adding it' : face?.has ? 'Put in a different one' : 'Put one in for them'}</Btn>}<ErrorNote error={a.error} />{x.has('cast') && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.go('cast', { id: who.id })}>Open their card</Btn>}
    </View>
  );
}
function Credits({ x, p, now, all }) {
  const type = (id, more) => p.d.change((n) => K.setIn(n, 'credits', id, more)); const theirs = all.people.filter(K.nameOk); const waiting = all.people.filter((q) => !K.nameOk(q));
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}><H>Credits you add</H>{now.credits.length ? now.credits.map((r) => <View key={r.id} style={s.credit}><Field label="Job" value={r.role} maxLength={K.LIMITS.role} placeholder="Director, Writer" onChangeText={(role) => type(r.id, { role })} style={F0} /><Field label="Name" value={r.name} maxLength={K.LIMITS.name} autoCapitalize="words" onChangeText={(name) => type(r.id, { name })} style={F0} /><Off onPress={() => p.act(K.dropIn(now, 'credits', r.id), 'taking off a credit')}>Take it off</Off></View>) : <T kind="small">The director, writer and producer usually go here, if they aren't in Cast & Crew. One person can hold several jobs: write "Director, Writer".</T>}<Btn small onPress={() => p.act({ credits: [...now.credits, K.blank('credits')] }, 'adding a credit')}>Add a credit</Btn></View>
      {all.castOn && <View style={{ gap: 4 }}><H>From Cast & Crew</H>{theirs.length ? theirs.map((q) => <Fact key={q.id} k={q.role || 'Crew'} v={q.credit} />) : <T kind="small">Nobody has signed yet.</T>}{waiting.length > 0 && <T kind="small" style={{ marginTop: 8 }}>Not on it yet: {waiting.map((q) => q.name).join(', ')}. They go on once they've signed{waiting.some((q) => q.minor && q.signed) ? ', and for someone under 18, once their guardian says yes' : ''}.</T>}{x.has('cast') && <Btn small style={{ marginTop: 10 }} onPress={() => x.go('cast')}>Open Cast & Crew</Btn>}</View>}
    </View>
  );
}
function Facts({ p, now, all }) {
  const { from } = all; const g = K.said(now, from, 'genres'); const list = [...new Set([...g, ...K.GENRES])]; const flip = (v) => { const next = g.includes(v) ? g.filter((q) => q !== v) : [...g, v]; if (next.length <= K.LIMITS.genres) p.act({ genres: next }, 'changing the genres'); }; const near = { country: 'United States', language: 'English' };
  const box = (k, label, q = {}) => <View style={{ gap: 8 }}><Field label={label} value={now[k]} maxLength={K.LIMITS.place} onChangeText={(v) => p.d.change({ [k]: v })} style={F0} {...q} />{!now[k] && near[k] ? <Chips><Chip onPress={() => p.act({ [k]: near[k] }, `adding ${K.NAMES[k]}`)}>{near[k]}</Chip></Chips> : null}</View>; const digits = (k, n) => (v) => p.d.change({ [k]: v.replace(/\D/g, '').slice(0, n) });
  return (
    <View style={{ gap: 16 }}>
      <H>Facts</H><View style={{ flexDirection: 'row', gap: 12 }}><View style={{ flex: 1 }}>{box('year', 'Year', { inputMode: 'numeric', maxLength: 4, placeholder: String(new Date().getFullYear()), onChangeText: digits('year', 4) })}</View><View style={{ flex: 1 }}>{box('minutes', 'Minutes long', { inputMode: 'numeric', maxLength: 4, placeholder: from.minutes || '', onChangeText: digits('minutes', 4), hint: !now.minutes && from.minutes ? 'From your story plan or your latest cut' : undefined })}</View></View>
      <T kind="small" style={{ marginTop: -8 }}>The year is the one it first plays for an audience.</T>
      <View style={{ gap: 8 }}><T kind="strong">Genres</T><Chips>{list.map((v) => <Chip key={v} on={g.includes(v)} disabled={!g.includes(v) && g.length >= K.LIMITS.genres} onPress={() => flip(v)}>{v}</Chip>)}</Chips><T kind="small">Up to {K.LIMITS.genres}, the main one first.{K.borrowed(now, from, 'genres') ? ' These come from your story plan.' : ''}</T></View>
      {box('country', 'Country it was made in')}{box('language', 'Language spoken in it')}<Pick label="Color or black and white" value={now.picture} options={K.PICTURE} onChange={(picture) => p.act({ picture }, 'saying if it\'s in color')} style={F0} />
    </View>
  );
}
function Links({ p, now }) {
  const type = (id, more) => p.d.change((n) => K.setIn(n, 'links', id, more));
  return (
    <View style={{ gap: 16 }}>
      <H>Contact and links</H><Field label="Who to write to" value={now.contact} maxLength={K.LIMITS.contact} autoCapitalize="none" placeholder="An email address for the film" hint="It shows on the film's page, where anyone can read it. Use one made for the film, not your own." onChangeText={(contact) => p.d.change({ contact })} style={F0} />
      {now.links.map((l) => <View key={l.id} style={s.credit}><Field label="What it is" value={l.name} maxLength={K.LIMITS.name} placeholder="Instagram" onChangeText={(name) => type(l.id, { name })} style={F0} /><Field label="Link" value={l.link} maxLength={K.LIMITS.link} autoCapitalize="none" autoCorrect={false} inputMode="url" hint={l.link.trim().length > 6 && !linkOf(l.link) ? 'That doesn\'t look like a link yet.' : undefined} onChangeText={(link) => type(l.id, { link })} style={F0} /><Off onPress={() => p.act(K.dropIn(now, 'links', l.id), 'taking off a link')}>Take it off</Off></View>)}
      <Btn small disabled={now.links.length >= K.LIMITS.links} onPress={() => p.act({ links: [...now.links, K.blank('links')] }, 'adding a link')}>Add a link</Btn>
    </View>
  );
}
const s = StyleSheet.create({ box: { gap: 6, padding: 12, borderRadius: 6, backgroundColor: c.head }, way: { gap: 6, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: c.line }, credit: { gap: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.line } });
