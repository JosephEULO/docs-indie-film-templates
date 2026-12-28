// One archive copy, drawn as the paper label on a film can: the poster, what the film is, and what's inside the can. Used by the project's
// own page, the studio's history and Super Admin.
import { useState } from 'react';
import { Image, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import * as A from '../../../web/src/lib/archive.js';
import { get, post, PREVIEW, SITE } from '../lib/api';
import { copyName, packCopy } from '../lib/archive';
import { many } from '../lib/calls';
import { sizeWord } from '../lib/footage';
import { useAction } from '../lib/hooks';
import { saveFile } from '../lib/saveFile';
import { day } from '../lib/schedule';
import { c, f, paper } from '../theme';
import { Btn, ErrorNote, T } from './ui';

export const up = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const scriptWord = (q) => [q.title, q.pages ? many(q.pages, 'page') : ''].filter(Boolean).join(', ');
export function Poster({ src, title, width }) {
  return src ? <Image source={{ uri: src }} accessibilityLabel={`The poster for ${title}`} resizeMode="cover" style={{ width, height: Math.round(width * 1.48), borderRadius: 2, backgroundColor: c.raised }} />
    : <View style={{ width, height: Math.round(width * 1.48), borderRadius: 2, backgroundColor: c.raised, justifyContent: 'flex-end', padding: width > 70 ? 8 : 4 }}><Text numberOfLines={5} maxFontSizeMultiplier={1.2} style={{ fontFamily: f.display, color: c.muted, fontSize: width > 120 ? 22 : width > 70 ? 16 : 11, lineHeight: width > 120 ? 24 : width > 70 ? 18 : 12 }}>{title}</Text></View>;
}
const Line = ({ k, children }) => <View style={s.line}><Text style={s.key}>{k}</Text><Text selectable style={s.value}>{children}</Text></View>;
export function Label({ copy, roomy }) {
  const lead = copy.credits.filter((j) => ['directed by', 'written by', 'starring'].includes(j.job)); const rest = copy.credits.filter((j) => !lead.includes(j)); const gone = A.gaps(copy).filter((k) => k !== 'credits'); const [more, setMore] = useState(false);
  return (
    <View style={s.label}>
      <View style={{ flexDirection: 'row', gap: roomy ? 20 : 14, padding: roomy ? 20 : 14 }}>
        <Poster src={copy.poster} title={copy.title} width={roomy ? 132 : 84} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text accessibilityRole="header" style={[s.title, !roomy && { fontSize: 25, lineHeight: 27 }]}>{copy.title}</Text><Text style={s.small}>{[A.lineOf(copy), copy.studio.name].filter(Boolean).join('\n')}</Text>
          {copy.logline && roomy ? <Text style={[s.value, { marginTop: 6 }]}>{copy.logline}</Text> : null}
        </View>
      </View>
      {copy.logline && !roomy ? <Text style={[s.value, { paddingHorizontal: 14, paddingBottom: 12, flex: 0 }]}>{copy.logline}</Text> : null}
      <View style={{ paddingHorizontal: roomy ? 20 : 14 }}>
        {lead.map((j) => <Line key={j.job} k={up(j.job)}>{A.jobLine(j)}</Line>)}{more && rest.map((j) => <Line key={j.job} k={up(j.job)}>{A.jobLine(j)}</Line>)}
        {copy.film && <Line k="Film">{copy.film.name}, {sizeWord(copy.film.size)}</Line>}{copy.script && <Line k="Script">{scriptWord(copy.script)}</Line>}
        {gone.length > 0 && <Line k="Not in it">{up(A.listOf(gone))}</Line>}
        <Line k="Kept">{day(copy.keptAt.slice(0, 10))}{copy.how === 'deletion' ? ', by the app, when the studio was deleted' : copy.by ? `, by ${copy.by}` : ''}</Line>
      </View>
      {rest.length > 0 && <Text accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => setMore(!more)} style={[s.more, { marginHorizontal: roomy ? 20 : 14 }]}>{more ? 'Show fewer credits' : `Show ${many(rest.length, 'more credit')}`}</Text>}
    </View>
  );
}
/** Watching it and taking the papers. */
export function Uses({ copy, children }) {
  const a = useAction(); const [link, setLink] = useState(null); const [said, say] = useState(''); const papers = copy.script || copy.poster;
  const watch = () => a.run(async () => { const r = await post(`/api/archive/${copy.id}/watch`); setLink(`${Platform.OS === 'web' ? window.location.origin : SITE}${r.url}`); }); const take = () => a.run(async () => { if (PREVIEW) { say(`In the real app, this saves ${copyName(copy)}.zip.`); return; } say(''); const zip = await packCopy(await get(`/api/archive/${copy.id}`)); say(await saveFile(`${copyName(copy)}.zip`, zip, 'application/zip')); });
  return (
    <View style={{ gap: 8 }}>
      <View style={s.acts}>{children}{copy.film ? link ? <Btn small main={!children} accessibilityRole="link" onPress={() => (PREVIEW ? say('In the real app, this plays the film.') : Linking.openURL(link))}>Play it</Btn> : <Btn small disabled={a.busy} onPress={watch}>Watch the film</Btn> : null}{papers ? <Btn small disabled={a.busy} onPress={take}>{copy.script && copy.poster ? 'Save the script and poster' : copy.script ? 'Save the script' : 'Save the poster'}</Btn> : null}</View>
      {link && !PREVIEW ? <T kind="small">The link works for six hours, for anyone you give it to.</T> : null}{said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} />
    </View>
  );
}
const s = StyleSheet.create({
  label: { backgroundColor: paper.sheet, borderRadius: 3, maxWidth: 680, borderTopWidth: 5, borderTopColor: c.gold, paddingBottom: 14 }, title: { fontFamily: f.display, fontSize: 34, lineHeight: 36, color: paper.ink }, small: { fontFamily: f.body, fontSize: 14, lineHeight: 20, color: paper.soft }, value: { fontFamily: f.body, fontSize: 15, lineHeight: 21, color: paper.ink, flex: 1 },
  line: { flexDirection: 'row', gap: 12, borderTopWidth: 1, borderTopColor: paper.line, paddingVertical: 7 }, key: { fontFamily: f.body, fontSize: 14, lineHeight: 21, color: paper.soft, width: 92 }, more: { fontFamily: f.bold, fontSize: 14, lineHeight: 20, color: paper.ink, textDecorationLine: 'underline', paddingVertical: 12, alignSelf: 'flex-start' },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
