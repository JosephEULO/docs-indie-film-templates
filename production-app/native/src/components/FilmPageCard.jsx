// The panel beside the film's page: its lettering and color, what's on it, its address, and putting it up or taking it down.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as F from '../../../web/src/lib/filmPage.js';
import { posterOf } from '../../../web/src/lib/marketing.js';
import { useAction } from '../lib/hooks';
import { addressOf } from '../lib/marketing';
import { day } from '../lib/schedule';
import { c, f } from '../theme';
import { SendLink, Tag } from './CastParts';
import { usePageNow } from './FilmPage';
import { A, Check } from './forms';
import { Chip, Chips } from './PrevisParts';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';
import { Swatch } from './VisionParts';

export const filmPageTitle = (o) => ({ look: 'Look', parts: 'What\'s on it', address: 'Address', live: 'Putting it up' })[o.id];
const PANELS = { look: Look, parts: Parts, address: Address, live: Live };
export default function FilmPageCard({ x, open }) { const all = usePageNow(x); if (!all.next || !all.page.all) return <Loading />; const Panel = PANELS[open.id]; return <Panel key={open.id} x={x} {...all} now={all.page.now} p={all.page} />; }
const H = ({ children, say }) => <View style={{ gap: 3 }}><T kind="h2" accessibilityRole="header">{children}</T>{say ? <T kind="small">{say}</T> : null}</View>;

