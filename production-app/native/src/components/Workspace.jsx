// The frame every signed-in screen sits in. On a Mac: a panel each side of the work, the schedule under it, and the pages along the
// bottom. On anything smaller the panels fold away behind the same toolbar buttons and slide over the work; the pages stay put.
import { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { docks, startOpen } from '../lib/layout';
import { useKeyboardUp, useLayout } from '../lib/hooks';
import { useSession } from '../lib/session';
import { c, f, gap } from '../theme';
import { Icon } from './icons';
import { Avatar, Btn, T } from './ui';

/** A `right` panel opens by itself when something new is put in it (`now`), and hears when it's closed (`onClose`). */
/** `putAway` starts the schedule closed, on a screen that has a timeline of its own. */
/** `beside` names the panel this screen keeps next to the work when there's room for one. A panel with `fill` does its own scrolling. */
export default function Workspace({ title, under, back, left, right, beside = 'left', schedule, putAway, bar, children }) {
  const { me } = useSession(); const { layout, height, insets } = useLayout(); const router = useRouter(); const typing = useKeyboardUp();
  // What the person opened or closed by hand is remembered for each layout, so unfolding a phone doesn't undo it.
  const [mine, setMine] = useState({});
  const start = startOpen(layout, height, beside); const open = { ...start, schedule: start.schedule && !putAway, ...mine[layout] };
  const small = layout === 'compact' || layout === 'wide' || layout === 'short';
  const now = right?.now; const had = useRef(null);
  useEffect(() => { if (now) setMine((m) => ({ ...m, [layout]: { ...m[layout], ...(docks(layout, 'right', beside) ? {} : { left: false, account: false }), right: true } })); }, [now, layout]);   // eslint-disable-line react-hooks/exhaustive-deps
  // When what was open is gone (deleted, or the screen changed), the panel shuts everywhere it isn't a fixed part of the frame.
  useEffect(() => { if (had.current && !now) setMine((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, k === 'desk' ? v : { ...v, right: false }]))); had.current = now; }, [now]);
  const flip = (k) => {
    if (k === 'right' && open.right) right?.onClose?.();
    setMine((m) => {
    const next = { ...m[layout], [k]: !open[k] };
    // Panels that slide over the work open one at a time.
    if (next[k]) for (const o of ['left', 'right', 'account']) if (o !== k && !(docks(layout, o, beside) && docks(layout, k, beside))) { if (!docks(layout, o, beside)) next[o] = false; }
    return { ...m, [layout]: next };
    });
  };
  const tool = (k, icon, label, short) => (
    <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${open[k] ? 'Hide' : 'Show'} ${label}`} accessibilityState={{ expanded: Boolean(open[k]) }} onPress={() => flip(k)} style={({ hovered }) => [s.tool, (open[k] || hovered) && { backgroundColor: c.raised }]}>
      <Icon name={icon} size={18} color={open[k] ? c.gold : c.muted} />{(!small || short) && <Text style={[s.toolText, open[k] && { color: c.fg }]}>{small ? short : label}</Text>}
    </Pressable>
  );
  const side = (k, p) => open[k] && p && docks(layout, k, beside) && <Panel title={p.label} fill={p.fill} style={{ width: k === 'left' ? (layout === 'desk' ? 256 : 216) : layout === 'desk' ? (p.wide ? 380 : 312) : '46%' }}>{p.body}</Panel>;
  const over = ['left', 'right', 'account'].find((k) => open[k] && !docks(layout, k, beside) && (k === 'account' || (k === 'left' ? left : right)));
  const sheet = over === 'account' ? { label: 'You', body: <Account /> } : over === 'left' ? left : right;
  // Escape on a keyboard and Back on Android shut what slid over the work, before they do anything else.
  const shut = useRef(null); shut.current = over ? () => flip(over) : null;
  useEffect(() => {
    if (!over) return undefined;
    if (Platform.OS !== 'web') { const on = BackHandler.addEventListener('hardwareBackPress', () => { shut.current?.(); return true; }); return () => on.remove(); }
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) shut.current?.(); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [over]);
  const strip = schedule && open.schedule; const short = layout === 'short'; const hidden = short && strip;
  // The work keeps its place in the tree at every size, so unfolding or turning a phone never drops what someone is typing.
  const main = (
    <View style={{ flex: 1, gap }}>
      <View style={{ flex: 1, flexDirection: 'row', gap }}>
        {side('left', left)}
        <View role="main" style={s.center}>
          <View style={[{ flex: 1 }, hidden && { display: 'none' }]}>{children}</View>{hidden && schedule}
        </View>
        {side('right', right)}
      </View>
      {strip && layout !== 'short' && <View style={{ backgroundColor: c.panel }}>{schedule}</View>}
    </View>
  );
  return (
    <KeyboardAvoidingView enabled={Platform.OS !== 'web'} behavior="padding" style={{ flex: 1, backgroundColor: c.desk }}>
      <View style={[s.top, { paddingTop: insets.top, paddingLeft: insets.left + 6, paddingRight: insets.right + 6 }]}>
        <View style={s.tools}>
          {back && <Pressable accessibilityRole="button" accessibilityLabel={back.label} onPress={back.onPress ?? (() => router.navigate(back.to))} style={({ hovered }) => [s.tool, hovered && { backgroundColor: c.raised }]}><Icon name="back" size={18} color={c.muted} /></Pressable>}
          {left && tool('left', left.icon ?? 'left', left.label)}{schedule && tool('schedule', 'schedule', 'Timeline')}
        </View>
        <View style={[s.names, layout === 'compact' && right?.short && { maxWidth: '34%' }]}><Text numberOfLines={1} style={s.title}>{title}</Text>{under && !small && <Text numberOfLines={1} style={s.under}>{under}</Text>}</View>
        <View style={[s.tools, { justifyContent: 'flex-end' }]}>
          {right && tool('right', right.icon ?? 'right', right.label, right.short)}
          <Pressable accessibilityRole="button" accessibilityLabel={`${me?.name}, your account`} accessibilityState={{ expanded: Boolean(open.account) }} onPress={() => flip('account')} style={s.me}><Avatar name={me?.name} size={28} /></Pressable>
        </View>
      </View>
      <View style={{ height: gap }} />
      <View style={{ flex: 1, flexDirection: 'row', gap: short ? gap : 0 }}>{short && bar ? bar({ layout, insets }) : null}{main}</View>
      {!short && bar && !(typing && small) && <><View style={{ height: gap }} />{bar({ layout, insets })}</>}
      {over && (
        <View style={[StyleSheet.absoluteFill, { top: insets.top + 46, bottom: 0, flexDirection: over === 'left' ? 'row' : 'row-reverse' }]}>
          <Panel title={sheet.label} fill={sheet.fill} onClose={() => flip(over)} style={[s.sheet, sheet.wide && { maxWidth: 420 }, over === 'left' ? { paddingLeft: insets.left } : { paddingRight: insets.right }, { paddingBottom: insets.bottom }]}>{sheet.body}</Panel>
          <Pressable accessibilityLabel={`Close ${sheet.label}`} onPress={() => flip(over)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.55)' }} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function Panel({ title, children, onClose, style, fill }) {
  return (
    <View role="complementary" aria-label={title} style={[s.panel, style]}>
      <View style={s.panelHead}><Text style={s.panelTitle}>{title}</Text>{onClose && <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`} hitSlop={12} onPress={onClose}><Icon name="close" size={18} color={c.muted} /></Pressable>}</View>
      {fill ? <View style={{ flex: 1 }}>{children}</View> : <ScrollView key={children?.key /* the next card starts at its top */} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingBottom: 28 }}>{children}</ScrollView>}
    </View>
  );
}

