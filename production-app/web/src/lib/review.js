// Reviewing and locking a script (module 'review_lock'), shared by the server, the app and the preview: what a review holds, how the
// score is worked out, and who may lock. The AI scores four parts and says why; the app does the sum and picks the word, so the same
// four numbers always come to the same answer whichever service wrote them.
import { METHODS } from './guide.js';

export const SCORED = { story: 'Story', characters: 'Characters', dialogue: 'Dialogue', pacing: 'Pacing' };
/** The five parts of the report, in the order they're read. */
export const NOTES = { working: 'What\'s working', strengths: 'Strengths', weaknesses: 'Weaknesses', needs_work: 'What needs work', fixes: 'How to strengthen it' };
/** The three words a script reader uses, with what each one means here. The first whose `from` the score reaches is the one. */
export const VERDICTS = [
  { id: 'recommend', from: 80, name: 'Recommend', means: 'Ready for others to read.' },
  { id: 'consider', from: 60, name: 'Consider', means: 'It holds up, and the notes would lift it.' },
  { id: 'pass', from: 0, name: 'Pass', means: 'A reader\'s word for not yet. Start with what needs work.' },
];
export const FITS = { yes: 'It fits your story path', partly: 'It partly fits your story path', no: 'It pulls away from your story path' };
const whole = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null; };
export const totalOf = (scores) => Math.round(Object.keys(SCORED).reduce((sum, k) => sum + scores[k].score, 0) / Object.keys(SCORED).length);
export const verdictOf = (score) => VERDICTS.find((v) => score >= v.from);

const str = { type: 'string' }; const list = (items) => ({ type: 'array', items }); const obj = (properties, more = {}) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false, ...more });
const scene = { ...str, description: 'The scene\'s number exactly as the script shows it, or empty when the note is about the whole script.' };
const part = obj({ score: { type: 'integer', description: 'From 0 to 100.' }, why: { ...str, description: 'One or two sentences on why, naming scenes.' } });
const trope = obj({ scene, trope: { ...str, description: 'The familiar thing, in a few words.' }, yours: { ...str, description: 'One way to make it this writer\'s own, using what is already in their story.' } });
/** Every part is always there, empty when it isn't needed, because that is the one shape all three services accept. */
export const REVIEW = obj({
  method: { type: 'string', enum: Object.keys(METHODS), description: 'The method this review judges by.' },
  sum: { ...str, description: 'Two or three sentences: what this script is, and the one thing that would lift it most.' },
  scores: obj(Object.fromEntries(Object.keys(SCORED).map((k) => [k, part]))),
  since: { ...str, description: 'What changed since the last review, better or worse. Empty when there was none.' },
  notes: list(obj({ part: { type: 'string', enum: Object.keys(NOTES) }, points: list(obj({ scene, text: str })) })),
  tropes: { ...list(trope), description: 'Tropes and clichés, only real ones. Often empty.' },
});
export const SCENE_CHECK = obj({
  fits: { type: 'string', enum: Object.keys(FITS) }, story: { ...str, description: 'The name of the story this scene serves, as the writer calls it, or empty.' },
  beat: { ...str, description: 'The beat it does the work of, in a few words, or empty.' }, why: { ...str, description: 'Two or three sentences on why, from what is on the page.' },
  fixes: { ...list(str), description: 'Up to three ways to bring it closer. Empty when it fits.' }, tropes: list(obj({ trope: trope.properties.trope, yours: trope.properties.yours })),
});

const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const rows = (v, max) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object').slice(0, max);
const plainNumber = (v) => text(v, 24).replace(/^scene\s*/i, '').replace(/\.$/, '').toUpperCase();
/** A review the app can show, or null when a score is missing. A scene that isn't in the script loses its number, not its note. */
export function cleanReview(raw, numbers = []) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw.scores || typeof raw.scores !== 'object') return null;
  const real = new Set(numbers.map((n) => String(n).toUpperCase())); const at = (v) => { const n = plainNumber(v); return real.has(n) ? n : ''; }; const scores = {};
  for (const k of Object.keys(SCORED)) { const score = raw.scores[k] && raw.scores[k].score !== null && raw.scores[k].score !== '' ? whole(raw.scores[k].score) : null; if (score === null) return null; scores[k] = { score, why: text(raw.scores[k].why, 1200) }; }
  const notes = Object.keys(NOTES).map((k) => ({ part: k, points: rows(raw.notes, 20).filter((n) => n.part === k).flatMap((n) => rows(n.points, 12)).map((p) => ({ scene: at(p.scene), text: text(p.text, 1200) })).filter((p) => p.text).slice(0, 12) })).filter((n) => n.points.length);
  const out = { method: Object.hasOwn(METHODS, raw.method) ? raw.method : '', sum: text(raw.sum, 1500), scores, since: text(raw.since, 1500), notes, tropes: rows(raw.tropes, 12).map((t) => ({ scene: at(t.scene), trope: text(t.trope, 300), yours: text(t.yours, 1200) })).filter((t) => t.trope) };
  return out.sum || notes.length ? out : null;
}
export function cleanCheck(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(FITS, raw.fits) || !text(raw.why, 1500)) return null;
  return { fits: raw.fits, story: text(raw.story, 120), beat: text(raw.beat, 300), why: text(raw.why, 1500), fixes: (Array.isArray(raw.fixes) ? raw.fixes : []).map((x) => text(x, 800)).filter(Boolean).slice(0, 3), tropes: rows(raw.tropes, 3).map((t) => ({ trope: text(t.trope, 300), yours: text(t.yours, 1200) })).filter((t) => t.trope) };
}
/** The JSON out of whatever text came back, put through `clean`. A service that wraps its answer in a code block is still read. */
export function readJsonAnswer(said, clean) {
  const s = String(said ?? ''); const a = s.indexOf('{'); const b = s.lastIndexOf('}'); if (a < 0 || b < a) return null;
  try { return clean(JSON.parse(s.slice(a, b + 1))); } catch { return null; }
}

// --- the lock ----------------------------------------------------------------------------------------------------------------
/** Locked with no round of colored pages open: nobody can change a word until one is started. */
export const isShut = (meta) => Boolean(meta?.lockedAt) && !meta.revision?.active;
export const SHUT = 'This script is locked. Start a round of colored pages to change it.';
