// The panel beside the storyboard: one frame. Where it sits in the cut, how long it holds, who it's on, and its picture.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { KINDS, hasPlan, newId, planOf } from '../../../web/src/lib/floorPlan.js';
import { LIMITS, recut, setFrame, stepOf, watchFor } from '../../../web/src/lib/previs.js';
import { pickPictures, shrink } from '../lib/pickPictures';
import { Pick } from './forms';
import { Stepper, useBoardsBeside } from './PrevisParts';
import { Frame } from './Shapes';
import { lookOf, sizeAndLens, useBoardView, useFrames } from './Storyboards';
import { Btn, Choice, Field, Loading, T } from './ui';

export const frameTitle = () => 'Frame';
export default function FrameCard({ x, open }) {
  const p = useBoardsBeside(x); const v = useBoardView(p); const on = useFrames(p); const b = v?.list.find((y) => y.entries.some((e) => e.id === open.id)); const e = b?.entries.find((y) => y.id === open.id); const shot = e?.shot;
  useEffect(() => { if (shot) p.frames.open(shot); }, [shot, Boolean(on.small[shot])]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!p.now || !v) return <Loading />; if (!e) return <T>That frame isn't in the cut any more.</T>;
  const { all, ui } = p; const { canEdit } = all; const i = b.entries.indexOf(e); const h = e.h; const again = b.entries.filter((y) => y.shot === shot).length > 1; const bad = watchFor(b.entries).get(e.id); const plan = all.floors && hasPlan(all.floors, b.number) ? planOf(all.floors, b.number) : null;
  const cut = (fn, say) => p.act(recut(p.d.get().now, v.list, b.number, fn), say); const set = (more, say) => cut((l) => l.map((y) => (y.id === e.id ? { ...y, ...more } : y)), say); const look = lookOf(p, v, on, h, b, 0, true);
  const put = async () => { const [file] = await pickPictures(1); if (file) p.frames.put(shot, file, shrink); };
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 8 }}><T kind="h2">{h.code}</T><Frame {...look} lines={on.lines[shot]} label={`${h.code}, ${h.description || sizeAndLens(h)}`} /><T kind="small">{sizeAndLens(h)}{h.cameras.length > 1 ? `, cameras ${h.cameras.join(' and ')}` : ''}</T>{h.description ? <T>{h.description}</T> : null}{bad ? <T color="#f2b66a">{bad}.</T> : null}{ui.trouble ? <T color="#ff8b80">{ui.trouble}</T> : null}</View>
      {canEdit && (
        <>
          <View style={s.row}><Btn small onPress={() => p.d.look({ draw: shot, tab: 'frames', scene: b.number })}>Draw on it</Btn><Btn small disabled={ui.busy === shot} onPress={put}>{ui.busy === shot ? 'Putting it in' : on.small[shot] ? 'Change the picture' : 'Put in a picture'}</Btn>{on.small[shot] ? <Btn small quiet onPress={() => p.frames.off(shot)}>Take the picture off</Btn> : null}</View>
          <Stepper label="How long it holds" shown={`${e.secs} seconds`} less="Shorter" more="Longer" onStep={(by) => set({ secs: Math.max(0.5, Math.min(600, e.secs + by * (e.secs > 10 || (e.secs === 10 && by > 0) ? 1 : 0.5))) }, 'changing how long it holds')} />
          <Field label="What happens, or what's said" value={e.say} maxLength={LIMITS.say} multiline placeholder={h.description || 'One line, if it helps'} onChangeText={(t) => p.d.change((n) => recut(n, v.list, b.number, (l) => l.map((y) => (y.id === e.id ? { ...y, say: t } : y))))} style={{ marginTop: 0 }} />
          {plan && <Pick label="Who or what it's on" value={h.aim} options={[['', 'Where the camera points'], ...plan.people.map((q) => [q.id, q.name || 'Someone']), ...plan.things.filter((q) => q.kind !== 'wall').map((q) => [q.id, q.name || KINDS[q.kind].name])]} onChange={(aim) => p.act(setFrame(p.d.get().now, shot, { aim }), 'changing who it\'s on')} style={{ marginTop: 0 }} />}
          {p.now.way === 'mix' && all.previsOn && <View style={{ gap: 6 }}><T kind="small">How this shot gets made</T><Choice label="How this shot gets made" options={[[false, 'Live'], [true, 'AI']]} value={h.ai} onChange={(ai) => p.act(setFrame(p.d.get().now, shot, { ai }), 'changing how it\'s made')} /></View>}
          <View style={{ gap: 8 }}><T kind="small">Frame {i + 1} of {b.entries.length} in this scene</T>
            <View style={s.row}><Btn small disabled={!i} onPress={() => cut((l) => stepOf(l, e.id, -1), 'moving it earlier')}>Earlier</Btn><Btn small disabled={i === b.entries.length - 1} onPress={() => cut((l) => stepOf(l, e.id, 1), 'moving it later')}>Later</Btn>
              <Btn small onPress={() => { const id = newId('e'); cut((l) => l.flatMap((y) => (y.id === e.id ? [y, { ...y, id, say: '' }] : [y])), 'using it again'); x.card.show({ id, kind: 'frame' }); }}>Use it again</Btn>
              <Btn small quiet onPress={() => { if (again) cut((l) => l.filter((y) => y.id !== e.id), 'taking it out'); else p.act(setFrame(p.d.get().now, shot, { out: true }), 'leaving it out'); x.card.show(null); }}>{again ? 'Take this one out' : 'Leave it out'}</Btn></View></View>
        </>)}
      <View style={s.row}>{x.has('shots') && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.go('shots', { setup: h.setup.id, letter: h.setup.letter })}>Open it in the Shot List</Btn>}{all.floorsOn && x.has('floors') && <Btn small quiet style={{ marginLeft: -12 }} onPress={() => x.go('floors', null)}>Open the floor plan</Btn>}</View>
    </View>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
