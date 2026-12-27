// The panel beside Cast & Crew: adding someone, or one person's card with their next step, delivery dates, deal memo and agreement.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { departmentFor, joinRoles, kitLine, matches, splitRoles } from '../../../web/src/lib/studioList.js';
import { del, get, patch, post } from '../lib/api';
import { COMP, COPIES, CREW_ROLES, doing, memoLines, offsetLine, offsets, PAYOUTS, ROLE_TYPES, totalLine, TRIGGERS } from '../lib/cast';
import { useAction, useLoad } from '../lib/hooks';
import { callTo } from '../lib/youGot';
import { c } from '../theme';
import { Agreement, Fold, Owed, Section, SendLink, Tag, Track } from './CastParts';
import { Check, DayField, Pick } from './forms';
import { Avatar, Btn, Choice, ErrorNote, Fact, Field, Loading, T, Toggle } from './ui';

const same = (list) => list.map((v) => [v, v]);
/** Several taps out of a list, each on or off. */
function Taps({ label, options, value, onChange }) {
  return (
    <View role="group" aria-label={label} style={s.chips}>
      {options.map(([k, l]) => { const on = value.includes(k); return (
        <Pressable key={k} accessibilityRole="checkbox" accessibilityLabel={l} aria-checked={on} accessibilityState={{ checked: on }} onPress={() => onChange(on ? value.filter((v) => v !== k) : [...value, k])} style={({ hovered }) => [s.chip, hovered && { borderColor: c.faint }, on && { backgroundColor: c.goldWash, borderColor: c.gold }]}><T kind={on ? 'strong' : 'body'} color={on ? c.gold : c.fg}>{l}</T></Pressable>); })}
    </View>
  );
}

/** The studio's own list as this project sees it, or nothing while What You Got is off. */
const useStudioList = (x) => { const on = x.modules.find((m) => m.id === 'studio_list')?.on; return useLoad(() => (on ? get(`/api/projects/${x.project.id}/list`) : Promise.resolve(null)), [x.project.id, on, x.tick]).data; };

export default function CastCard({ x, open }) {
  const list = useStudioList(x);
  return open.id ? <Person key={open.id} id={open.id} link={open.link} list={list} x={x} /> : <AddPerson list={list} x={x} />;
}

