import { createContext, useContext, useEffect, useRef } from 'react';
import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { c, f } from '../theme';

const InStrip = createContext(null);
/** The same lines as a side panel, laid along the top where there's no room for one. It slides so the one you're on is always in view. */
export function Strip({ children }) {
  const bar = useRef(null); const width = useRef(0); const lit = useRef(null);
  // The lines are measured before the strip is, so whichever comes second does the sliding.
  const reveal = useRef((at) => { lit.current = at; if (at && width.current) bar.current?.scrollTo({ x: Math.max(0, at.x + at.width / 2 - width.current / 2), animated: false }); }).current;
  return <InStrip.Provider value={reveal}><ScrollView ref={bar} horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => { width.current = e.nativeEvent.layout.width; reveal(lit.current); }} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingTop: 6 }}>{children}</ScrollView></InStrip.Provider>;
}

/** One line in a side panel. The one you're on is lit. */
export default function ListRow({ to, on, children, replace, count }) {
  const reveal = useContext(InStrip); const at = useRef(null);
  useEffect(() => { if (on && reveal && at.current) reveal(at.current); }, [on, reveal]);
  return (
    <Link href={to} replace={replace} asChild>
      <Pressable onLayout={(e) => { at.current = e.nativeEvent.layout; if (on && reveal) reveal(at.current); }} aria-current={on ? 'page' : undefined} accessibilityState={{ selected: Boolean(on) }} style={StyleSheet.flatten([s.row, on && { backgroundColor: c.goldWash }])}>
        <View style={s.line}><Text numberOfLines={1} style={[s.text, on && { color: c.gold, fontFamily: f.bold }]}>{children}</Text>{count !== undefined && <Text style={s.count}>{count}</Text>}</View>
      </Pressable>
    </Link>
  );
}
const s = StyleSheet.create({ row: { minHeight: 38, borderRadius: 4, justifyContent: 'center', paddingHorizontal: 10, marginHorizontal: -6 }, line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 }, text: { fontFamily: f.mid, fontSize: 14, color: c.fg, flexShrink: 1 }, count: { fontFamily: f.mid, fontSize: 13, color: c.muted } });
