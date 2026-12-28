// A person's own photo for the film's page and its press, on their page for that film. It's used nowhere until they say it's OK, they can
// take that back whenever they like, and someone under 18 needs their guardian's OK too. It shows once the marketing part is on.
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { put } from '../lib/api';
import { useAction } from '../lib/hooks';
import { pickPictures, shrink } from '../lib/pickPictures';
import { c } from '../theme';
import { SendLink, Tag } from './CastParts';
import { useAddon } from './DayExtras';
import { Btn, ErrorNote, Field, T } from './ui';

const LIMIT = 500;
/** Where their OK stands, in a word and a color. */
function standing(d) {
  if (!d.picture) return null; if (!d.ok) return ['Not used anywhere yet', 'warn'];
  return d.minor && !d.guardianOk ? [`Waiting for ${d.guardianName || 'your guardian'}`, 'warn'] : ['OK to use', 'ok'];
}
export default function MyPhoto({ id }) {
  const r = useAddon(`/api/me/work/${id}/photo`, [id]); const a = useAction(); const [d, setD] = useState(null); const [bio, setBio] = useState(''); const [said, say] = useState('');
  useEffect(() => { if (r.data) { setD(r.data); setBio(r.data.bio); } }, [r.data]); if (!d) return null;
  const send = (body, word) => a.run(async () => { say(''); const out = await put(`/api/me/work/${id}/photo`, body); setD(out); setBio(out.bio); say(word); });
  const choose = () => a.run(async () => { const [file] = await pickPictures(1); if (!file) return; say(''); const p = await shrink(file); const out = await put(`/api/me/work/${id}/photo`, { small: p.small, large: p.large, w: p.w, h: p.h, colors: p.colors, bio }); setD(out); say(out.ok ? 'New photo saved.' : 'Photo saved. Say it\'s OK to use when you\'re happy with it.'); });
  const at = standing(d); const typed = bio.trim() !== d.bio;
  return (
    <View style={s.panel}>
      <T kind="h2" accessibilityRole="header">Your photo for the film</T>
      <T style={{ marginTop: 6 }}>{d.byProducer && !d.ok ? `The producer put this photo of you in. It isn't used until you say it's OK, or you can add your own.` : `It goes on ${d.title}'s page and out to press. Nothing is used until you say it's OK.`}</T>
      <View style={s.pair}>
        <View style={s.frame}>{d.picture ? <Image source={{ uri: d.picture }} accessibilityLabel="Your photo" resizeMode="cover" style={StyleSheet.absoluteFill} /> : <T kind="small" style={{ textAlign: 'center' }}>No photo yet</T>}</View>
        <View style={{ flex: 1, minWidth: 190, gap: 8, alignItems: 'flex-start' }}>
          {at && <Tag tone={at[1]}>{at[0]}</Tag>}
          <Btn small main={!d.picture} disabled={a.busy} onPress={choose}>{a.busy ? 'One moment' : d.picture ? 'Change the photo' : 'Add a photo'}</Btn>
          {d.picture ? <Btn small quiet disabled={a.busy} onPress={() => send({ remove: true, ok: false, bio }, 'Photo taken off.')}>Take it off</Btn> : <T kind="small">Head and shoulders, in good light, with nobody else in it.</T>}
        </View>
      </View>
      <Field label="A few words about you" multiline maxLength={LIMIT} value={bio} onChangeText={setBio} placeholder="Where you're from and what you've done. Leave it empty if you like." />
      {d.minor && d.picture ? <T kind="small" style={{ marginTop: 8 }}>You&apos;re under 18, so {d.guardianName || 'your guardian'} says yes too, and again if the photo or the words change.</T> : null}
      <View style={s.line}>
        {!d.ok && <Btn main disabled={a.busy || !d.picture} onPress={() => send({ ok: true, bio }, d.minor ? 'Saved. Your guardian looks at it next.' : 'Thanks. The film can use it now.')}>It&apos;s OK to use</Btn>}
        {d.ok && typed && <Btn main disabled={a.busy} onPress={() => send({ bio }, 'Saved.')}>Save the words</Btn>}
        {!d.ok && typed && <Btn disabled={a.busy} onPress={() => send({ bio }, 'Saved.')}>Save for later</Btn>}
        {d.ok && <Btn quiet disabled={a.busy} onPress={() => send({ ok: false }, 'Taken back. It comes off the film\'s page now.')}>Take back my OK</Btn>}
      </View>
      {said ? <T color={c.ok} accessibilityLiveRegion="polite" style={{ marginTop: 6 }}>{said}</T> : null}<ErrorNote error={a.error || r.error} />
      {d.guardianLink ? <View style={{ marginTop: 10 }}><SendLink intro={`Email is off, so send this link to ${d.guardianName || 'your guardian'} yourself. They can look at the photo and say yes or no.`} link={d.guardianLink} /></View> : null}
    </View>
  );
}
const s = StyleSheet.create({
  panel: { padding: 16, borderRadius: 6, backgroundColor: c.head }, pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 14, alignItems: 'center' }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 14 },
  frame: { width: 112, height: 140, borderRadius: 4, overflow: 'hidden', backgroundColor: c.desk, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', padding: 8 },
});
