// The pieces the vision book is drawn with: colors, pictures, and a look as a strip of both.
import { useEffect } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { lightness, numberOf, picsOf } from '../../../web/src/lib/visionBook.js';
import { lookName, usePictures } from '../lib/vision';
import { c, f } from '../theme';
import { T } from './ui';

/** Colors side by side, filling whatever they're given. */
export const Bars = ({ colors, style }) => <View accessible={false} style={[{ flexDirection: 'row', overflow: 'hidden' }, style]}>{colors.map((x, i) => <View key={`${x}${i}`} style={{ flex: 1, backgroundColor: x }} />)}</View>;
/** A reference picture. Until it arrives, its own colors hold its place. */
export function Pic({ v, of, large, style, fit = 'cover' }) {
  const pics = usePictures(v); const uri = (large && pics.large[of.id]) || pics.small[of.id]; useEffect(() => { if (large) v.pictures.open(of.id); }, [large, of.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  return uri ? <Image accessibilityIgnoresInvertColors accessibilityLabel={of.note || 'Reference picture'} source={{ uri }} resizeMode={fit} style={[{ backgroundColor: c.desk }, style]} /> : <Bars colors={of.colors?.length ? of.colors : [c.raised]} style={style} />;
}
/** A look's name with its colors, small enough to sit in a row. */
export const LookMark = ({ look, looks, muted }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}><Bars colors={look.colors.length ? look.colors : [c.faint]} style={{ width: 34, height: 16, borderRadius: 2 }} /><Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontFamily: f.mid, fontSize: 13, color: muted ? c.muted : c.fg, flexShrink: 1 }}>{lookName(look, looks)}</Text></View>;

/** The look a scene was given, on the screens that only read it. */
export function SceneLook({ looks, number, small }) {
  const look = looks?.looks.find((l) => l.id === looks.scenes[numberOf(number)]); if (!look) return null;
  if (small) return <View style={{ maxWidth: 170, flexShrink: 1 }}><LookMark look={look} looks={looks.looks} muted /></View>;
  return <View style={{ gap: 6 }}><T kind="strong" accessibilityRole="header">How it looks</T><Bars colors={look.colors.length ? look.colors : [c.faint]} style={{ height: 30, borderRadius: 3 }} /><T>{lookName(look, looks.looks)}{look.feel ? `. ${look.feel}` : ''}</T>{look.light ? <T kind="small">Light: {look.light}</T> : null}{look.camera ? <T kind="small">Camera: {look.camera}</T> : null}</View>;
}

/** One look: the pictures it comes from, running into its colors. */
export function LookStrip({ v, book, look, on, height, scenes, onPress }) {
  const pics = picsOf(book, look).slice(0, height > 120 ? 4 : 2); const bare = !pics.length && !look.colors.length; const name = lookName(look, book.looks);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}${look.feel ? `, ${look.feel}` : ''}`} accessibilityState={{ selected: Boolean(on) }} onPress={onPress} style={({ hovered }) => [s.look, hovered && { borderColor: c.faint }, on && { borderColor: c.gold }]}>
      {bare ? <View style={[s.bare, { height: 64 }]}><T kind="small">No colors or pictures yet</T></View> : (
        <View style={{ flexDirection: 'row', height, gap: 2, backgroundColor: c.desk }}>
          {pics.map((p) => <View key={p.id} style={{ flexGrow: Math.min(1.9, Math.max(0.7, p.w / p.h)), flexShrink: 1, flexBasis: 0, overflow: 'hidden' }}><Pic v={v} of={p} style={{ width: '100%', height: '100%' }} /></View>)}
          {look.colors.length > 0 && <Bars colors={look.colors} style={{ flexGrow: pics.length ? 1 : 4, flexShrink: 1, flexBasis: 0 }} />}
        </View>
      )}
      <View style={s.words}><Text maxFontSizeMultiplier={1.5} style={[s.name, on && { color: c.gold }]}>{name}</Text>{look.feel ? <T kind="small" style={{ flexShrink: 1 }}>{look.feel}</T> : null}{scenes ? <T kind="small" style={{ marginLeft: 'auto' }}>{scenes} {scenes === 1 ? 'scene' : 'scenes'}</T> : null}</View>
    </Pressable>
  );
}
/** One color to tap. */
export const Swatch = ({ color, on, label, onPress, size = 44, disabled }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label ?? color} accessibilityState={{ selected: Boolean(on), disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} style={{ width: size, height: size, borderRadius: 4, backgroundColor: color, borderWidth: 1, borderColor: 'rgba(255,255,255,.14)', alignItems: 'center', justifyContent: 'center' }}>{on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: lightness(color) > 0.55 ? '#17140c' : '#fff' }} />}</Pressable>
);
const s = StyleSheet.create({
  look: { borderWidth: 1, borderColor: c.line, borderRadius: 6, overflow: 'hidden', backgroundColor: c.head }, bare: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.desk },
  words: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12, paddingHorizontal: 14, paddingVertical: 10 }, name: { fontFamily: f.display, fontSize: 20, lineHeight: 25, color: c.fg },
});
