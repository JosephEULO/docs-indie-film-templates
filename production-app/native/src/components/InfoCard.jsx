// The panel beside the information page: one person, one place or one vendor. A person's details are changed in Cast & Crew, where they
// also fill them in themselves; places and vendors are written here.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import * as I from '../../../web/src/lib/infoPage.js';
import { lacks } from '../lib/info';
import { c } from '../theme';
import { Tag } from './CastParts';
import { openMap, useInfoBeside } from './Info';
import { Chip, Chips } from './PrevisParts';
import { Avatar, Btn, Fact, Field, Loading, T } from './ui';

export const infoTitle = (o) => ({ person: 'Person', place: 'Place', vendor: 'Vendor' })[o.kind];
export default function InfoCard({ x, open }) {
  const p = useInfoBeside(x); if (!p.now || !p.all) return <Loading />; const q = { x, p };
  const it = open.kind === 'person' ? p.all.people.find((y) => y.id === open.id) : p.now[`${open.kind}s`]?.find((y) => y.id === open.id); if (!it) return <T>That isn't here any more.</T>;
  return open.kind === 'person' ? <Person key={it.id} {...q} q={it} /> : open.kind === 'place' ? <Place key={it.id} {...q} q={it} /> : <Vendor key={it.id} {...q} q={it} />;
}
const Off = ({ children, onPress }) => <Btn small quiet style={{ marginLeft: -12 }} onPress={onPress}>{children}</Btn>;
const Call = ({ phone, email }) => (phone || email ? <View style={s.line}>{phone ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`)}>Call</Btn> : null}{phone ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(`sms:${phone.replace(/[^\d+]/g, '')}`)}>Text</Btn> : null}{email ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${email}`)}>Email</Btn> : null}</View> : null);

function Person({ x, q }) {
  const imdb = linkOf(q.imdb); const lack = lacks(q);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar name={q.name || '?'} size={44} /><View style={{ flex: 1 }}><T kind="h2">{q.name}</T><T>{q.role}</T><Tag tone={['Signed', 'Wrapped'].includes(q.status) ? 'ok' : 'info'}>{q.status}</Tag></View></View>
      <View><Fact k="Phone" v={q.minor ? 'Under 18, so it isn\'t shown' : q.phone} /><Fact k="Email" v={q.email} /><Fact k="Department" v={q.kind === 'actor' ? '' : q.department} />{q.guardian && <Fact k="Guardian" v={[q.guardian.name, q.guardian.email].filter(Boolean).join('\n')} />}</View>
      <Call phone={q.minor ? '' : q.phone} email={q.minor ? q.guardian?.email : q.email} />
      {imdb ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(imdb)}>Open their IMDb page</Btn> : null}
      {lack ? <T kind="small">{lack}. They can add it from the link you invited them with.</T> : null}
      {!['Signed', 'Wrapped'].includes(q.status) && <T kind="small">They show on call sheets once they've signed.</T>}
      {x.has('cast') && <Btn onPress={() => x.go('cast', { id: q.id })}>Open in Cast & Crew</Btn>}
    </View>
  );
}
function Place({ x, p, q }) {
  const type = (more) => p.d.change((n) => I.setIn(n, 'places', q.id, more)); const [spot, setSpot] = useState(''); const got = I.readPin(spot); const bad = spot.trim() && !got;
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}><T kind="strong">What it's for</T><Chips>{I.KINDS.map(([k, l]) => <Chip key={k} on={q.kind === k} onPress={() => p.act(I.setIn(p.d.get().now, 'places', q.id, { kind: k }), 'changing what a place is for')}>{l}</Chip>)}</Chips></View>
      <View style={{ gap: 12 }}>
        <Field label="Name" value={q.name} maxLength={I.LIMITS.name} placeholder={q.kind === 'hospital' ? 'The hospital\'s name' : 'Moonlight Diner'} onChangeText={(name) => type({ name })} style={{ marginTop: 0 }} />
        <Field label="Address" value={q.address} maxLength={I.LIMITS.line} autoComplete="street-address" onChangeText={(address) => type({ address })} style={{ marginTop: 0 }} />
        <Field label={q.kind === 'hospital' ? 'Emergency desk' : 'Who to ask for'} value={q.contact} maxLength={I.LIMITS.name} onChangeText={(contact) => type({ contact })} style={{ marginTop: 0 }} />
        <Field label="Phone" value={q.phone} maxLength={40} keyboardType="phone-pad" onChangeText={(phone) => type({ phone })} style={{ marginTop: 0 }} /></View>
      <View style={s.part}><T kind="strong">Exact spot on the map</T>
        {q.pin ? <><T>Pinned at {q.pin.lat}, {q.pin.lon}. The map on a call sheet opens right there.</T><Off onPress={() => p.act(I.setIn(p.d.get().now, 'places', q.id, { pin: null }), 'taking a pin off')}>Take the pin off</Off></>
          : <><Field label="Map link or coordinates" value={spot} autoCapitalize="none" autoCorrect={false} placeholder="40.7128, -74.0060" hint={bad ? 'There\'s no spot in that. Open the map, press and hold the place, and copy the numbers.' : 'For a gate, a field or a back door the address gets wrong.'} onChangeText={setSpot} style={{ marginTop: 0 }} />
            <Btn small disabled={!got} onPress={() => { p.act(I.setIn(p.d.get().now, 'places', q.id, { pin: got }), 'pinning a place'); setSpot(''); }}>Pin it</Btn></>}
        {I.mapOf(q) ? <Btn small accessibilityRole="link" onPress={() => openMap(q)}>Open the map</Btn> : null}</View>
      <Field label="Note" value={q.note} maxLength={I.LIMITS.note} multiline placeholder="Which door, where to load in, what to keep quiet" onChangeText={(note) => type({ note })} style={{ marginTop: 0 }} />
      <Off onPress={() => { p.act(I.dropIn(p.d.get().now, 'places', q.id), `taking off ${q.name || 'a place'}`); x.card.show(null); }}>Take this place off</Off>
    </View>
  );
}
function Vendor({ x, p, q }) {
  const type = (more) => p.d.change((n) => I.setIn(n, 'vendors', q.id, more)); const link = linkOf(q.link); const box = (k, label, more) => <Field label={label} value={q[k]} maxLength={I.LIMITS.line} onChangeText={(v) => type({ [k]: v })} style={{ marginTop: 0 }} {...more} />;
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 12 }}>{box('name', 'Name', { maxLength: I.LIMITS.name })}{box('what', 'What you get from them', { placeholder: 'Two lights and a dolly' })}{box('when', 'When', { placeholder: 'Pick up Thursday, back Monday' })}{box('contact', 'Who to ask for', { maxLength: I.LIMITS.name })}{box('phone', 'Phone', { maxLength: 40, keyboardType: 'phone-pad' })}{box('email', 'Email', { autoCapitalize: 'none', keyboardType: 'email-address' })}
        {box('link', 'Link', { maxLength: I.LIMITS.link, autoCapitalize: 'none', keyboardType: 'url', hint: q.link.trim() && !link ? 'That doesn\'t look like a web address.' : undefined })}</View>
      <Call phone={q.phone} email={q.email} />{link ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(link)}>Open their page</Btn> : null}
      {box('note', 'Note', { maxLength: I.LIMITS.note, multiline: true })}
      <Off onPress={() => { p.act(I.dropIn(p.d.get().now, 'vendors', q.id), `taking off ${q.name || 'a vendor'}`); x.card.show(null); }}>Take this vendor off</Off>
    </View>
  );
}
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, part: { gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line } });
