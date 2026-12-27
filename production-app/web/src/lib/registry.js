// Protecting a script (module 'script_registry'), shared by the server, the app and the preview: the registration number, what the
// certificate can and can't say, and the walk through the US Copyright Office's own form. What the Copyright Office asks for was read on
// copyright.gov on the day below. The fee isn't written here, because it changes: the app opens the Office's own fee page instead.
export const CHECKED = '2026-12-27';
export const REGISTRY = 'ifc script registry';
/** IFC-2026-00042. The number never repeats and never changes. The year is the one it was registered in. */
export const numberOf = (n, at) => `IFC-${String(at).slice(0, 4)}-${String(n).padStart(5, '0')}`;
export const isFingerprint = (v) => /^[0-9a-f]{64}$/.test(v ?? '');
/** Easier to read out and compare: eight groups of eight. */
export const inGroups = (v) => (v.match(/.{1,8}/g) ?? []).join(' ');

export const SAYS = 'It shows that this exact file existed on that day, and who registered it.';
export const DOESNT = 'It isn\'t a US copyright registration, and it doesn\'t decide who owns the script.';
export const SURE = 'I wrote this, or the writers named here asked me to register it.';

// Where the proof stands. The time stamp comes from OpenTimestamps: a scrambled form of the fingerprint is all that's sent, never the
// script, its title or a name, and Bitcoin's public record later shows the day.
export const STAMPS = {
  none: ['Not stamped yet', 'The app tries again by itself. You can also try now.'],
  sent: ['Stamp on its way', 'It usually takes a few hours to reach Bitcoin\'s public record. You don\'t have to do anything.'],
  done: ['Stamped', 'The proof is in Bitcoin\'s public record, so nobody has to take our word for the day.'],
};

export const COPYRIGHT = {
  home: 'https://www.copyright.gov/registration/performing-arts/', fees: 'https://www.copyright.gov/about/fees.html', help: 'https://www.copyright.gov/eco/faq.html', ai: 'https://www.copyright.gov/ai/ai_policy_guidance.pdf',
};
/** Every answer has to be yes for the short form, which the Office calls the Single Application. */
export const QUESTIONS = [
  ['one', 'Did one person write all of it?', 'Two writers, or a writer and a company, need the longer form.'],
  ['owns', 'Does that writer own it, in their own name?', 'If a company owns it, or it was written as part of a job, use the longer form.'],
  ['own', 'Is it the writer\'s own story from start to finish?', 'A script based on a book, an article or someone else\'s script needs the longer form.'],
  ['human', 'Did a person write every line that\'s in the script?', 'If AI wrote lines that are in it, the Office asks you to say so, and that takes the longer form. Ideas and notes you turned into your own words are yours.'],
];
/** Which of the Office's two forms fits, or null until every question has an answer. */
export function formFor(answers = {}) {
  const said = QUESTIONS.map(([k]) => answers[k]); if (said.some((v) => v !== 'yes' && v !== 'no')) return null;
  return said.every((v) => v === 'yes') ? { id: 'single', name: 'The Single Application', why: 'One writer, one work, all of it theirs. It\'s the shorter form and costs less.' } : { id: 'standard', name: 'The Standard Application', why: 'It has room for everything you just told us, which the short form doesn\'t.' };
}
export const STEPS = [
  ['Make an account on the Copyright Office\'s site', 'It\'s your own account, in your own name.'],
  ['Start a new claim and pick Work of the Performing Arts', 'That\'s where the Office puts scripts and screenplays.'],
  ['Fill in the form', 'The title, the year you finished it, and each writer\'s legal name. A script nobody has sold or given out in copies is unpublished.'],
  ['Pay the fee there', 'The Office takes cards. The fee isn\'t paid through this app and you don\'t get it back.'],
  ['Upload the script', 'Send the same file you registered here.'],
  ['Write down the case number', 'Your registration counts from the day they have the form, the fee and the script, even though the certificate comes later.'],
];
export const WHY = 'Your script is yours from the moment it\'s written down. In the US you need the Copyright Office\'s answer before you can sue over a copy, and registering early keeps more of your options open. The ifc registry doesn\'t replace that.';
export const PLACES = { none: 'Not started', applied: 'Sent, waiting for their answer', registered: 'Registered' };

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const dayIn = (v, what) => { if (!v) return null; if (!isDay(v)) throw new Error(`${what} isn't a day on the calendar.`); return v; };

/** What someone sent about the copyright form, cleaned, over what's already there. Throws the sentence to show them. */
export function cleanCopyright(b, cur) {
  const out = { ...cur, answers: { ...cur.answers } };
  if (b.answers) for (const [k] of QUESTIONS) if (['yes', 'no', ''].includes(b.answers[k])) out.answers[k] = b.answers[k];
  if (Object.hasOwn(PLACES, b.status ?? '-')) out.status = b.status;
  if ('appliedOn' in b) out.appliedOn = dayIn(b.appliedOn, 'The day you sent it');
  if ('caseNumber' in b) out.caseNumber = line(b.caseNumber, 40);
  if ('registeredOn' in b) out.registeredOn = dayIn(b.registeredOn, 'The day on the certificate');
  if ('regNumber' in b) out.regNumber = line(b.regNumber, 40);
  if (out.status === 'registered' && !out.regNumber) throw new Error('Put in the registration number from their certificate.');
  if (out.status === 'none') Object.assign(out, { appliedOn: null, caseNumber: '', registeredOn: null, regNumber: '' });
  return out;
}
export const NO_COPYRIGHT = { answers: {}, status: 'none', appliedOn: null, caseNumber: '', registeredOn: null, regNumber: '' };

/** A table read: the day, who reads, and what came out of it. */
export function cleanRead(b) {
  const heldOn = dayIn(b.heldOn, 'That'); if (!heldOn) throw new Error('Pick a day for the table read.');
  return { heldOn, place: line(b.place, 200), readers: line(b.readers, 600), notes: String(b.notes ?? '').trim().slice(0, 6000) };
}
/** Who wrote it, as it should stand on the certificate. */
export function cleanWriters(v) { const t = line(v, 200); if (t.length < 2) throw new Error('Put in who wrote it, the way it should read on the certificate.'); return t; }
