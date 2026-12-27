// The five pages, in the order a film is made. Along the bottom everywhere, and down the left edge when a phone is on its side.
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PAGES } from '../../../web/src/lib/pages.js';
import { useSession } from '../lib/session';
import { c, f } from '../theme';
import { Icon } from './icons';

/** `to` turns a page into its address, or null for a page that has nothing to open yet (a studio's own screens, before there's a project). */
export default function PageBar({ current, to, items, layout, insets, extra = [] }) {
  const rail = layout === 'short'; const roomy = layout === 'desk' || layout === 'two-pane';
  const item = ({ to: href, icon, label, on, thin }) => {
    const button = (
      <Pressable key={label} disabled={!href} accessibilityLabel={label} accessibilityState={{ selected: Boolean(on), disabled: !href }} aria-current={on ? 'page' : undefined} style={StyleSheet.flatten([rail ? s.railItem : s.item, !rail && !roomy && { flex: 1 }, roomy && !thin && { width: 96 }, thin && { width: 48 }, on && { backgroundColor: c.raised }, !href && { opacity: 0.45 }])}>
        <Icon name={icon} size={rail ? 20 : 22} color={on ? c.gold : c.muted} />
        {!thin && <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[s.text, on && { color: c.fg, fontFamily: f.bold }]}>{label}</Text>}
      </Pressable>
    );
    return href ? <Link key={label} href={href} asChild>{button}</Link> : button;
  };
  const pages = (items ?? PAGES.map((p) => ({ to: to(p.id), icon: p.id, label: p.label, on: p.id === current }))).map(item);
  if (rail) return <View role="navigation" aria-label="Pages" style={[s.rail, { paddingLeft: insets.left, paddingBottom: insets.bottom }]}>{pages}</View>;
  return (
    <View role="navigation" aria-label="Pages" style={[s.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      {roomy && <View style={s.side}><Text style={s.brand}>ifc production</Text></View>}
      <View style={[s.pages, !roomy && { flex: 1 }]}>{pages}</View>
      {roomy && <View style={[s.side, { justifyContent: 'flex-end' }]}>{extra.map((x) => item({ thin: true, ...x }))}</View>}
    </View>
  );
}
/** Someone's own pages, in the same place a project keeps its five. Only while everyone has a dashboard. */
export function YouBar({ at, ...x }) {
  const { me } = useSession();
  return <PageBar {...x} items={[
    { to: '/', icon: 'home', label: 'Dashboard', on: at === 'home' }, { to: '/work', icon: 'shoot', label: 'My work', on: at === 'work' },
    ...(typeof me.hasProfile === 'boolean' ? [{ to: '/profile', icon: 'card', label: 'Profile', on: at === 'profile' }] : []), ...(me.role === 'super_admin' ? [{ to: '/admin', icon: 'switches', label: 'Super Admin', on: at === 'admin' }] : []),
  ]} />;
}
const s = StyleSheet.create({
  bar: { backgroundColor: c.head, flexDirection: 'row', alignItems: 'stretch' },
  rail: { backgroundColor: c.head, justifyContent: 'space-between' },
  pages: { flexDirection: 'row', justifyContent: 'center' },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  item: { minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 6 },
  railItem: { width: 72, flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  text: { fontFamily: f.mid, fontSize: 11.5, color: c.muted },
  brand: { fontFamily: f.display, fontSize: 16, color: c.muted },
});
