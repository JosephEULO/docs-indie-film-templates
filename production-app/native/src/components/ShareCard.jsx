// The laurels, and the picture somebody posts when their film gets into a festival, drawn from the same plain shapes as the file they save.
import { useId, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Image as SvgImage, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { laurelPaths } from '../../../web/src/lib/laurel.js';
import { c, f } from '../theme';

export function CardDrawing({ card, uri, drawing, width, label }) {
  const id = useId().replace(/\W/g, '');
  return (
    <Svg ref={drawing} accessibilityRole="image" accessibilityLabel={label} width={width} height={(width * card.h) / card.w} viewBox={`0 0 ${card.w} ${card.h}`}>
      <Defs>{card.ops.map((o, i) => (o.fade ? <LinearGradient key={i} id={`${id}${i}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={o.color} stopOpacity="0" /><Stop offset="1" stopColor={o.color} stopOpacity="1" /></LinearGradient> : null))}</Defs>
      {card.ops.map((o, i) => {
        const at = o.box ?? o.image ?? o.fade; const box = at && { x: at[0], y: at[1], width: at[2], height: at[3] };
        if (o.box) return <Rect key={i} {...box} fill={o.fill} />; if (o.image) return uri ? <SvgImage key={i} {...box} href={{ uri }} preserveAspectRatio="none" /> : null;
        if (o.fade) return <Rect key={i} {...box} fill={`url(#${id}${i})`} />; if (o.path) return <Path key={i} d={o.path} fill={o.fill} />;
        return <SvgText key={i} x={o.x} y={o.y} fontSize={o.size} fontFamily={o.bold ? f.display : f.mid} fill={o.fill} textAnchor={o.anchor ?? 'start'}>{o.text}</SvgText>;
      })}
    </Svg>
  );
}
/** The laurels around a festival's name. `of` is what laurelOf gives. */
export function Laurel({ of, width = 210, color = c.gold }) {
  const h = width * 0.52; const [a, b] = useMemo(() => laurelPaths(width, h), [width, h]); const long = of.name.length > 34;
  return (
    <View accessible accessibilityLabel={[of.top, of.name, of.year].filter(Boolean).join(', ')} style={{ width, minHeight: h, justifyContent: 'center' }}>
      <Svg width={width} height={h} style={{ position: 'absolute', top: 0, left: 0 }}><Path d={a} fill={color} /><Path d={b} fill={color} /></Svg>
      <View style={{ paddingHorizontal: width * 0.2, paddingBottom: h * 0.06, alignItems: 'center' }}><Text maxFontSizeMultiplier={1} style={s.top}>{of.top}</Text><Text maxFontSizeMultiplier={1} numberOfLines={3} style={[s.name, long && { fontSize: 13, lineHeight: 15 }]}>{of.name}</Text>{of.year ? <Text maxFontSizeMultiplier={1} style={s.year}>{of.year}</Text> : null}</View>
    </View>
  );
}
const s = StyleSheet.create({ top: { fontFamily: f.mid, fontSize: 10, lineHeight: 13, color: c.muted, textAlign: 'center' }, name: { fontFamily: f.display, fontSize: 16, lineHeight: 18, color: c.fg, textAlign: 'center' }, year: { fontFamily: f.mid, fontSize: 10.5, lineHeight: 14, color: c.muted } });
