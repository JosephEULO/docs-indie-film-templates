import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { c, f } from '../theme';

/** One line in a side panel. The one you're on is lit. */
export default function ListRow({ to, on, children, replace }) {
  return (
    <Link href={to} replace={replace} asChild>
      <Pressable aria-current={on ? 'page' : undefined} accessibilityState={{ selected: Boolean(on) }} style={StyleSheet.flatten([s.row, on && { backgroundColor: c.goldWash }])}>
        <Text numberOfLines={1} style={[s.text, on && { color: c.gold, fontFamily: f.bold }]}>{children}</Text>
      </Pressable>
    </Link>
  );
}
const s = StyleSheet.create({ row: { minHeight: 38, borderRadius: 4, justifyContent: 'center', paddingHorizontal: 10, marginHorizontal: -6 }, text: { fontFamily: f.mid, fontSize: 14, color: c.fg } });
