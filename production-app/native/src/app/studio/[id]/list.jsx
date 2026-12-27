// What You Got: the studio's people, places and gear, entered once and used on every project. The list is in the middle, and whatever
// is tapped opens its card in the panel beside it.
import { useCallback, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { byOwner, KINDS, kitLine, matches } from '../../../../../web/src/lib/studioList.js';
import { del, get, patch, post } from '../../../lib/api';
import { useAction, useLayout, useLoad } from '../../../lib/hooks';
import { ADD, callTo, foldersOf, mapOf, sourceLine, studioBar } from '../../../lib/youGot';
import { c, f } from '../../../theme';
import Card, { count } from '../../../components/Card';
import { Avatar, Btn, ErrorNote, Loading, T } from '../../../components/ui';
import ListRow from '../../../components/ListRow';
import PageBar from '../../../components/PageBar';
import Workspace from '../../../components/Workspace';

const EMPTY = {
  place: ['No places yet', 'Your apartment, a friend\'s diner, the park with the easy permit. Call sheets can fill in the address and parking from here.'],
  gear: ['No gear yet', 'Cameras, lights, props, a van. Put each thing under the person who owns it, and it comes along when you add them to a project.'],
};

export default function WhatYouGot() {
  const { id, folder } = useLocalSearchParams(); const router = useRouter(); const { layout, width } = useLayout();
  const r = useLoad(() => get(`/api/studios/${id}/list`), [id]); const a = useAction(); const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);         // { kind, id } for a card, { kind } for a new one
  const [said, say] = useState(''); const kept = useRef({});   // words typed on a card and not saved yet
  const [sure, setSure] = useState(null);
  const first = useRef(true); const { reload } = r; useFocusEffect(useCallback(() => { if (first.current) first.current = false; else reload(); }, [reload]));   // back from their profile
  const back = { to: `/studio/${id}`, label: 'Back to the studio' };
  if (!r.data) return <Workspace title="What You Got" back={back}>{r.error ? <View style={{ padding: 24, gap: 12 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />}</Workspace>;

  const { studio, me, canEdit, canDelete, people, places, gear, canBring, pagesOn, storyOn } = r.data;
  const folders = foldersOf(r.data); const here = folders.find((x) => x.id === folder) ?? folders[0]; const shown = here.id; const found = here.items.filter((x) => matches(x, q));
  const card = open?.id ? [...people, ...places, ...gear].find((x) => x.id === open.id) : null; const desk = layout === 'desk'; const beside = desk || layout === 'two-pane'; const roomy = desk || layout === 'wide' || layout === 'short' || (beside && !open);   // an open card takes half of a two-pane screen
  const go = (next) => { say(''); setOpen({ ...next }); };
  const x = { data: r.data, studioId: id, kept: kept.current, hush: () => say(''), done: async (word, next) => { await r.reload(); say(word); if (next !== undefined) setOpen(next); } };

  const person = (p) => {
    const kit = gear.filter((g) => g.owner === p.id);
    return (
      <View style={[s.row, open?.id === p.id && s.on]}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: open?.id === p.id }} onPress={() => go({ kind: 'person', id: p.id })} style={({ hovered }) => [s.press, hovered && open?.id !== p.id && s.over]}>
          <Avatar name={p.name} size={38} />
          <View style={{ flex: 1.2, minWidth: 0 }}><T kind="strong">{p.name}{p.userId === me ? ' (you)' : ''}</T><T kind="small">{p.roles.join(', ') || p.title || 'No roles yet'}</T>{!roomy && kit.length > 0 && <T kind="small" style={s.kit}>{kitLine(kit, 2)}</T>}</View>
          {roomy && <View style={{ flex: 1, minWidth: 0 }}>{kit.length > 0 && <T kind="small" style={s.kit}>{kitLine(kit, 2)}</T>}</View>}
        </Pressable>
        {p.phone ? <Btn small quiet style={{ alignSelf: 'center' }} accessibilityRole="link" accessibilityLabel={`Call ${p.name}`} onPress={() => Linking.openURL(callTo(p.phone))}>Call</Btn> : null}
        {p.email && (width >= 480 || !p.phone) ? <Btn small quiet style={{ alignSelf: 'center' }} accessibilityRole="link" accessibilityLabel={`Email ${p.name}`} onPress={() => Linking.openURL(`mailto:${p.email}`)}>Email</Btn> : null}
      </View>
    );
  };
  const From = ({ of }) => (sourceLine(of) ? <T kind="small" color={of.source === 'rent' ? '#f2b66a' : c.muted}>{sourceLine(of)}</T> : null);
  const place = (p) => (
    <View style={[s.row, open?.id === p.id && s.on]}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: open?.id === p.id }} onPress={() => go({ kind: 'place', id: p.id })} style={({ hovered }) => [s.press, hovered && open?.id !== p.id && s.over]}><View style={{ flex: 1 }}><T kind="strong">{p.name}</T><T kind="small">{p.address || 'No address yet'}</T><From of={p} /></View></Pressable>
      {p.address ? <Btn small quiet style={{ alignSelf: 'center' }} accessibilityRole="link" accessibilityLabel={`Map to ${p.name}`} onPress={() => Linking.openURL(mapOf(p.address))}>Map</Btn> : null}
    </View>
  );
  const kit = (g) => (
    <View style={{ marginBottom: 22 }}>
      <View style={s.tape}><Text accessibilityRole="header" style={s.tapeText}>{g.name}</Text></View>
      {g.items.map((i) => <View key={i.id} style={[s.row, open?.id === i.id && s.on]}><Pressable accessibilityRole="button" accessibilityState={{ selected: open?.id === i.id }} onPress={() => go({ kind: 'gear', id: i.id })} style={({ hovered }) => [s.press, { minHeight: 46 }, hovered && open?.id !== i.id && s.over]}><T kind="strong" style={{ flex: 1 }}>{count(i)}</T><View style={{ alignItems: 'flex-end' }}><T kind="small">{i.type}</T><From of={i} /></View></Pressable></View>)}
    </View>
  );
  const away = (i) => (
    <View style={[s.row, { flexWrap: 'wrap', paddingVertical: 8, paddingLeft: 8 }]}>
      <View style={{ flexGrow: 1, flexBasis: 150 }}><T kind="strong">{i.name}</T><T kind="small">{sure === i.id ? 'Delete it for good? This can\'t be undone.' : KINDS[i.kind]}</T></View>
      {sure === i.id ? <><Btn small style={{ alignSelf: 'center' }} disabled={a.busy} onPress={() => a.run(async () => { await del(`/api/list/${i.id}`); setSure(null); await r.reload(); })}>Yes, delete it</Btn><Btn small quiet style={{ alignSelf: 'center' }} onPress={() => setSure(null)}>Keep it</Btn></>
        : <>{canEdit && <Btn small style={{ alignSelf: 'center' }} disabled={a.busy} onPress={() => a.run(async () => { await patch(`/api/list/${i.id}`, { away: false }); await r.reload(); })}>Bring back</Btn>}{canDelete && <Btn small quiet style={{ alignSelf: 'center' }} disabled={a.busy} onPress={() => setSure(i.id)}>Delete</Btn>}</>}
    </View>
  );
  const draw = { person, place, gear: kit, away }[shown]; const rows = shown === 'gear' ? byOwner(found, studio.name) : found;
  const tabs = folders.map((t) => <ListRow key={t.id} to={`/studio/${id}/list?folder=${t.id}`} replace on={t.id === shown} count={t.items.length}>{t.label}</ListRow>);
  const top = (
    <View style={{ gap: 12, marginBottom: 14 }}>
      <View style={s.head}><T kind="title" accessibilityRole="header">{here.label}</T>{canEdit && shown !== 'away' && <Btn main onPress={() => go({ kind: shown })}>{ADD[shown]}</Btn>}</View>
      {(here.items.length > 4 || q !== '') && <TextInput accessibilityLabel={`Find in ${here.label}`} placeholder={shown === 'person' ? 'Find a name, role or email' : 'Find a name'} placeholderTextColor={c.faint} value={q} onChangeText={setQ} autoCorrect={false} style={s.find} />}
      <ErrorNote error={a.error || r.error} />
      {q !== '' && !found.length && <T>Nothing here matches "{q}".</T>}
      {q === '' && !found.length && EMPTY[shown] && <View style={{ gap: 6, maxWidth: 460, paddingVertical: 12 }}><T kind="h2">{EMPTY[shown][0]}</T><T>{EMPTY[shown][1]}</T></View>}
    </View>
  );
  const foot = shown !== 'person' ? null : (
    <View style={{ gap: 14, marginTop: 16 }}>
      {canEdit && canBring > 0 && q === '' && <View style={s.bring}><T style={{ flexShrink: 1 }}>{canBring} more {canBring === 1 ? 'person is' : 'people are'} on your projects but not here yet.</T><Btn small disabled={a.busy} onPress={() => a.run(async () => { await post(`/api/studios/${id}/list/bring`); await r.reload(); })}>Add them</Btn></View>}
      <T kind="small" style={{ maxWidth: 520 }}>Only the {studio.name} team sees this list. Each project still asks for a role and an agreement.</T>
    </View>
  );
  const showing = open && (!open.id || card);
  const folded = !(desk || (layout === 'two-pane' && !showing));   // folders along the top, when the card or the screen leaves no room beside the list
  const panel = {
    label: showing && !card ? ADD[open.kind] : 'Card', icon: 'card', wide: true, now: open, onClose: () => { if (!desk) setOpen(null); },
    body: (
      <View style={{ gap: 12 }}>
        {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}
        {showing ? <Card key={`${open.id ?? `new-${open.kind}`}-${card?.version ?? 0}`} kind={open.kind} card={card} x={x} /> : <T kind="small">Tap a person, a place or a piece of gear to see its card here.</T>}
      </View>
    ),
  };
  return (
    <Workspace title="What You Got" under={studio.name} back={{ ...back, label: `Back to ${studio.name}` }} beside={showing ? 'right' : 'left'} left={folded ? null : { label: 'Folders', body: <View>{tabs}<View style={{ marginTop: 22, alignItems: 'flex-start' }}><Btn small accessibilityRole="link" onPress={() => router.push('/profile')}>Your profile</Btn></View></View> }}
      right={desk || showing ? panel : null} bar={pagesOn ? (p) => <PageBar current="prep" to={studioBar(id, { story: storyOn, list: true })} {...p} /> : null}>
      {folded && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingTop: 6 }}>{tabs}</ScrollView>}
      <FlatList key={shown} data={rows} keyExtractor={(i) => i.id ?? `kit-${i.owner}`} renderItem={({ item }) => draw(item)} ListHeaderComponent={top} ListFooterComponent={foot} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ padding: layout === 'compact' ? 16 : 24, paddingBottom: 40, width: '100%', maxWidth: 900 }} />
    </Workspace>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  find: { height: 44, borderRadius: 5, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, color: c.fg, paddingHorizontal: 12, fontFamily: f.body, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, borderBottomWidth: 1, borderBottomColor: c.soft }, on: { backgroundColor: c.goldWash }, over: { backgroundColor: c.head },
  press: { flex: 1, minWidth: 0, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 8, borderRadius: 4 },
  kit: { borderLeftWidth: 3, borderLeftColor: '#e9e4d4', paddingLeft: 9 },
  tape: { alignSelf: 'flex-start', backgroundColor: '#ece7d8', paddingHorizontal: 14, paddingVertical: 5, marginBottom: 4, transform: [{ rotate: '-0.6deg' }] }, tapeText: { fontFamily: f.display, fontSize: 18, color: '#191712' },   // white camera tape with the owner's name on it
  bring: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 14, borderWidth: 1, borderColor: c.line, borderRadius: 6 },
});