const BLANK = { kind: 'actor', name: '', email: '', role: '', roleType: 'Supporting', department: '', unionStatus: 'Non-Union' };
function AddPerson({ list, x }) {
  const { project, kept, card, changed } = x; const spot = `add:${project.id}`; const [d, setD] = useState(kept[spot]?.d ?? BLANK); const [picked, setPicked] = useState(kept[spot]?.picked ?? null); const a = useAction();
  const change = (p, who = picked) => { const n = { ...d, ...p }; kept[spot] = { d: n, picked: who }; setD(n); setPicked(who); }; const actor = d.kind === 'actor';
  const box = (k, label, p) => <Field label={label} value={d[k]} onChangeText={(v) => change({ [k]: v })} autoCorrect={false} {...p} />;
  const add = () => a.run(async () => { const r = await post(`/api/projects/${project.id}/people`, d); delete kept[spot]; changed(); card.show({ id: r.id, link: r.inviteLink }); });
  return (
    <View>
      <T kind="h2">Add to {project.title}</T>
      <View style={{ marginTop: 10 }}><Choice label="Cast or crew" value={d.kind} onChange={(kind) => change({ kind, role: '', department: '' })} options={[['actor', 'Cast'], ['crew', 'Crew']]} /></View>
      {list?.people.length > 0 && (picked
        ? <Picked p={picked} list={list} d={d} onRoles={(roles) => change({ role: joinRoles(roles), department: departmentFor(roles) })} onClear={() => change({ ...BLANK, kind: d.kind }, null)} />
        : <FromList list={list} kind={d.kind} projectId={project.id} onPick={(p) => { const own = p.roles.filter((r) => r !== 'Actor').slice(0, 1); change({ name: p.name, email: p.email, ...(actor ? {} : { role: joinRoles(own), department: departmentFor(own) }) }, p); }} />)}
      {box('name', 'Name', { autoCapitalize: 'words', maxLength: 80 })}{box('email', 'Email', { keyboardType: 'email-address', autoCapitalize: 'none', hint: 'Their invite goes here.' })}
      {box('role', actor ? 'Character' : 'Role', { autoCapitalize: 'words', maxLength: 80, placeholder: actor ? 'The night manager' : 'Cinematographer' })}
      {actor ? <View style={s.two}><Pick label="Role type" value={d.roleType} options={same(ROLE_TYPES)} onChange={(roleType) => change({ roleType })} style={s.half} /><Pick label="Union" value={d.unionStatus} options={same(['Non-Union', 'SAG-AFTRA'])} onChange={(unionStatus) => change({ unionStatus })} style={s.half} /></View>
        : box('department', 'Department', { placeholder: 'Camera', autoCapitalize: 'words' })}
      <ErrorNote error={a.error} />
      <Btn main style={{ marginTop: 16 }} disabled={a.busy || d.name.trim().length < 2 || !d.email.includes('@')} onPress={add}>{a.busy ? 'Adding…' : 'Add and make invite'}</Btn>
      {list && !picked && <T kind="small" style={{ marginTop: 10 }}>They're kept in What You Got too, so your next project can use them.</T>}
    </View>
  );
}
function FromList({ list, kind, projectId, onPick }) {
  const [q, setQ] = useState(''); const fits = (p) => (kind === 'actor' ? p.roles.includes('Actor') : p.roles.some((r) => r !== 'Actor'));
  const here = (p) => p.films.some((m) => m.id === projectId);
  const found = list.people.filter((p) => matches(p, q)).sort((a, b) => here(a) - here(b) || fits(b) - fits(a)); // whoever isn't on this one yet comes first
  const shown = found.slice(0, 5);
  return (
    <View style={s.box}>
      <Field label="Someone you already have" placeholder="Name or role" value={q} onChangeText={setQ} autoCorrect={false} style={{ marginTop: 0 }} />
      {shown.map((p) => <Pressable key={p.id} accessibilityRole="button" onPress={() => onPick(p)} style={({ hovered }) => [s.mate, hovered && { backgroundColor: c.raised }]}><Avatar name={p.name} size={28} /><View style={{ flex: 1 }}><T kind="strong">{p.name}</T><T kind="small">{p.roles.join(', ') || 'No roles yet'}</T></View>{here(p) && <T kind="small">On this project</T>}</Pressable>)}
      {!found.length && <T kind="small">No one matches. Add them below.</T>}{found.length > shown.length && <T kind="small">{found.length - shown.length} more. Type to narrow it down.</T>}
    </View>
  );
}
function Picked({ p, list, d, onRoles, onClear }) {
  const kit = list.gear.filter((g) => g.owner === p.id); const own = p.roles.filter((r) => r !== 'Actor'); const crew = d.kind === 'crew';
  return (
    <View style={[s.box, { gap: 10 }]}>
      <View style={s.line}><Avatar name={p.name} size={32} /><View style={{ flex: 1 }}><T kind="strong">{p.name}</T><T kind="small">From What You Got</T></View><Btn small quiet onPress={onClear}>Someone else</Btn></View>
      {crew && own.length > 1 && <View style={{ gap: 7 }}><T kind="small">What are they doing on this one?</T><Taps label="What are they doing on this one?" options={same(own)} value={splitRoles(d.role)} onChange={onRoles} /></View>}
      {crew && kit.length > 0 && <T kind="small">Brings {kitLine(kit, 5)}</T>}{p.available ? <T kind="small">Free: {p.available}</T> : null}
    </View>
  );
}

function Person({ id, link: first, list, x }) {
  const { isProducer, canEdit, kept, card, changed } = x; const r = useLoad(() => get(`/api/people/${id}`), [id]); const a = useAction(); const [link, setLink] = useState(first ?? null); const [said, say] = useState(''); const [sure, setSure] = useState(''); const [, typed] = useState(0); // typing in the deal memo changes the button above it
  if (!r.data) return r.error ? <View style={{ gap: 10 }}><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></View> : <Loading />;
  const { person: p, signatures, document } = r.data; const at = p.storedStatus; const locked = !['Invited', 'Profile complete', 'Memo sent'].includes(at);
  const act = (fn, word = '') => a.run(async () => { say(''); await fn(); say(word); setSure(''); await r.reload(); changed(); });
  const mine = list?.people.find((m) => m.email === p.email); const kit = mine ? list.gear.filter((g) => g.owner === mine.id) : []; const memo = `memo:${id}`;
  const p1 = { p, id, act, busy: a.busy, sure, setSure }; const fills = !locked && canEdit;
  const saveMemo = async (deal) => { await patch(`/api/people/${id}`, { deal }); delete kept[memo]; };
  return (
    <View style={{ gap: 16 }}>
      <View style={s.line}><Avatar name={p.name} size={52} /><View style={{ flex: 1 }}><T kind="h2">{p.name}</T><T kind="small">{[doing(p), p.kind === 'actor' ? p.roleType : p.department, p.unionStatus === 'SAG-AFTRA' && 'SAG-AFTRA'].filter(Boolean).join(', ')}</T></View></View>
      <View style={{ gap: 8 }}><View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 }}><Tag tone={p.tone}>{p.status}</Tag>{p.side && <Tag tone={p.sideTone}>{p.side}</Tag>}{p.isMinor && <Tag tone="warn">Under 18, guardian {p.guardianName}</Tag>}</View><Track stage={p.stage} named /></View>
      <View style={s.row}>{p.phone ? <Btn small accessibilityRole="link" onPress={() => Linking.openURL(callTo(p.phone))}>Call</Btn> : null}<Btn small accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${p.email}`)}>Email</Btn></View>
      {said ? <T color={c.ok} accessibilityLiveRegion="polite">{said}</T> : null}
      <Next {...p1} isProducer={isProducer} canEdit={canEdit} setLink={setLink} document={document} unsaved={kept[memo]} saveMemo={saveMemo} />
      {link && <SendLink intro={`Send ${p.name} this invite link.`} link={link} />}
      <ErrorNote error={a.error} />
      <View>
        <Section title="What they're owed"><Owed items={p.delivery.items} />{fills && <DeliverySetting {...p1} kept={kept} />}</Section>
        {mine && (kit.length > 0 || mine.available) ? <Section title="From What You Got">{kit.length > 0 && <T>Brings {kitLine(kit, 12)}</T>}{mine.available ? <T kind="small">Free: {mine.available}</T> : null}</Section> : null}
        <Fold title="Deal memo" lead={kept[memo] ? 'You haven\'t saved your changes yet.' : memoLines(p)[0]?.[1] || (fills ? 'Not filled in yet' : 'Nothing on it yet')} start={fills && (at === 'Profile complete' || Boolean(kept[memo]))}>
          {fills ? <DealMemo key={JSON.stringify(p.deal)} p={p} kept={kept} name={memo} touched={() => typed((n) => n + 1)} busy={a.busy} onSave={(deal) => act(() => saveMemo(deal), 'Deal memo saved')} /> : <View>{memoLines(p).map(([k, v]) => <Fact key={k} k={k} v={v} />)}</View>}
        </Fold>
        <Fold title="Agreement" lead={signatures.length ? `${signatures.length} ${signatures.length === 1 ? 'signature' : 'signatures'}` : 'No signatures yet'}><Agreement document={document} signatures={signatures} /></Fold>
        <Section title="Call time">
          {canEdit ? <Pick label="On the call sheet, they're called" value={p.callOffset || 0} options={offsets(p.callOffset || 0)} onChange={(callOffset) => act(() => patch(`/api/people/${id}`, { callOffset }), 'Call time saved')} disabled={a.busy} style={{ marginTop: 4 }} /> : <T>{offsetLine(p.callOffset || 0)}</T>}
        </Section>
        {isProducer && !signatures.length && <Section title="Remove">{sure === 'remove'
          ? <><T>Remove {p.name} from this project? Their invite stops working.</T><View style={s.row}><Btn disabled={a.busy} onPress={() => a.run(async () => { await del(`/api/people/${id}`); changed(); card.show(null); })}>Yes, remove</Btn><Btn quiet onPress={() => setSure('')}>Keep them</Btn></View></>
          : <Btn small onPress={() => setSure('remove')}>Remove from this project</Btn>}</Section>}
      </View>
    </View>
  );
}

/** The one thing to do next, by where they are. */
function Next({ p, id, act, busy, sure, setSure, isProducer, canEdit, setLink, document, unsaved, saveMemo }) {
  const at = p.storedStatus; const [typedName, setName] = useState(''); const [confirm, setConfirm] = useState(false); const [d, setD] = useState({ kind: p.delivery.setting.scenesOn && !p.delivery.items[0].deliveredAt ? 'scenes' : 'full', link: '', note: '' });
  const say = (text) => <T>{text}</T>;
  if (at === 'Invited') return <View style={s.next}>{say(p.linked ? 'They\'ve accepted and are filling in their profile.' : 'Waiting for them to open their invite and fill in their profile.')}{!p.linked && canEdit && <Btn small disabled={busy} onPress={() => act(async () => setLink((await post(`/api/people/${id}/resend-invite`)).inviteLink), 'New invite link made. The old one stopped working.')}>Make a new invite link</Btn>}</View>;
  if (['Profile complete', 'Memo sent'].includes(at)) {
    const sent = at === 'Memo sent';
    return (
      <View style={s.next}>
        {say(sent ? 'The deal memo is with them.' : isProducer ? 'Their profile is done. Fill in the deal memo below, then send it.' : 'Their profile is done. A producer sends the deal memo next.')}
        {p.memoComment ? <View style={s.quote}><T kind="small">They asked for a change</T><T>{p.memoComment}</T></View> : null}
        {isProducer && <Btn main={!sent || Boolean(p.memoComment)} disabled={busy} onPress={() => act(async () => { if (unsaved) await saveMemo(unsaved); await post(`/api/people/${id}/send-memo`); }, 'Deal memo sent')}>{unsaved ? 'Save and send the memo' : sent ? 'Send the memo again' : 'Send the deal memo'}</Btn>}
      </View>
    );
  }
  if (at === 'Memo agreed') return <View style={s.next}>{say(`They agreed to the memo. They sign next${p.isMinor ? ', then their guardian' : ''}.`)}</View>;
  if (at === 'Awaiting guardian') return <View style={s.next}>{say(`They signed. Waiting for ${p.guardianName} to sign as their guardian.`)}</View>;
  if (at === 'Awaiting countersign') {
    return (
      <View style={s.next}>
        {say(`They${p.isMinor ? ' and their guardian' : ''} signed. ${isProducer ? 'Countersign to make it binding.' : 'A producer countersigns next.'}`)}
        {isProducer && <><Field label="Your full name" value={typedName} onChangeText={setName} autoCapitalize="words" autoCorrect={false} style={{ marginTop: 0 }} /><Check label={`I sign the ${document.title} for the production.`} on={confirm} onChange={setConfirm} /><Btn main disabled={busy || !confirm || typedName.trim().length < 2} onPress={() => act(() => post(`/api/people/${id}/countersign`, { typedName, confirm }), 'Countersigned')}>Countersign</Btn></>}
      </View>
    );
  }
  if (!isProducer) return <View style={s.next}>{say(at === 'Signed' ? 'They\'re signed. A producer marks them wrapped and sends their copies.' : 'They\'ve wrapped. A producer sends their copies.')}</View>;
  return (
    <View style={s.next}>
      {at === 'Signed' && <>{say('They\'re signed. Mark them wrapped when their work is done.')}<Btn disabled={busy} onPress={() => act(() => post(`/api/people/${id}/wrap`), 'Marked wrapped')}>Mark wrapped</Btn></>}
      {p.status === 'Received' && <>{say('They have everything. Submit their credit next.')}<Btn main disabled={busy} onPress={() => act(() => post(`/api/people/${id}/credit-submitted`), 'Credit marked submitted')}>Credit submitted</Btn></>}
      {at === 'Wrapped' && p.status === 'Delivery due' && say('They\'ve wrapped. Send their copy before it\'s due.')}
      <Fold key={p.status} title="Send them a copy" lead="Paste a link to their files" start={p.status === 'Delivery due' || Boolean(p.delivery.items.some((i) => i.late))}>
        <Choice label="Which copy" value={d.kind} onChange={(kind) => setD({ ...d, kind })} options={COPIES} />
        <Field label="Link to the files" placeholder="https://" value={d.link} onChangeText={(v) => setD({ ...d, link: v })} keyboardType="url" autoCapitalize="none" autoCorrect={false} />
        <Btn style={{ marginTop: 12 }} disabled={busy || !d.link.trim()} onPress={() => act(async () => { await post(`/api/people/${id}/deliveries`, d); setD({ ...d, link: '' }); }, 'Delivery recorded')}>Record delivery</Btn>
      </Fold>
      {!p.delivery.extensionUsed && p.delivery.items.some((i) => i.kind === 'full' && i.due && !i.deliveredAt) && (sure === 'extend'
        ? <><T>Add {p.delivery.setting.extensionDays} days? They get written notice, and it can only be done once.</T><View style={s.row}><Btn small disabled={busy} onPress={() => act(() => post(`/api/people/${id}/extension`), 'Extension granted')}>Yes, extend it</Btn><Btn small quiet onPress={() => setSure('')}>Not now</Btn></View></>
        : <Btn small quiet onPress={() => setSure('extend')}>Use the one extension</Btn>)}
    </View>
  );
}

function DeliverySetting({ p, id, act, busy, kept }) {
  const name = `due:${id}`; const [d, setD] = useState(kept[name] ?? null); const set = (n) => { if (n) kept[name] = n; else delete kept[name]; setD(n); }; const change = (q) => set({ ...d, ...q });
  if (!d) return <Btn small style={{ marginTop: 8 }} onPress={() => set({ ...p.delivery.setting })}>Change for this person</Btn>;
  const num = (k, label) => <Field label={label} value={String(d[k] ?? '')} onChangeText={(v) => change({ [k]: v.replace(/\D/g, '') })} keyboardType="number-pad" inputMode="numeric" maxLength={4} style={s.half} />;
  return (
    <View style={{ marginTop: 8 }}>
      <View style={[s.line, { minHeight: 44 }]}><View style={{ flex: 1 }}><T kind="strong">Scenes before the full copy</T><T kind="small">{p.kind === 'actor' ? 'Actors usually get these sooner.' : 'Usually off for crew.'}</T></View><Toggle label="Scenes before the full copy" on={d.scenesOn} onChange={(scenesOn) => change({ scenesOn })} /></View>
      {d.scenesOn && num('scenesDays', 'Days after their scenes are cut')}
      <Pick label="Full copy is due after" value={d.fullTrigger} options={TRIGGERS} onChange={(fullTrigger) => change({ fullTrigger })} />
      <View style={s.two}>{d.fullTrigger === 'fixed_date' ? <DayField label="Date" value={d.fixedDate || ''} onChange={(fixedDate) => change({ fixedDate })} style={s.half} /> : num('fullDays', 'Days after that')}{num('extensionDays', 'One extension, in days')}</View>
      <DayField label="At the latest by (optional)" value={d.backstop || ''} onChange={(backstop) => change({ backstop })} />
      <View style={[s.row, { marginTop: 14 }]}><Btn main disabled={busy} onPress={() => act(async () => { await patch(`/api/people/${id}`, { delivery: d }); set(null); }, 'Delivery dates saved')}>Save dates</Btn>{d.backstop ? <Btn quiet onPress={() => change({ backstop: null })}>Clear the last date</Btn> : null}<Btn quiet onPress={() => set(null)}>Cancel</Btn></View>
    </View>
  );
}

/** The blanks on the deal memo. The agreement's own words are never typed here. */
function DealMemo({ p, kept, name, touched, busy, onSave }) {
  const [d, setD] = useState(kept[name] ?? p.deal ?? {}); const change = (q) => { const n = { ...d, ...q }; kept[name] = n; setD(n); touched(); }; const crew = p.kind === 'crew'; const comp = d.compensation || []; const has = (k) => comp.includes(k);
  const box = (k, label, q) => <Field key={k} label={label} value={d[k] == null ? '' : String(d[k])} onChangeText={(v) => change({ [k]: v })} autoCorrect={false} {...q} />;
  const num = (k, label) => box(k, label, { keyboardType: 'decimal-pad', inputMode: 'decimal', style: s.half });
  return (
    <View>
      <T kind="small" style={{ marginBottom: 10 }}>These are the blanks on the {crew ? 'Sweat Equity' : 'Actor\'s'} Deal Memo. The agreement stays word for word.</T>
      <Taps label="Pay and terms" options={COMP.filter(([k]) => crew || k !== 'investment')} value={comp} onChange={(compensation) => change({ compensation })} />
      <View style={s.two}>{has('ownership_equity') && num('equityPct', 'Ownership equity (%)')}{has('deferred') && num('deferredAmount', 'Deferred amount ($)')}{has('profit') && num('profitPct', 'Profit share (%)')}</View>
      {has('work_exchange') && box('workExchange', 'Work exchange', { autoCorrect: true })}
      {(has('profit') || has('deferred')) && <Pick label="Payout schedule" value={d.payoutSchedule || ''} options={PAYOUTS} onChange={(payoutSchedule) => change({ payoutSchedule })} />}
      {crew && <>
        <T kind="small" style={{ marginTop: 14, marginBottom: 7 }}>Roles</T><Taps label="Roles" options={same(CREW_ROLES)} value={d.roles || []} onChange={(roles) => change({ roles })} />
        {box('scopeOfWork', 'Scope of work', { multiline: true, autoCorrect: true, maxLength: 1000 })}
        <View style={s.two}>{num('laborValue', 'Labor value ($)')}{num('kitValue', 'Kit value ($)')}</View><T kind="small" style={{ marginTop: 6 }}>{totalLine(d)}</T>
        {box('creditAs', 'Credit as', { autoCapitalize: 'words' })}<View style={s.two}>{box('terminationDays', 'Notice to end (days)', { keyboardType: 'number-pad', style: s.half })}{box('arbitrationRules', 'Arbitration rules', { style: s.half })}</View></>}
      {!crew && box('workCopyTimeframe', 'Work copy timeframe, as printed on the memo')}
      {box('productionCompany', 'Production company', { autoCapitalize: 'words' })}{box('producerName', 'Producer name', { autoCapitalize: 'words' })}{box('locations', 'Locations', { autoCapitalize: 'words' })}
      <View style={s.two}>{box('jurisdictionState', 'Governing state', { autoCapitalize: 'words', style: s.half })}{box('jurisdictionCounty', 'County', { autoCapitalize: 'words', style: s.half })}</View>{box('ipOwner', 'IP owner', { autoCapitalize: 'words' })}
      <View style={[s.row, { marginTop: 16 }]}><Btn disabled={busy} onPress={() => onSave(d)}>Save deal memo</Btn>{kept[name] && <Btn quiet onPress={() => { delete kept[name]; setD(p.deal ?? {}); touched(); }}>Undo changes</Btn>}</View>
    </View>
  );
}
const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 11, borderWidth: 1, borderColor: c.line, borderRadius: 5, backgroundColor: c.head },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }, line: { flexDirection: 'row', gap: 12, alignItems: 'center' }, two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }, half: { flexGrow: 1, flexBasis: 130 },
  box: { marginTop: 14, padding: 12, gap: 4, borderWidth: 1, borderColor: c.line, borderRadius: 6 }, mate: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 6, borderRadius: 4 },
  next: { gap: 10, padding: 14, borderRadius: 6, backgroundColor: c.head }, quote: { borderLeftWidth: 3, borderLeftColor: c.gold, paddingLeft: 10 },
});
