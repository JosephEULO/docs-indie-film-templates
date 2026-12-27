// Protecting a script (module 'script_registry'), as four steps: the table read, the ifc script registry, the time stamp, and the walk
// through the US Copyright Office's own form. A script written outside the app is read here, on the person's own phone or computer, to
// work out its fingerprint, and is never sent anywhere.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { COPYRIGHT, CHECKED, DOESNT, inGroups, NO_COPYRIGHT, PLACES, QUESTIONS, REGISTRY, STAMPS, STEPS as FORM, SURE, WHY } from '../../../web/src/lib/registry.js';
import { fingerprintOf } from '../../../web/src/lib/sha256.js';
import { del, get, getOwnBytes, post, PREVIEW, put } from '../lib/api';
import { todayIs } from '../lib/dates';
import { useAction, useLoad } from '../lib/hooks';
import { pageHtml } from '../lib/paperHtml';
import { pickScript } from '../lib/pickScript';
import { printPage } from '../lib/print';
import { certificateBlocks, certificateTitle, doneOnes, formOf, hasDraft, matchFor, moment, nextOf, standsAt, stampLine, STEPS } from '../lib/registry';
import { saveFile } from '../lib/saveFile';
import { day } from '../lib/schedule';
import { c, f } from '../theme';
import { A, Check, DayField, Pick } from './forms';
import { Icon } from './icons';
import Paper from './Paper';
import { Btn, Choice, ErrorNote, Field, Loading, T } from './ui';

