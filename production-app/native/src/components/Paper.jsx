// The call sheet, the production report and the Chain of Title packet as printed paper, on screen. It reflows to its own width, so it reads on a phone too.
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { stacks } from '../lib/paperFit';
import { f } from '../theme';

const INK = '#1c1914'; const SOFT = '#665e4e'; const LINE = '#dcd5c4';
/** A banner in the colour somebody picked for it, light enough to print. */
const TINT = { amber: '#f7e2a0', red: '#f4c9be', green: '#cfe6c4', blue: '#cbdff0' };
const P = ({ kind, style, ...p }) => <Text maxFontSizeMultiplier={1.6} {...p} style={[s.p, kind && s[kind], style]} />;
const Facts = ({ list }) => list.map(([k, v]) => <P key={k}><Text style={s.dim}>{k}  </Text>{v}</P>);

export default function Paper({ blocks, label }) {
  const [w, setW] = useState(0); const wide = w >= 620;
  return <View role="article" aria-label={label} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[s.sheet, w > 0 && w < 420 && { padding: 14 }]}>{w > 0 && blocks.map((b) => { const Block = DRAW[b.kind]; return <View key={b.id} style={b.kind !== 'head' && { marginTop: 18 }}>{b.title ? <P kind="h" accessibilityRole="header">{b.title}</P> : null}<Block b={b} wide={wide} w={w} /></View>; })}</View>;
}

/** A table row on a narrow page: the main cell on top, then the rest with their labels. Columns this thin would break words in half. */
function Stacked({ b }) {
  const lead = b.bold ?? 0;
  return (
    <View>
      {b.rows.map((r, n) => (
        <View key={n} accessible accessibilityLabel={r.cells.map((v, i) => v && `${b.head[i]} ${v}`).filter(Boolean).join(', ')} style={[s.stack, s[r.tone]]}>
          {r.cells[lead] ? <P style={[s.bold, r.tone === 'wait' && s.dim]}>{r.cells[lead]}</P> : null}
          <View style={s.pairs}>{r.cells.map((v, i) => (i === lead || !v ? null : <P key={i} style={r.tone === 'wait' && s.dim}>{b.head[i] ? <Text style={s.dim}>{b.head[i]}  </Text> : null}{v}</P>))}</View>
        </View>
      ))}
      {!b.rows.length && <P kind="dim">{b.none}</P>}{b.foot ? <P kind="dim" style={{ marginTop: 6 }}>{b.foot}</P> : null}
    </View>
  );
}

