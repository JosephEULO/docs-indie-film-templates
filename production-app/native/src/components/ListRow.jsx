import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { c, f } from '../theme';

/** One line in a side panel. The one you're on is lit. */
export default function ListRow({ to, on, children, replace, count }) {
  return (
    <Link href={to} replace={replace} asChild>
      <Pressable aria-current={on ? 'page' : undefined} accessibilityState={{ selected: Boolean(on) }} style={StyleSheet.flatten([s.row, on && { backgroundColor: c.goldWash }])}>
        <View style={s.line}><Text numberOfLines={1} style={[s.text, on && { color: c.gold, fontFamily: f.bold }]}>{children}</Text>{count !== undefined && <Text style={s.count}>{count}</Text>}</View>
      </Pressable>
    </Link>
  );
}
const s = StyleSheet.create({ row: { minHeight: 38, borderRadius: 4, justifyContent: 'center', paddingHorizontal: 10, marginHorizontal: -6 }, line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 }, text: { fontFamily: f.mid, fontSize: 14, color: c.fg, flexShrink: 1 }, count: { fontFamily: f.mid, fontSize: 13, color: c.muted } });