function Look({ kit, p, now, next }) {
  const { tones } = next.data; const from = [...new Set((posterOf(kit.now)?.colors ?? next.data.lead?.colors ?? []).slice(0, 8))]; const title = kit.all.film.title;
  return (
    <View style={{ gap: 20 }}>
      <H say="The page takes its colors from your poster, so it looks like part of the film.">Look</H>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Lettering">{F.LOOKS.map((l) => { const on = now.look === l.id; return <Pressable key={l.id} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => p.act({ look: l.id }, 'changing the lettering')} style={({ hovered }) => [s.look, { backgroundColor: tones.bg }, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}><Text style={{ fontFamily: f.display, fontSize: 19, color: tones.fg }} numberOfLines={1}>{l.name}</Text><Text style={{ fontFamily: f.body, fontSize: 12.5, lineHeight: 17, color: tones.soft }}>{l.say}</Text></Pressable>; })}</View>
      <View style={{ gap: 8 }}><T kind="strong">Background</T><Choice label="Background" options={F.GROUNDS} value={now.ground} onChange={(ground) => p.act({ ground }, 'changing the background')} /></View>
      <View style={{ gap: 8 }}><T kind="strong">Color</T>{from.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{from.map((q) => <Swatch key={q} color={q} on={now.color === q} label={`Use ${q}`} onPress={() => p.act({ color: q }, 'picking a color')} />)}</View> : <T kind="small">Add a poster or a still to the kit, and its colors show up here.</T>}{now.color ? <Btn small quiet style={{ marginLeft: -12 }} onPress={() => p.act({ color: '' }, 'letting the poster choose')}>Let the poster choose</Btn> : from.length ? <T kind="small">The strongest color in the poster is used until you pick one. It's made lighter or darker where the words need it.</T> : null}</View>
      <T kind="small">For {title}, the title is sized to fill the width of whatever it's seen on.</T>
    </View>
  );
}
const FROM = { trailer: 'trailer', story: 'long', statement: 'statement', stills: 'stills', people: 'people', credits: 'credits', links: 'links', contact: 'contact', treatment: 'treatment', festivals: 'festivals' };
function Parts({ x, kit, p, now }) {
  const k = kit.now; const { from, people } = kit.all; const has = { trailer: k.trailer, long: k.long || k.short, statement: k.statement || from.statement, stills: k.pics.some((q) => q.kind !== 'poster'), people: people.some((q) => q.face?.has), credits: true, links: k.links.length, contact: k.contact, treatment: k.treatment.trim(), festivals: p.all.festivals?.length };
  return (
    <View style={{ gap: 14 }}>
      <H say="The title, the logline, the poster and the names on it are always there. A part with nothing in it leaves no gap.">What's on it</H>
      <View>{F.PARTS.map(([id, name]) => { const on = F.shows(now, id); return <View key={id}><Check label={name} on={on} onChange={() => p.act(F.flip(now, id), on ? `taking off ${name.toLowerCase()}` : `putting on ${name.toLowerCase()}`)} />{on && !has[FROM[id]] ? <T kind="small" style={s.under}>{id === 'festivals' ? 'It fills in when a festival says yes' : 'Nothing in the kit for this yet'}</T> : id === 'treatment' ? <T kind="small" style={s.under}>It tells the whole story, ending included</T> : null}</View>; })}</View>
      <Btn small onPress={() => x.go('marketing')}>Open the marketing kit</Btn>
    </View>
  );
}
function Address({ kit, p, now, live, page }) {
  const { all } = page; const [text, setText] = useState(now.slug); const [own, setOwn] = useState(now.domain); const like = F.slugOf(kit.all.film.title); const bad = now.slug ? F.slugTrouble(now.slug) : ''; const taken = p.saveError?.data?.code === 'taken'; const set = (v) => { setText(v); p.d.change({ slug: F.slugOf(v) }); };
  return (
    <View style={{ gap: 18 }}>
      <H say="Short and easy to say out loud works best. It goes on the poster too.">Address</H>
      <View style={{ gap: 8 }}><Field label="Name in the address" value={text} maxLength={F.LIMITS.slug + 10} autoCapitalize="none" autoCorrect={false} placeholder={like} onChangeText={set} style={{ marginTop: 0 }} />{!text && like ? <Chips><Chip onPress={() => set(like)}>{like}</Chip></Chips> : null}{now.slug ? <T selectable color={c.fg} style={{ fontFamily: f.mid }}>{addressOf(now, all)}</T> : null}{taken || bad ? <T color={c.bad} accessibilityRole="alert">{taken ? p.saveError.message : bad}</T> : null}{live ? <T kind="small">The page is up. If you change this, the old address stops working.</T> : null}</View>
      <View style={{ gap: 10 }}><T kind="strong">Where it lives</T><Choice wrap label="Where it lives" options={[['app', 'Here'], ['sub', 'A film address'], ['own', 'Your own']]} value={now.address} onChange={(address) => p.act({ address }, 'changing where it lives')} />
        {now.address === 'app' ? <T kind="small">No charge, and it works as soon as you put it up.</T> : now.address === 'sub' ? <><T selectable>{(now.slug || like)}.{F.FILM_DOMAIN}</T><T kind="small">No charge. {all.subOn ? 'It works as soon as you put it up.' : 'These addresses aren\'t switched on yet. Your page uses the one above until they are, and then moves by itself.'}</T></>
          : <><Field label="Your address" value={own} maxLength={F.LIMITS.domain} autoCapitalize="none" autoCorrect={false} inputMode="url" placeholder="myfilm.com" hint={own.trim() && !F.domainOf(own) ? 'That doesn\'t look like a web address yet.' : undefined} onChangeText={(v) => { setOwn(v); p.d.change({ domain: F.domainOf(v) }); }} style={{ marginTop: 0 }} /><T kind="small">Buy it in your own Cloudflare account, so it's yours and stays yours. One you already have works too. <A href="https://developers.cloudflare.com/registrar/get-started/register-domain/">How to buy one</A></T><T kind="small">Connecting it isn't switched on yet. Your page uses the address above until it is.</T></>}</View>
    </View>
  );
}
function Live({ x, kit, p, now, next, live, old }) {
  const a = useAction(); const [down, setDown] = useState(false); const { stop, know } = F.beforeLive(now, next.data, next.held); const go = (up) => a.run(async () => { await kit.d.save(); await p.d.save(); if (kit.d.get().saveError || p.d.get().saveError) throw kit.d.get().saveError ?? p.d.get().saveError; await p.live(up); setDown(false); await p.d.reload(); });
  const open = next.data.people.length;
  return (
    <View style={{ gap: 16 }}>
      <H>{live ? 'The page is up' : 'Put it up'}</H>
      {live ? <><Tag tone={old ? 'warn' : 'ok'}>{old ? 'You\'ve changed things since' : `Up since ${day(live.at.slice(0, 10))}`}</Tag><SendLink intro="Anyone with this address can open it." link={live.url} /><Btn small accessibilityRole="link" onPress={() => Linking.openURL(live.url)}>Open it</Btn></> : <T>Anyone on the web will be able to open it, and search engines can find it. It goes up at {now.slug ? addressOf(now, p.all) : 'the address you give it'}.</T>}
      {stop.length > 0 && <View style={s.box}><T kind="strong">Before it can go up</T>{stop.map((t) => <T key={t}>{t}</T>)}{F.slugTrouble(now.slug) ? <Btn small onPress={() => x.card.show({ kind: 'page', id: 'address' })}>Give it an address</Btn> : null}</View>}
      {know.length > 0 && <View style={s.box}><T kind="strong">Good to know</T>{know.map((t) => <T key={t}>{t}</T>)}</View>}
      {!live && <T kind="small">{open ? `It shows ${open} ${open === 1 ? 'person\'s photo' : 'people\'s photos'}. ` : ''}Anyone can take their photo back later, and it comes off the page at once.</T>}
      {x.isProducer ? <>{(!live || old) && <Btn main disabled={a.busy || stop.length > 0} onPress={() => go(true)}>{a.busy ? 'One moment' : live ? 'Put up what\'s changed' : 'Put it up for everyone'}</Btn>}{live && (down ? <View style={s.box}><T>People who open the address will see that there's no film there. You can put it up again.</T><View style={{ flexDirection: 'row', gap: 8 }}><Btn small disabled={a.busy} onPress={() => go(false)}>Take it down</Btn><Btn small quiet onPress={() => setDown(false)}>Keep it up</Btn></View></View> : <Btn small quiet style={{ marginLeft: -12 }} onPress={() => setDown(true)}>Take the page down</Btn>)}</> : <T>A producer puts the page up, or takes it down.</T>}<ErrorNote error={a.error} />
      <T kind="small">What you type in the kit after this stays here until you put it up too.</T>
    </View>
  );
}
const s = StyleSheet.create({ look: { gap: 3, padding: 12, borderRadius: 5, borderWidth: 1.5, borderColor: c.line }, under: { marginLeft: 34, marginTop: -6, marginBottom: 6 }, box: { gap: 8, padding: 12, borderRadius: 6, backgroundColor: c.head } });
