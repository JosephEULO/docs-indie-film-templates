// Getting listed and written about (module 'listings'): every answer IMDb's form asks for, ready to copy, a file for indieMdb, and the
// magazines. IMDb takes new films by hand only, so the app gets the answers ready and the filmmaker sends them.
import { useState } from 'react';
import { Linking, Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import { linkOf } from '../../../web/src/lib/casting.js';
import * as L from '../../../web/src/lib/listings.js';
import { get, put } from '../lib/api';
import { todayIs } from '../lib/dates';
import { useDraft, useLayout } from '../lib/hooks';
import { andList } from '../lib/plan';
import { fileName, imdbText, makeListing } from '../lib/marketing';
import { saveFile } from '../lib/saveFile';
import { short } from '../lib/post';
import { c } from '../theme';
import { Tag } from './CastParts';
import { Row, Top } from './Footage';
import { A } from './forms';
import { Bar, Failed, H, Trouble, useKit, useKitBeside } from './Marketing';
import { useOpen } from './Plan';
import { Btn, Choice, Field, T } from './ui';

export const listingFor = (x) => (x.kept[`listing:${x.project.id}`] ??= makeListing(x.project.id, { get, put }));
export const useListingBeside = (x) => { const p = listingFor(x); return { ...useDraft(p.d), ...p }; };
/** What to give each part: the kit, what else the film says, and where its page is. */
export const wants = (kit, p) => ({ now: kit.now, listing: p.now, from: kit.all.from, people: kit.all.people, film: kit.all.film, site: p.all.site, own: p.all.own });
export function useListingNow(x) { const kit = useKitBeside(x); const p = useListingBeside(x); return { kit, p, ready: Boolean(kit.now && kit.all && p.now && p.all) }; }
export async function copyText(t) { try { if (Platform.OS === 'web') { await window.navigator.clipboard.writeText(t); return 'Copied'; } await Share.share({ message: t }); return ''; } catch { return 'Select it to copy'; } }
export const PRESS_TONE = { '': '', sent: 'warn', yes: 'ok', out: 'ok', no: '' };

export default function Listings({ x }) {
  const kit = useKit(x); const p = useOpen(listingFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); if (!kit.now || !p.now || !p.all || !kit.all) return <Failed p={kit.error ? kit : p} />;
  const pad = layout === 'compact' ? 16 : 20; const roomy = Math.min(wide, 980) - pad * 2 >= 560; const q = { x, kit, p, now: p.now, roomy, w: wants(kit, p) };
  return (
    <View key="listings" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 28 }}>
        <View style={{ gap: 10 }}><Bar p={p} /><Trouble p={p} names={L.NAMES} own={['outline', 'pitch']} /><Top title="Listings & press" say="Where people look a film up, and who might write about it. Everything here comes from the marketing kit." /></View>
        <Imdb {...q} /><Mdb {...q} /><Press {...q} />
      </View></ScrollView>}
    </View>
  );
}