const HOUR = 36e5; const NOT_HERE = 'In the real app, this saves the file to your phone or computer.';
export default function Registry({ x }) {
  const { project } = x; const at = `/api/projects/${project.id}`; const r = useLoad(() => get(`${at}/registry`), [project.id]); const a = useAction(); const [fresh, setFresh] = useState(null); const [room, setRoom] = useState(0); const [picked, setPicked] = useState(null); const [paper, setPaper] = useState(null);
  const d = fresh ?? r.data; const looked = useRef(false);
  const act = (fn) => a.run(async () => { setFresh(await fn()); return true; });
  // A stamp takes a few hours to reach Bitcoin, so opening this screen looks once at any that are still on their way.
  useEffect(() => {
    if (!d || looked.current) return; looked.current = true; const old = doneOnes(d).filter((y) => y.stamp !== 'done' && (!y.checkedAt || Date.now() - Date.parse(y.checkedAt) > HOUR)).slice(0, 3); if (!old.length) return;
    (async () => { for (const y of old) try { setFresh(await post(`/api/registrations/${y.id}/stamp`)); } catch { return; } })();
  }, [d]);
  if (!d) return r.error ? <><ErrorNote error={r.error} /><Btn onPress={r.reload}>Try again</Btn></> : <Loading />;
  if (paper) return <Certificate r={d.registrations.find((y) => y.id === paper) ?? {}} onBack={() => setPaper(null)} />;
  const next = nextOf(d); const open = picked ?? next; const wide = room >= 720; const p = { d, at, a, act, show: setPaper }; const Body = { read: Reads, register: Register, stamp: Stamps, copyright: Copyright };
  return (
    <View key="steps" onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={wide ? { flexDirection: 'row', gap: 28, alignItems: 'flex-start' } : { gap: 24 }}>
        <View style={[{ maxWidth: 660 }, wide && { flex: 1 }]}>
          <T kind="title" accessibilityRole="header" style={{ marginBottom: 6 }}>Protect & register</T>
          <T style={{ marginBottom: 14 }}>Prove what you wrote and when, and keep the papers with the film. Each one files itself in the Chain of Title.</T><ErrorNote error={a.error} />
          {STEPS.map(([id, name], i) => {
            const [said, done] = standsAt(id, d); const isOpen = open === id; const Step = Body[id]; const isNext = id === next;
            return (
              <View key={id} style={{ flexDirection: 'row', gap: 14 }}>
                <View style={{ alignItems: 'center' }}>
                  <View style={[s.num, isOpen && { borderColor: c.gold }, done && { backgroundColor: c.ok, borderColor: c.ok }]}>{done ? <Icon name="done" size={17} color="#0b1f13" /> : <Text style={[s.numText, isOpen && { color: c.gold }]}>{i + 1}</Text>}</View>
                  {i < STEPS.length - 1 && <View style={{ flex: 1, width: 2, backgroundColor: done ? c.ok : c.line }} />}
                </View>
                <View style={{ flex: 1, minWidth: 0, paddingBottom: 20 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Step ${i + 1}, ${name}, ${said}`} accessibilityState={{ expanded: isOpen }} aria-expanded={isOpen} onPress={() => setPicked(isOpen ? '' : id)} style={s.head}>
                    <T kind="h2" style={{ fontSize: 18, flexShrink: 1 }}>{name}</T><Text style={[s.said, isNext && { color: c.gold, fontFamily: f.bold }]}>{isNext && !done ? `Next${said === 'Not yet' || said === PLACES.none ? '' : `, ${said.toLowerCase()}`}` : said}</Text>
                  </Pressable>
                  {isOpen && <View style={{ gap: 14, paddingTop: 6 }}><Step {...p} /></View>}
                </View>
              </View>
            );
          })}
        </View>
        <View style={[{ gap: 18, maxWidth: 520 }, wide && { width: 250 }]}>
          <View style={{ gap: 5 }}><T kind="strong">What the certificate can do</T><T kind="small">It shows that your exact file existed on that day, and who registered it. {DOESNT}</T></View>
          <View style={{ gap: 5 }}><T kind="strong">What leaves the app</T><T kind="small">For the time stamp, only a scrambled number worked out from the file. Never the script, its title or your name.</T></View>
          <CheckFile d={d} />
          <T kind="small">The copyright steps were read on copyright.gov on {day(CHECKED)} and can change. This isn't legal advice, so ask your lawyer when you're unsure.</T>
        </View>
      </View>
    </View>
  );
}

const Box = ({ children, gold }) => <View style={[s.box, gold && { borderColor: c.gold, backgroundColor: c.goldWash }]}>{children}</View>;
const Row = ({ children }) => <View style={s.row}>{children}</View>;
async function readPicked() { const file = await pickScript(); if (!file) return null; const bytes = new Uint8Array(await file.arrayBuffer()); if (!bytes.length) throw new Error('That file is empty.'); return { name: file.name, size: bytes.length, fingerprint: fingerprintOf(bytes) }; }

// --- 1. the table read ------------------------------------------------------------------------------------------------------------
function Reads({ d, at, a, act }) {
  const [now, set] = useState(null); const put1 = (more) => set({ ...now, ...more }); const url = `${at}/table-reads`;
  const save = async () => { if (await act(() => (now.id ? put(`${url}/${now.id}`, now) : post(url, now)))) set(null); };
  return (
    <>
      <T>Get people around a table and hear it out loud. You can do this before you lock the script or after, and as often as you like.</T>
      {!now && d.reads.map((r) => (
        <Box key={r.id}><T kind="strong">{day(r.heldOn)}{r.place ? `, ${r.place}` : ''}</T>{r.readers ? <T kind="small">Reading: {r.readers}</T> : null}{r.notes ? <T>{r.notes}</T> : null}
          {d.canEdit && <Row><Btn small onPress={() => set(r)}>Change</Btn><Btn small quiet disabled={a.busy} onPress={() => act(() => del(`${url}/${r.id}`))}>Delete</Btn></Row>}</Box>
      ))}
      {now ? (
        <Box><DayField label="Day" value={now.heldOn} onChange={(heldOn) => put1({ heldOn })} style={{ marginTop: 0 }} />
          <Field label="Where" value={now.place} maxLength={200} onChangeText={(place) => put1({ place })} placeholder="The studio, or a video call" /><Field label="Who's reading" value={now.readers} maxLength={600} onChangeText={(readers) => put1({ readers })} placeholder="Names, and who they read" />
          <Field label="What you heard" multiline value={now.notes} maxLength={6000} onChangeText={(notes) => put1({ notes })} placeholder="Lines that landed, scenes that dragged" /><Row><Btn main disabled={a.busy} onPress={save}>Save</Btn><Btn quiet onPress={() => set(null)}>Cancel</Btn></Row></Box>
      ) : d.canEdit && <Btn onPress={() => set({ heldOn: todayIs(), place: '', readers: '', notes: '' })}>{d.reads.length ? 'Add another table read' : 'Add a table read'}</Btn>}
    </>
  );
}

// --- 2. the ifc script registry ---------------------------------------------------------------------------------------------------
function Register({ d, at, a, act, show }) {
  const router = useRouter(); const page = at.replace('/api/projects/', '/project/');
  const [now, set] = useState(null); const [sure, setSure] = useState(false); const start = (v) => { set(v); setSure(false); }; const put1 = (more) => set({ ...now, ...more });
  const send = async () => { if (await act(() => post(now.docId ? `${at}/registry` : `${at}/registry/outside`, { ...now, sure }))) start(null); };
  const outside = () => a.run(async () => { const file = await readPicked(); if (file) start({ title: file.name.replace(/\.[^.]+$/, ''), writers: '', fileName: file.name, size: file.size, fingerprint: file.fingerprint }); });
  const left = d.scripts.filter((y) => !hasDraft(d, y));
  return (
    <>
      <T>The {REGISTRY} gives this draft a dated certificate with its own number. When you finish a new color draft, register that one too.</T>
      {d.registrations.map((r) => <One key={r.id} r={r} {...{ d, a, act, show }} />)}
      {now ? (
        <Box gold><T kind="h2">{now.docId ? `Register "${now.title}"` : 'Register a script from outside the app'}</T>
          {now.docId ? now.draft ? <T kind="small">The {now.draft} draft, exactly as it is now.</T> : <T kind="small">Exactly as it is now.</T> : <T kind="small">{now.fileName}. The file stays on your phone or computer. Only its fingerprint, name and size go in the registry.</T>}
          {!now.docId && <Field label="Title" value={now.title} maxLength={200} onChangeText={(title) => put1({ title })} style={{ marginTop: 0 }} />}
          <Field label="Written by" value={now.writers} maxLength={200} onChangeText={(writers) => put1({ writers })} placeholder="Full names, as they should read" style={{ marginTop: 0 }} />
          <Check label={SURE} on={sure} onChange={setSure} />
          {!now.docId && <T kind="small">Registering a script written outside the app costs extra. Paying isn't set up here yet, so this one waits until that's settled.</T>}
          <Row><Btn main disabled={a.busy || !sure || now.writers.trim().length < 2} onPress={send}>{a.busy ? 'Registering' : now.docId ? 'Register it' : 'Ask to register it'}</Btn><Btn quiet disabled={a.busy} onPress={() => start(null)}>Cancel</Btn></Row></Box>
      ) : (
        <>
          {left.map((y) => (
            <Box key={y.id}><View style={s.between}><T kind="strong" style={{ flexShrink: 1 }}>{y.title}</T><T kind="small">{y.draft ? `${y.draft} draft` : d.lockOn ? 'Not locked yet' : ''}</T></View>
              {y.why ? <><T kind="small">{y.why}</T><Btn small quiet onPress={() => router.push(`${page}/editor?doc=${y.id}`)}>Open the script</Btn></> : <Btn main={!doneOnes(d).some((r) => r.docId === y.id)} small onPress={() => start({ docId: y.id, title: y.title, draft: y.draft, writers: y.writer })}>Register this draft</Btn>}</Box>
          ))}
          {!d.scripts.length && <T kind="small">There's no script in this project's Script Editor yet.</T>}
          {d.canEdit && <View style={{ gap: 6 }}><T kind="small">Wrote it somewhere else?</T><Btn small disabled={a.busy} onPress={outside}>Pick the file</Btn></View>}
        </>
      )}
    </>
  );
}
function One({ r, d, a, act, show }) {
  const [said, say] = useState(''); const [sure, setSure] = useState(false);
  if (r.status === 'waiting') {
    return (
      <Box><T kind="strong">{r.title}</T><T kind="small">By {r.writers}. Written outside the app, so it's waiting to be paid for. Its place in line is kept from {day(r.askedAt.slice(0, 10))}.</T>
        <Row>{d.canSettle && <Btn small disabled={a.busy} onPress={() => act(() => post(`/api/registrations/${r.id}/paid`))}>It's paid for</Btn>}{(r.mine || d.canSettle) && (sure ? <><T kind="small">Take it back?</T><Btn small disabled={a.busy} onPress={() => act(() => del(`/api/registrations/${r.id}`))}>Yes</Btn><Btn small quiet onPress={() => setSure(false)}>No</Btn></> : <Btn small quiet onPress={() => setSure(true)}>Take it back</Btn>)}</Row></Box>
    );
  }
  const save = () => (PREVIEW ? say(NOT_HERE) : a.run(async () => say(await saveFile(r.fileName, await getOwnBytes(`/api/registrations/${r.id}/file`), 'text/plain'))));
  return (
    <Box><View style={s.between}><Text style={s.number}>{r.number}</Text><T kind="small">{moment(r.registeredAt)}</T></View>
      <T>{r.title}{r.draft ? `, ${r.draft} draft` : ''}. By {r.writers}.</T>
      <Row><Btn small onPress={() => show(r.id)}>Open the certificate</Btn>{r.source === 'app' && <Btn small quiet disabled={a.busy} onPress={save}>Save the file</Btn>}</Row>
      {r.source === 'app' ? <T kind="small">Keep this file as it is. It's the one the certificate is about.</T> : <T kind="small">Keep {r.fileName} as it is. It's the one the certificate is about.</T>}
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}</Box>
  );
}
function Certificate({ r, onBack }) {
  const a = useAction(); const [said, say] = useState(''); if (!r.id) return <Btn onPress={onBack}>Back</Btn>; const blocks = certificateBlocks(r);
  const print = () => (PREVIEW ? say('In the real app, this opens the print window, where you can also save a PDF.') : a.run(() => printPage(pageHtml(certificateTitle(r), blocks))));
  return (
    <View style={{ gap: 14, maxWidth: 820 }}>
      <View style={s.between}><Btn small quiet onPress={onBack}>Back to the steps</Btn><Btn small main onPress={print}>Print or save as PDF</Btn></View>
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}<ErrorNote error={a.error} /><Paper label={`Certificate ${r.number}`} blocks={blocks} />
    </View>
  );
}

// --- 3. the time stamp ------------------------------------------------------------------------------------------------------------
function Stamps({ d, a, act }) {
  const [said, say] = useState(''); const list = doneOnes(d); const save = (r) => (PREVIEW ? say(NOT_HERE) : a.run(async () => say(await saveFile(`${r.fileName}.ots`, await getOwnBytes(`/api/registrations/${r.id}/proof`), 'application/octet-stream'))));
  return (
    <>
      <T>A second proof that doesn't depend on us. The day goes into Bitcoin's public record through <A href="https://opentimestamps.org">OpenTimestamps</A>, and it starts by itself when you register. You don't need an account or any Bitcoin.</T>
      {!list.length && <T kind="small">There's nothing to stamp yet.</T>}
      {list.map((r) => (
        <Box key={r.id}><View style={s.between}><T kind="strong">{r.number}</T><Text style={[s.said, r.stamp === 'done' && { color: c.ok }]}>{STAMPS[r.stamp][0]}</Text></View>
          <T kind="small">{r.stamp === 'done' ? `${stampLine(r)} ${STAMPS.done[1]}` : STAMPS[r.stamp][1]}</T>
          <Row>{r.stamp !== 'none' && <Btn small disabled={a.busy} onPress={() => save(r)}>Save the proof file</Btn>}{r.stamp !== 'done' && <Btn small quiet disabled={a.busy} onPress={() => act(() => post(`/api/registrations/${r.id}/stamp`))}>{r.stamp === 'none' ? 'Try now' : 'Look now'}</Btn>}</Row></Box>
      ))}
      {said ? <T kind="small" accessibilityLiveRegion="polite">{said}</T> : null}
      {list.some((r) => r.stamp !== 'none') && <T kind="small">Keep the proof file beside the registered file. With both, anyone can check the day at opentimestamps.org, even if this app is gone.</T>}
    </>
  );
}

// --- 4. the US Copyright Office ---------------------------------------------------------------------------------------------------
function Copyright({ d, at, a, act }) {
  const now = { ...NO_COPYRIGHT, ...d.copyright }; const [v, setV] = useState(now); const form = formOf(now); const off = !d.canEdit || a.busy; const save = (b) => act(() => put(`${at}/copyright`, b));
  const place = (status) => { const n = { ...v, status, appliedOn: v.appliedOn || (status === 'none' ? null : todayIs()), registeredOn: v.registeredOn || (status === 'registered' ? todayIs() : null) }; setV(n); if (status !== 'registered' || n.regNumber) save(n); };
  const put1 = (more) => { const n = { ...v, ...more }; setV(n); return n; };
  return (
    <>
      <T>{WHY}</T>
      <View style={{ gap: 12 }}>
        <T kind="strong">Four questions pick the right form</T>
        {QUESTIONS.map(([k, q, more]) => (
          <View key={k} style={{ gap: 6 }}><T>{q}</T><View style={{ width: 170 }} pointerEvents={off ? 'none' : 'auto'}><Choice label={q} options={[['yes', 'Yes'], ['no', 'No']]} value={now.answers[k]} onChange={(y) => save({ answers: { [k]: y } })} /></View>{now.answers[k] === 'no' && <T kind="small">{more}</T>}</View>
        ))}
      </View>
      {form && <Box gold><T kind="strong">{form.name}</T><T>{form.why}</T>
        {now.answers.human === 'no' && <T kind="small">On the form, describe what a person wrote under "Author Created", and name the AI's lines under "Material Excluded". The Office explains it in <A href={COPYRIGHT.ai}>its AI guidance</A>.</T>}</Box>}
      {form && (
        <View style={{ gap: 12 }}>
          <T kind="strong">What to do on their site</T>
          {FORM.map(([t, more], i) => <View key={t} style={{ flexDirection: 'row', gap: 10 }}><Text style={s.count}>{i + 1}</Text><View style={{ flex: 1 }}><T kind="strong">{t}</T><T kind="small">{more}</T></View></View>)}
          <T><A href={COPYRIGHT.home}>Open the Copyright Office's page for scripts</A>. See <A href={COPYRIGHT.fees}>what it costs today</A>, or <A href={COPYRIGHT.help}>their own help</A>.</T>
          <T kind="small">You sign and pay there yourself. The app never files it for you.</T>
        </View>
      )}
      <Box><T kind="strong">Where it stands</T>
        <Pick label="Your registration" value={v.status} disabled={off} options={Object.entries(PLACES)} onChange={place} style={{ marginTop: 0 }} />
        {v.status !== 'none' && <View style={s.two}><DayField label="Day you sent it" value={v.appliedOn ?? ''} disabled={off} onChange={(appliedOn) => { const n = put1({ appliedOn }); if (n.status !== 'registered' || n.regNumber) save(n); }} style={s.half} /><Field label="Case number" value={v.caseNumber} editable={d.canEdit} maxLength={40} onChangeText={(caseNumber) => put1({ caseNumber })} onBlur={() => v.caseNumber !== now.caseNumber && (v.status !== 'registered' || v.regNumber) && save(v)} style={s.half} /></View>}
        {v.status === 'registered' && <View style={s.two}><DayField label="Day on the certificate" value={v.registeredOn ?? ''} disabled={off} onChange={(registeredOn) => { const n = put1({ registeredOn }); if (n.regNumber) save(n); }} style={s.half} /><Field label="Registration number" value={v.regNumber} editable={d.canEdit} maxLength={40} placeholder="Starts with PAu or PA" onChangeText={(regNumber) => put1({ regNumber })} onBlur={() => v.regNumber.trim() && v.regNumber !== now.regNumber && save(v)} style={s.half} /></View>}
        {v.status === 'registered' && now.status !== 'registered' && <T kind="small">Put in the registration number to keep this.</T>}</Box>
    </>
  );
}

/** Works out a file's fingerprint here and says whether it's one that was registered. */
function CheckFile({ d }) {
  const a = useAction(); const [got, set] = useState(null);
  return (
    <View style={{ gap: 6 }}><T kind="strong">Check a file</T><T kind="small">See if a file is the exact one that was registered. It's read on your own device and sent nowhere.</T><Btn small disabled={a.busy} onPress={() => a.run(async () => { const file = await readPicked(); if (file) set({ ...file, ...matchFor(file.fingerprint, d) }); })}>Pick a file</Btn>
      {got && <View accessibilityLiveRegion="polite" style={{ gap: 4 }}><T color={got.found ? c.ok : c.fg}>{got.text}</T><T kind="small" selectable>{got.name}: {inGroups(got.fingerprint)}</T></View>}<ErrorNote error={a.error} /></View>
  );
}

const s = StyleSheet.create({
  box: { gap: 10, padding: 14, borderWidth: 1, borderColor: c.line, borderRadius: 6 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }, between: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'center' },
  two: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 10 }, half: { flexGrow: 1, flexBasis: 200, marginTop: 0 },
  num: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: c.line, alignItems: 'center', justifyContent: 'center', marginVertical: 6 }, numText: { fontFamily: f.display, fontSize: 15, color: c.muted },
  head: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', columnGap: 12 }, said: { fontFamily: f.mid, fontSize: 13, color: c.muted },
  number: { fontFamily: f.display, fontSize: 20, color: c.gold }, count: { width: 22, fontFamily: f.display, fontSize: 17, lineHeight: 21, color: c.gold },
});