const DRAW = {
  head: ({ b, wide }) => {
    const left = <View key="l" style={wide && { flex: 1 }}><P kind="label">{b.left.label}</P>{b.left.lines.map(([n, r]) => <P key={n}><Text style={s.bold}>{n}</Text> <Text style={s.dim}>{r}</Text></P>)}</View>;
    const mid = (
      <View key="m" style={wide && { flex: 1.3, alignItems: 'center' }}>
        <P kind="title" accessibilityRole="header" style={wide && { textAlign: 'center' }}>{b.mid.title}</P>
        {b.mid.big ? <><P kind="label" style={{ marginTop: 6 }}>{b.mid.label}</P><P kind="big">{b.mid.big}</P><P>{b.mid.times.map(([k, v], i) => <Text key={k}>{i ? '    ' : ''}{k} <Text style={s.bold}>{v}</Text></Text>)}</P></> : null}
        <P kind="bold">{b.mid.foot}</P>
      </View>
    );
    const right = <View key="r" style={wide && { flex: 1 }}><P kind="label">{b.right.label}</P><Facts list={b.right.facts} /></View>;
    return <View style={[s.head, wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>{wide ? [left, mid, right] : [mid, right, left]}</View>;
  },
  banner: ({ b }) => <P kind="banner" style={b.tone && { backgroundColor: TINT[b.tone] }}>{b.text}</P>,
  quote: ({ b }) => <View><P kind="h" style={{ textAlign: 'center' }}>{b.text}</P>{b.by ? <P kind="dim" style={{ textAlign: 'center' }}>{b.by}</P> : null}</View>,
  cols: ({ b, w }) => { const n = w >= 720 ? Math.min(3, b.items.length) : w >= 460 ? 2 : 1; return <View style={s.cols}>{b.items.map((i) => <View key={i.label} style={{ width: `${100 / n}%`, paddingRight: 14, paddingBottom: 8 }}><P kind="label">{i.label}</P><P>{i.text}</P>{i.small ? <P kind="dim">{i.small}</P> : null}{i.map ? <P accessibilityRole="link" onPress={() => Linking.openURL(i.map)} style={{ textDecorationLine: 'underline' }}>Open the map</P> : null}</View>)}</View>; },
  table: ({ b, w }) => {
    if (stacks(b, w - (w < 420 ? 28 : 48))) return <Stacked b={b} />;
    const cell = (i) => (b.widths[i] ? { width: b.widths[i] } : { flex: 1, minWidth: 0 });
    return (
      <View>
        {b.rows.length > 0 && <View style={s.row}>{b.head.map((h, i) => <P key={i} kind="dim" style={cell(i)}>{h}</P>)}</View>}
        {b.rows.map((r, n) => <View key={n} accessible accessibilityLabel={r.cells.map((v, i) => v && `${b.head[i]} ${v}`).filter(Boolean).join(', ')} style={[s.row, s[r.tone]]}>{r.cells.map((v, i) => <P key={i} style={[cell(i), b.bold === i && s.bold, r.tone === 'wait' && s.dim, r.tone === 'group' && s.bold]}>{v}</P>)}</View>)}
        {!b.rows.length && <P kind="dim">{b.none}</P>}{b.foot ? <P kind="dim" style={{ marginTop: 6 }}>{b.foot}</P> : null}
      </View>
    );
  },
  depts: ({ b, w }) => (b.groups.length ? <View style={s.cols}>{b.groups.map((g) => (
    <View key={g.name} style={{ width: w >= 620 ? '50%' : '100%', paddingRight: w >= 620 ? 18 : 0, paddingBottom: 10 }}><P kind="label">{g.name}{g.note ? `, ${g.note}` : ''}</P>
      {g.rows.map((r, i) => <View key={i} style={[s.row, s[r.tone]]}><P style={[{ flex: 1 }, r.tone === 'wait' && s.dim]}><Text style={s.bold}>{r.name}</Text> <Text style={s.dim}>{r.role}</Text></P><P>{r.time}</P></View>)}</View>
  ))}</View> : <P kind="dim">{b.none}</P>),
  list: ({ b }) => (
    <View>
      {b.rows.map((r, i) => <View key={i} style={s.item}><View style={{ flexDirection: 'row', gap: 12 }}><P style={{ flex: 1 }}><Text style={s.bold}>{r.name}</Text>  <Text style={s.dim}>{r.note}</Text></P><P kind="bold">{r.state}</P></View>{r.lines.map((l, n) => <P key={n} kind="dim">{l}</P>)}</View>)}
      {!b.rows.length && <P kind="dim">{b.none}</P>}{b.foot ? <P kind="dim" style={{ marginTop: 6 }}>{b.foot}</P> : null}
    </View>
  ),
  text: ({ b }) => <P>{b.text}</P>,
};
const s = StyleSheet.create({
  sheet: { backgroundColor: '#fbf9f4', borderRadius: 3, padding: 24, maxWidth: 900, width: '100%', alignSelf: 'center' },
  p: { fontFamily: f.body, fontSize: 13.5, lineHeight: 19, color: INK }, bold: { fontFamily: f.bold }, dim: { color: SOFT, fontSize: 12.5 }, label: { fontFamily: f.bold, fontSize: 12.5, color: SOFT },
  title: { fontFamily: f.display, fontSize: 24, lineHeight: 28 }, big: { fontFamily: f.display, fontSize: 44, lineHeight: 48 }, h: { fontFamily: f.display, fontSize: 17, lineHeight: 22, marginBottom: 4 },
  head: { gap: 14, paddingBottom: 16, borderBottomWidth: 2, borderBottomColor: INK }, banner: { fontFamily: f.bold, textAlign: 'center', backgroundColor: '#f7e2a0', padding: 10 },
  cols: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }, item: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: LINE }, row: { flexDirection: 'row', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: LINE },
  stack: { gap: 1, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: LINE }, pairs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  me: { backgroundColor: '#f7e2a0', marginHorizontal: -6, paddingHorizontal: 6 }, meal: { backgroundColor: '#f1ecde', marginHorizontal: -6, paddingHorizontal: 6 }, wait: {}, group: { backgroundColor: '#efe9da', marginHorizontal: -6, paddingHorizontal: 6 },
});
