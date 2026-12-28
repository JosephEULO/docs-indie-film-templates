// Sending the film out (module 'send_out'): the finished film, uploaded once, and every place it goes from here. The film is drawn as the
// strip it used to be, and its frames fill in as it travels.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as D from '../../../web/src/lib/distribution.js';
import * as S from '../../../web/src/lib/sendOut.js';
import { del, get, patch, post, put, putBytes } from '../lib/api';
import { many } from '../lib/calls';
import { CAN_SEND, holdPage, pickFilm } from '../lib/filmFile';
import { lengthWord, sizeWord } from '../lib/footage';
import { useAction, useDraft, useLayout } from '../lib/hooks';
import { short } from '../lib/post';
import { factsWord, fileTag, makeSendOut, shareOf } from '../lib/sendOut';
import { c } from '../theme';
import { Fold, Tag } from './CastParts';
import { Row, Top } from './Footage';
import { Bar, Failed, H, Trouble } from './Marketing';
import { useOpen } from './Plan';
import { Btn, ErrorNote, T } from './ui';

export const outFor = (x) => (x.kept[`send:${x.project.id}`] ??= makeSendOut(x.project.id, { get, put, post, patch, del, putBytes, hold: holdPage }));
export const useOutBeside = (x) => { const p = outFor(x); return { ...useDraft(p.d), ...p }; };
export const says = (f) => factsWord(f, { length: lengthWord, size: sizeWord });

/** A length of film. Lit frames are the part that has arrived. */
export function Strip({ share, of = 24, thin }) {
  const lit = Math.round((share / 100) * of); const hole = <View style={{ flexDirection: 'row', justifyContent: 'space-evenly', height: thin ? 3 : 6, alignItems: 'center' }}>{[0, 1].map((i) => <View key={i} style={[s.hole, thin && { width: 2, height: 1.5 }]} />)}</View>;
  return <View accessible={false} style={s.strip}>{Array.from({ length: of }, (_, i) => <View key={i} style={{ flex: 1 }}>{hole}<View style={[s.frame, { height: thin ? 7 : 26 }, i < lit && { backgroundColor: c.gold }]} />{hole}</View>)}</View>;
}

export default function SendOut({ x }) {
  const p = useOpen(outFor(x)); const { layout } = useLayout(); const [wide, setWide] = useState(0); const { look, drive } = p; useEffect(() => look(), [look]); const going = p.all?.jobs.some((j) => j.state === 'going'); useEffect(() => { if (going) drive(); }, [going, drive]);
  if (!p.now || !p.all) return <Failed p={p} />; const pad = layout === 'compact' ? 16 : 20; const inner = Math.min(wide, 980) - pad * 2; const q = { x, p, now: p.now, all: p.all, roomy: inner >= 560, inner };
  return (
    <View key="send_out" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 28 }}>
        <View style={{ gap: 10 }}><Bar p={p} /><Trouble p={p} names={S.NAMES} /><Top title="Send it out" say="Finish the film in DaVinci and upload it here once. Then send it to each place from this page." /></View>
        <Film {...q} /><Places {...q} />
      </View></ScrollView>}
    </View>
  );
}