function Imdb({ x, p, now, roomy, w }) {
  const pack = L.imdbPack(w); const [said, say] = useState({ id: '', word: '' }); const copy = async (id, t) => say({ id, word: await copyText(t) }); const link = linkOf(now.imdb_link); const word = (id) => (said.id === id && said.word ? <T kind="small" accessibilityLiveRegion="polite">{said.word}</T> : null); const save = async () => say({ id: 'file', word: await saveFile(fileName(w.film.title, 'for IMDb.txt'), imdbText(w.film.title, pack), 'text/plain') });
  const act = { outline: () => x.card.show({ kind: 'outline', id: 'outline' }), proof: () => x.card.show({ kind: 'proof', id: 'proof' }), site: () => x.go('film_page') }; const fix = (r) => act[r.id] ?? (r.id.startsWith('job-') ? () => x.go('marketing', { kind: 'credits', id: 'credits' }) : r.id === 'summary' ? () => x.go('marketing', { kind: 'word', id: 'long' }) : r.id === 'title' || r.id === 'type' ? null : () => x.go('marketing', { kind: 'facts', id: 'facts' })); const can = (r) => r.id !== 'site' || x.has('film_page');
  return (
    <View style={{ gap: 14 }}>
      <H say="IMDb takes new films from people, not from apps. Open its form, copy each answer across, and send it. It usually answers within two days.">IMDb</H>
      <View style={[s.box, pack.ready && { borderColor: c.ok }]}><T kind="strong">{pack.ready ? 'Everything IMDb needs is here' : 'Not enough for IMDb yet'}</T>{pack.ready ? null : <T>It still needs {andList(pack.left)}.</T>}{pack.left.some((t) => /someone else/.test(t)) ? <T kind="small">This is usually the last one. A film's own page doesn't count as proof, so most films go on IMDb once a festival has put them on its schedule.</T> : null}</View>
      {pack.groups.map(([name, rows]) => <View key={name}><T kind="strong" style={{ marginBottom: 2 }}>{name}</T>{rows.map((r) => { const go = can(r) && fix(r); return (
        <View key={r.id} style={[s.row, !roomy && { flexWrap: 'wrap', rowGap: 3 }]}><T kind="small" style={{ width: roomy ? 150 : '100%', paddingTop: roomy ? 1 : 0 }}>{r.name}</T>
          <View style={{ flex: 1, minWidth: 180, gap: 2 }}>{r.value ? <T selectable>{r.value}</T> : <T color={r.state === 'missing' ? '#f2b66a' : c.muted}>{r.state === 'missing' ? 'Still missing' : 'Not needed, and good to have'}</T>}{r.say ? <T kind="small" color={r.state === 'short' ? '#f2b66a' : undefined}>{r.say}</T> : null}</View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginVertical: -7 }}>{word(r.id)}{r.value ? <Btn small quiet accessibilityLabel={`Copy ${r.name}`} onPress={() => copy(r.id, r.value)}>{Platform.OS === 'web' ? 'Copy' : 'Share'}</Btn> : null}{go && (!r.value || ['outline', 'proof'].includes(r.id) || r.state === 'short') ? <Btn small accessibilityLabel={`${r.value ? 'Change' : 'Add'} ${r.name}`} onPress={go}>{r.value ? 'Change' : 'Add'}</Btn> : null}</View></View>); })}</View>)}
      <View style={s.line}><Btn main={pack.ready && !now.imdb} accessibilityRole="link" onPress={() => Linking.openURL(L.IMDB.add)}>Open IMDb's form</Btn><Btn onPress={save}>Save all of it as a file</Btn>{word('file')}</View>
      <T kind="small">If any of the film was made with AI, IMDb asks you to say so with a keyword when you add it. <A href={L.IMDB.rules}>What IMDb accepts</A></T>
      <View style={{ gap: 10, maxWidth: 440 }}><T kind="strong">Where it stands</T><Choice label="Where IMDb stands" options={L.LISTED} value={now.imdb} onChange={(imdb) => p.act({ imdb }, 'saying where IMDb stands')} />{now.imdb === 'listed' && <><Field label="The film's page on IMDb" value={now.imdb_link} maxLength={L.LIMITS.link} autoCapitalize="none" inputMode="url" onChangeText={(imdb_link) => p.d.change({ imdb_link })} style={{ marginTop: 0 }} />{link ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(link)}>Open it</Btn> : null}</>}</View>
    </View>
  );
}
function Mdb({ p, now, w }) {
  const [said, say] = useState(''); const save = async () => say(await saveFile(fileName(w.film.title, 'for indieMdb.json'), JSON.stringify(L.mdbFile({ ...w, on: todayIs() }), null, 2), 'application/json'));
  return <View style={{ gap: 12 }}><H say="The indie film collective's own film database. It isn't connected to this app yet, so this saves one file with the film, its credits and its words, and nothing private.">indieMdb</H><View style={s.line}><Btn onPress={save}>Save the file for indieMdb</Btn>{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</View><View style={{ maxWidth: 440 }}><Choice label="Where indieMdb stands" options={L.LISTED} value={now.mdb} onChange={(mdb) => p.act({ mdb }, 'saying where indieMdb stands')} /></View></View>;
}
function Press({ x, p, now, roomy }) {
  const add = () => { const m = L.blankPress(); p.act({ press: [...now.press, m] }, 'adding a magazine'); x.card.show({ kind: 'press', id: m.id }); };
  return (
    <View style={{ gap: 10 }}>
      <H say="Write once, then send it to each one yourself. Editors like to know what's ready: a link to watch, stills and the poster.">Magazines and press</H>
      <Row x={x} open={{ kind: 'pitch', id: 'pitch' }} title="Your message" say={now.pitch.trim().replace(/\s+/g, ' ').slice(0, 140) || 'Start from one that\'s written from your kit'} roomy={roomy} />
      {L.pressOf(now).map((m) => <Row key={m.id} x={x} open={{ kind: 'press', id: m.id }} title={m.name || 'A magazine without a name'} say={[m.on && short(m.on), m.note].filter(Boolean).join('. ')} tag={[L.PRESS.find(([k]) => k === m.state)[1], PRESS_TONE[m.state]]} roomy={roomy} />)}
      <Btn disabled={now.press.length >= L.LIMITS.press} onPress={add}>Add a magazine or a site</Btn>
    </View>
  );
}
const s = StyleSheet.create({ box: { gap: 6, padding: 14, borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.head }, row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.soft }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 } });
