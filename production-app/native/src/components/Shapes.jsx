// Draws a list of flat shapes: a floor plan from above, or what a camera sees. The lists come from web/src/lib/floorPlan.js, so the screen,
// the player and the printed storyboard can't show different things.
import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import { FRAME } from '../../../web/src/lib/floorPlan.js';
import { c, paper } from '../theme';

const at = (pts) => pts.map((p) => p.join(',')).join(' ');
export const Shapes = memo(({ list, box: [x, y, w, h], line = 0.35, style }) => (
  <Svg viewBox={`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
    {list.map((s, i) => {
      const pen = { stroke: s.line || 'none', strokeWidth: s.w ?? line, strokeLinejoin: 'round', strokeLinecap: 'round', opacity: s.alpha ?? 1 };
      if (s.words !== undefined) return <SvgText key={i} x={s.x} y={s.y} fontSize={s.size} fontWeight={s.bold ? '700' : '500'} fontFamily="Inter_600SemiBold" textAnchor="middle" fill={s.fill}>{s.words}</SvgText>;
      if (s.oval) return <Ellipse key={i} cx={s.oval[0]} cy={s.oval[1]} rx={s.oval[2]} ry={s.oval[3]} fill={s.fill || 'none'} {...pen} />;
      return s.open ? <Polyline key={i} points={at(s.pts)} fill="none" {...pen} strokeDasharray={s.dash ? `${(s.w ?? line) * 3} ${(s.w ?? line) * 2.4}` : undefined} /> : <Polygon key={i} points={at(s.pts)} fill={s.fill || 'none'} {...pen} />;
    })}
  </Svg>
));
/** The lines someone drew on a frame, in thousandths of its width. */
export const Lines = memo(({ lines }) => <Svg viewBox="0 0 1000 562.5" pointerEvents="none" style={StyleSheet.absoluteFill}>{lines.map((l, i) => <Polyline key={i} points={l.p.length === 2 ? `${l.p} ${l.p[0] + 0.1},${l.p[1]}` : l.p.join(' ')} fill="none" stroke={l.c} strokeWidth={l.w} strokeLinejoin="round" strokeLinecap="round" />)}</Svg>);

/** One frame, 16 by 9: the picture someone put there, or what the camera sees, or plain paper, with the drawing on top. */
export function Frame({ shapes, picture, lines, children, style, label }) {
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} style={[s.frame, style]}>
      {picture ? <Image source={{ uri: picture }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : shapes ? <Shapes list={shapes} box={[0, 0, FRAME.w, FRAME.h]} /> : null}
      {lines?.length ? <Lines lines={lines} /> : null}{children}
    </View>
  );
}
const s = StyleSheet.create({ frame: { width: '100%', aspectRatio: 16 / 9, backgroundColor: paper.sheet, overflow: 'hidden', borderRadius: 3, borderWidth: 1, borderColor: c.line } });