/** Picks a file, then uploads it or writes down where it is. */
export function useAdding(p, x) {
  const a = useAction(); const add = (here, kind) => a.run(async () => { const got = await pickFilm(); if (!got) return; S.cleanFile(got); if (here) await p.upload(got, kind); else { const f = await p.note(got, kind); x.card.show({ kind: 'file', id: f.id }); } }); return { ...a, add };
}
function Film({ x, p, all, roomy, inner }) {
  const { files, store, most } = all; const { up } = p.ui; const a = useAdding(p, x); const main = files.find((f) => f.id === up?.id) ?? S.fileFor('youtube', files); const rest = files.filter((f) => f !== main); const of = roomy ? Math.min(30, Math.max(16, Math.floor(inner / 34))) : 12;
  const live = up && up.id === main?.id ? up : null; const on = x.card.open?.kind === 'file' && x.card.open.id === main?.id; const busy = up?.state === 'going';
  return (
    <View style={{ gap: 12 }}>
      <H say={main ? '' : 'In DaVinci, open Deliver and pick H.264 in an MP4 at the frame rate you shot. That\'s the copy YouTube, Vimeo and festivals take. Keep a ProRes master on your drive too.'}>The finished film</H>
      {main ? (
        <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${main.name}. ${fileTag(main, up)[0]}`} onPress={() => x.card.show({ kind: 'file', id: main.id })} style={({ hovered }) => [s.film, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}>
          <Strip of={of} share={main.state === 'here' ? 100 : live ? shareOf(live) : main.state === 'loading' ? Math.floor((main.parts / S.partsOf(main.size)) * 100) : 0} />
          <View style={{ padding: 14, gap: 3 }}><T kind="h2" numberOfLines={2}>{main.name}</T><T kind="small">{says(main)}</T><View style={{ marginTop: 4 }}><Tag tone={fileTag(main, up)[1]}>{fileTag(main, up)[0]}</Tag></View></View>
        </Pressable>) : <Strip of={of} share={0} />}
      {live?.say || busy ? <View style={s.line}><T style={{ flexShrink: 1 }} color={live?.state === 'stuck' ? c.bad : undefined} accessibilityLiveRegion="polite">{live?.say || `${sizeWord(up.sent)} of ${sizeWord(up.size)} is here. Keep this page open. You can look around the app while it goes.`}</T>{busy && <Btn small quiet onPress={p.pause}>Pause</Btn>}</View> : null}
      {rest.length > 0 && <View>{rest.map((f) => <Row key={f.id} x={x} roomy={roomy} open={{ kind: 'file', id: f.id }} title={f.name} say={says(f)} more={S.KINDS.find(([k]) => k === f.kind)[1]} tag={fileTag(f, up)} />)}</View>}
      {!store && <T color={c.muted} style={{ maxWidth: 620 }}>The app has nowhere to keep films yet, so nothing can be uploaded. You can still check a file here and see which places would take it.</T>}
      {CAN_SEND ? !busy && files.length < S.LIMITS.files && <View style={s.line}>
        {store && <Btn main={!main || main.state !== 'here'} disabled={a.busy} onPress={() => a.add(true, 'film')}>{main?.state === 'loading' ? 'Pick the file to carry on' : main ? 'Upload another file' : 'Upload the film'}</Btn>}
        <Btn main={!store && !main} disabled={a.busy} onPress={() => a.add(false, 'film')}>{store ? 'Check one that stays on my drive' : 'Check a file'}</Btn></View> : <T style={{ maxWidth: 560 }}>To upload the film, open this on the computer it's on. How far it is shows here too, and you can send it on from this device.</T>}
      {store && !main && <T kind="small">Up to {Math.round(most / 1e9)} GB.</T>}<ErrorNote error={a.error} />
    </View>
  );
}

function Places({ x, p, now, all, roomy }) {
  const { mine, more } = S.placesOf(now, all.jobs, all.picked); const ahead = S.beforePublic(all.ahead);
  return (
    <View><H say="The app can put the film on your own YouTube or Vimeo. Everywhere else has its own form, so the app gets everything ready and you send it there.">Where it goes</H>
      {ahead ? <T color="#f2b66a" style={{ maxWidth: 640, marginTop: 4, marginBottom: 6 }}>{ahead}</T> : null}
      {all.festivals && x.has('festivals') && <Row x={{ card: { show: () => x.go('festivals'), open: null } }} roomy={roomy} open={{ kind: 'room', id: 'festivals' }} title="Festivals" say="FilmFreeway and the rest, from the Festivals page" tag={all.festivals.sent ? [`Sent to ${all.festivals.sent} of ${all.festivals.all}`, 'ok'] : [all.festivals.all ? `${many(all.festivals.all, 'festival')} on your list` : 'None picked yet', '']} />}
      {mine.map((q) => <Place key={q.id} x={x} now={now} all={all} q={q} roomy={roomy} />)}
      {more.length > 0 && <View style={{ marginTop: 10 }}><Fold title={many(more.length, 'more place')} lead={more.map((q) => q.name).join(', ')}><View>{more.map((q) => <Place key={q.id} x={x} now={now} all={all} q={q} roomy={roomy} />)}</View></Fold></View>}
    </View>
  );
}
function Place({ x, now, all, q, roomy }) {
  const v = S.SERVICES[q.id]; const w = S.standing(now, all.jobs, q.id); const mine = v && all.channels.find((k) => k.service === q.id); const say = v ? (mine ? (mine.trouble ? 'Connect it again' : mine.name || `Your ${v.channel} is connected`) : all.ready[q.id] ? `Connect your ${v.channel} to send it from here` : 'Sending from here isn\'t set up yet') : q.self ? 'You send it in yourself' : 'Goes in through a company between you';
  return <View><Row x={x} roomy={roomy} open={{ kind: 'place', id: q.id }} title={q.name} say={say} more={w.s.on && !w.s.state && w.j?.state !== 'done' ? `Planned for ${short(w.s.on)}` : ''} tag={w.tag} />{w.going ? <View style={{ paddingBottom: 10 }}><Strip thin of={40} share={S.pct(w.j)} /></View> : null}</View>;
}
export const asksOf = (id) => { const q = D.placeBy(id); return [['The film', q.file], ['Sound', q.sound], ['Captions', q.caps]]; };
const s = StyleSheet.create({
  film: { borderRadius: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.desk, overflow: 'hidden' }, strip: { flexDirection: 'row', gap: 2, backgroundColor: '#0c0c0d', paddingHorizontal: 2, paddingVertical: 2, borderRadius: 3 }, frame: { backgroundColor: '#2b2c2f', borderRadius: 1 }, hole: { width: 5, height: 3, borderRadius: 1, backgroundColor: '#4a4b4f' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
});
