// A project's archive copy (module 'archive'): what goes in, what never does, and the copy itself once there is one.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import * as A from '../../../web/src/lib/archive.js';
import { get, post } from '../lib/api';
import { sizeWord } from '../lib/footage';
import { useAction, useLayout, useLoad } from '../lib/hooks';
import { c } from '../theme';
import { Label, Poster, scriptWord, up, Uses } from './ArchiveCopy';
import { Fold, Tag } from './CastParts';
import { Top } from './Footage';
import { Pick } from './forms';
import { Btn, ErrorNote, Loading, T } from './ui';

export default function Archive({ x }) {
  const { layout } = useLayout(); const [wide, setWide] = useState(0); const at = `/api/projects/${x.project.id}/archive`; const r = useLoad(() => get(at), [at]); const a = useAction(); const [mine, setMine] = useState(null); const [pick, setPick] = useState({});
  const d = mine ?? r.data; const pad = layout === 'compact' ? 16 : 20; const roomy = Math.min(wide, 980) - pad * 2 >= 520;
  if (!d) return <View style={{ padding: pad, gap: 12 }}>{r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />}</View>;
  const { copy, next, newer, canKeep } = d; const film = next.films.find((q) => q.id === pick.film) ?? next.film; const script = next.scripts.find((q) => q.id === pick.script); const chosen = Boolean(pick.film && pick.film !== next.film?.id) || Boolean(pick.script && pick.script !== next.script?.id);
  const keep = () => a.run(async () => { setMine(await post(at, { film: film?.id ?? '', script: pick.script ?? next.script?.id ?? '' })); setPick({}); x.changed?.(); });
  const empty = !next.film && !next.script; const inside = <Inside x={x} d={d} film={film} script={script} pick={pick} setPick={setPick} />;
  return (
    <View key="archive" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ flex: 1 }}>
      {wide > 0 && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 20, paddingBottom: 48 }}><View style={{ width: '100%', maxWidth: 940, gap: 24 }}>
        <Top title="Archive copy" say="The finished film with its script, poster and credits, kept as history. It stays even if the project or the studio is deleted." />
        {copy ? <>
          <Label copy={copy} roomy={roomy} />
          <View style={{ gap: 14 }}>{newer.length > 0 && <T color="#f2b66a">{up(A.listOf(newer))} {newer.length === 1 && newer[0] !== 'credits' ? 'has' : 'have'} changed since this copy was made.</T>}
            <Uses key={copy.keptAt} copy={copy}>{canKeep && (newer.length > 0 || chosen) ? <Btn small main disabled={a.busy} onPress={keep}>Bring it up to date</Btn> : null}</Uses><ErrorNote error={a.error} />
            <T kind="small" style={{ maxWidth: 620 }}>{canKeep ? 'Only a Super Admin can take a copy out of the history.' : 'A producer brings it up to date.'}</T></View>
          <Fold title={newer.length ? 'What the next copy would hold' : 'What goes in, and what stays out'} start={false}>{inside}</Fold>
        </> : <>
          {inside}
          <View style={{ gap: 10 }}>
            {empty ? <T>There&apos;s nothing to keep yet. Come back when the film is finished.</T> : canKeep ? <View style={{ flexDirection: 'row' }}><Btn main disabled={a.busy} onPress={keep}>Keep an archive copy</Btn></View> : <T>A producer keeps the copy when the film is finished.</T>}
            {canKeep && !empty && !next.film ? <T color="#f2b66a">The film isn&apos;t here yet, so this copy would go without it. You can bring it up to date later.</T> : null}<ErrorNote error={a.error} /></View>
        </>}
      </View></ScrollView>}
    </View>
  );
}
function Inside({ x, d, film, script, pick, setPick }) {
  const { next } = d; const front = !script || script.id === next.script?.id ? next.script?.front ?? [] : []; const names = next.credits.reduce((n, j) => n + j.names.length, 0); const go = (id, words) => (x.has(id) ? <Btn small quiet onPress={() => x.go(id)}>{words}</Btn> : null);
  return (
    <View>
      <Line title="The finished film" ok={film} say={film ? `${film.name}${film.size ? `, ${sizeWord(film.size)}` : ''}` : d.sends ? 'Not uploaded yet' : 'Uploading films is switched off for this project'}>{next.films.length > 1 ? <Pick label="Which film" value={film.id} onChange={(v) => setPick({ ...pick, film: v })} options={next.films.map((q) => [q.id, q.name])} /> : !film ? go('send_out', 'Open Send it out') : null}</Line>
      <Line title="The final script" ok={next.script} say={next.script ? script ? `${script.title}${script.locked ? ', locked' : ''}` : scriptWord(next.script) : 'No script here yet'}>{next.scripts.length > 1 ? <Pick label="Which script" value={script?.id ?? next.script.id} onChange={(v) => setPick({ ...pick, script: v })} options={next.scripts.map((q) => [q.id, `${q.title}${q.locked ? ' (locked)' : ''}`])} /> : !next.script ? go('editor', 'Open the Script Editor') : null}
        {front.length > 0 && <T kind="small">Its front page will read: {front.join(', ').replace(/\n/g, ', ')}.</T>}</Line>
      <Line title="The poster" ok={next.poster} say={next.poster ? '' : next.posterHeld || 'No poster yet'}>{next.poster ? <Poster src={next.poster} title={x.project.title} width={56} /> : go('marketing', 'Open the marketing kit')}</Line>
      <Line title="The credits" ok={names > 0} say={names ? `${names} ${names === 1 ? 'name' : 'names'}, and what each person did. Only people who signed.` : 'Nobody has signed yet'}>{names ? null : go('cast', 'Open Cast & Crew')}</Line>
      <View style={{ marginTop: 18, gap: 4 }}><T kind="strong">What stays out</T><T style={{ maxWidth: 620 }}>{A.LEAVES.map((l, i) => (i ? l.charAt(0).toLowerCase() + l.slice(1) : l)).join(', ')}.</T></View>
    </View>
  );
}
const Line = ({ title, ok, say, children }) => <View style={s.line}><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 }}><T kind="strong">{title}</T>{say ? <T>{say}</T> : null}{children ? <View style={{ marginTop: 6, gap: 8, alignItems: 'flex-start' }}>{children}</View> : null}</View><Tag tone={ok ? 'ok' : ''}>{ok ? 'Goes in' : 'Not here yet'}</Tag></View>;
const s = StyleSheet.create({ line: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.soft } });
