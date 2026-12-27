// Saying something is wrong, and keeping someone's words out of sight. Shows only while Report and block is switched on.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { post, put } from '../lib/api';
import { REASONS } from '../lib/account';
import { useAction } from '../lib/hooks';
import { useSession } from '../lib/session';
import { c } from '../theme';
import { Pop } from './forms';
import { Btn, ErrorNote, Field, T } from './ui';

/** `kind` and `id` say what is being reported and `what` names it in a sentence. With `person`, they can be blocked from here too. */
export default function Flag({ kind, id, what, person, onBlocked, style, label = 'Report' }) {
  const { me, config } = useSession(); const [open, setOpen] = useState(false);
  if (!config?.safety || !id || !me || person?.id === me.id) return null;
  return <><Btn small quiet style={style} accessibilityLabel={`${label} ${what}`} onPress={() => setOpen(true)}>{label}</Btn>{open && <Report kind={kind} id={id} what={what} person={person} onBlocked={onBlocked} onClose={() => setOpen(false)} />}</>;
}

function Report({ kind, id, what, person, onBlocked, onClose }) {
  const [reason, setReason] = useState(''); const [note, setNote] = useState(''); const [sent, setSent] = useState(null); const [blocked, setBlocked] = useState(false); const a = useAction();
  const send = () => a.run(async () => setSent(await post('/api/reports', { kind, id, reason, note: note.trim() })));
  const block = () => a.run(async () => { await put(`/api/me/blocks/${person.id}`, {}); setBlocked(true); });
  // The words go out of sight only once they're finished here, so blocking first doesn't stop them reporting too.
  const close = () => { onClose(); if (blocked) onBlocked?.(); };
  return (
    <Pop wide title={sent ? 'Report sent' : `Report ${what}`} onClose={close}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 14, gap: 12 }}>
        {sent ? <T accessibilityLiveRegion="polite">{sent.already ? 'You\'ve already reported this, and it\'s still being looked at.' : 'A Super Admin will look at it. Nobody else is told, and they aren\'t told who sent it.'}</T> : (
          <>
            <T>What's wrong?</T>
            <View accessibilityRole="radiogroup" accessibilityLabel="What's wrong">
              {REASONS.map(([k, l]) => (
                <Pressable key={k} accessibilityRole="radio" aria-checked={k === reason} accessibilityState={{ checked: k === reason }} onPress={() => setReason(k)} style={({ hovered }) => [s.reason, hovered && { backgroundColor: c.raised }]}>
                  <View style={[s.dot, k === reason && { borderColor: c.gold, borderWidth: 6 }]} /><T style={{ flex: 1 }}>{l}</T>
                </Pressable>
              ))}
            </View>
            {reason === 'child_safety' && <View style={s.now}><T kind="strong">If a child is in danger right now, call the police first.</T><T kind="small">In the US that's 911. Then send this, and it goes to the top of the list.</T></View>}
            <Field label="Anything else we should know? (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} style={{ marginTop: 0 }} />
            <Btn main disabled={!reason || a.busy} onPress={send}>{a.busy ? 'Sending…' : 'Send the report'}</Btn>
          </>
        )}
        {person && <View style={s.block}>{blocked ? <T accessibilityLiveRegion="polite">{person.name} is blocked. You can undo it under Your account.</T> : <><T kind="strong">Block {person.name}</T><T kind="small">Their comments are hidden from you, and they can't add you to a studio or project. You keep working on what you already share, and they aren't told.</T><Btn small disabled={a.busy} onPress={block}>Block {person.name}</Btn></>}</View>}
        <ErrorNote error={a.error} />{(sent || blocked) && <Btn small quiet onPress={close}>Close</Btn>}
      </ScrollView>
    </Pop>
  );
}
const s = StyleSheet.create({
  reason: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 4 }, dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: c.faint },
  now: { gap: 4, padding: 12, borderLeftWidth: 3, borderLeftColor: c.bad, backgroundColor: c.raised }, block: { gap: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.line },
});