function Account() {
  const { me, signOut } = useSession(); const router = useRouter();
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Avatar name={me.name} size={40} /><View style={{ flex: 1 }}><T kind="strong">{me.name}</T><T kind="small" numberOfLines={1}>{me.email}</T></View></View>
      {me.homeOn && <Btn small accessibilityRole="link" onPress={() => router.navigate('/')}>Your dashboard</Btn>}
      {typeof me.hasProfile === 'boolean' && <Btn small accessibilityRole="link" onPress={() => router.push('/profile')}>Your profile</Btn>}
      <Btn small accessibilityRole="link" onPress={() => router.push('/work')}>My work</Btn>
      {me.role === 'super_admin' && <Btn small accessibilityRole="link" onPress={() => router.push('/admin')}>Super Admin</Btn>}
      <Btn small accessibilityRole="link" onPress={() => router.push('/account')}>Your account</Btn>
      <Btn small onPress={() => Linking.openURL('mailto:support@theindiefilmcollective.org')}>Contact us</Btn>
      <Btn small onPress={signOut}>Sign out</Btn>
    </View>
  );
}

const s = StyleSheet.create({
  top: { backgroundColor: c.head, flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  tools: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 38, minWidth: 40, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 5 },
  toolText: { fontFamily: f.mid, fontSize: 13, color: c.muted },
  names: { flexShrink: 1, maxWidth: '46%', flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 6 },
  title: { fontFamily: f.display, fontSize: 18, color: c.fg, flexShrink: 1 },
  under: { fontFamily: f.body, fontSize: 12.5, color: c.muted, flexShrink: 1 },
  me: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, backgroundColor: c.panel, minWidth: 0 },
  panel: { backgroundColor: c.panel },
  panelHead: { height: 34, paddingHorizontal: 14, backgroundColor: c.head, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelTitle: { fontFamily: f.bold, fontSize: 13, color: c.fg },
  sheet: { width: '86%', maxWidth: 340 },
});
