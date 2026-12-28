// What the story guide can say (module 'story_guide'), shared by the server, the app and the preview: the services someone can bring a
// key from, the methods it knows, the shape of a reply, and the checks that keep a reply to that shape whichever service wrote it.
export const SERVICES = [
  { id: 'claude', name: 'Claude', maker: 'Anthropic', keys: 'https://platform.claude.com/settings/keys' },
  { id: 'gemini', name: 'Gemini', maker: 'Google', keys: 'https://aistudio.google.com/apikey' },
  { id: 'openai', name: 'OpenAI', maker: 'OpenAI', keys: 'https://platform.openai.com/api-keys' },
];
export const serviceOf = (id) => SERVICES.find((s) => s.id === id) ?? null;
/** Which service a key looks like it came from, or null when it doesn't say. Only used to catch one pasted in the wrong place. */
export const looksLike = (key) => (/^sk-ant-/.test(key) ? 'claude' : /^AIza/.test(key) ? 'gemini' : /^sk-/.test(key) ? 'openai' : null);

/** The app names the method and its author itself, from here, so a credit is never left out or given to the wrong person. */
export const METHODS = {
  save_the_cat: 'Save the Cat, by Blake Snyder',
  nutshell: 'The Nutshell Technique, by Jill Chamberlain',
  heros_journey: 'The Hero\'s Journey, by Joseph Campbell',
  story_circle: 'The Story Circle, by Dan Harmon',
  want_need: 'Want versus need, a screenwriting staple',
  eight_sequences: 'The eight sequences, taught by Frank Daniel',
  kishotenketsu: 'Kishōtenketsu, a four-part shape from East Asia',
  three_acts: 'The three acts, by Syd Field in Screenplay',
  anatomy: 'The Anatomy of Story, by John Truby',
  mckee: 'Story, by Robert McKee',
};
export const PARTS = { working: 'What\'s working', strengths: 'Strengths', weaknesses: 'Weaknesses', needs_work: 'What needs work', fixes: 'How to strengthen it', hard_to_get: 'Hard to get, and what could stand in' };
export const PLACES = { idea: 'your idea', genre: 'the genre', angle: 'the version you\'re telling', logline: 'the logline', premise: 'the premise', beat: 'the beats' };

const str = { type: 'string' }; const method = { type: 'string', enum: [...Object.keys(METHODS), 'none'] };
const list = (items) => ({ type: 'array', items }); const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
/** Every part is always there, empty when it isn't needed, because that is the one shape all three services accept. */
export const REPLY = obj({
  methods: { ...list(method), description: 'The methods this reply uses, the main one first. Empty when it uses none.' },
  explain: { ...str, description: 'Comes before the question: what the method says, in plain words, shown on the writer\'s own story.' },
  choices: { ...list(obj({ title: str, method, why: str })), description: 'Two or three ways to tell this story, only when offering ways to choose from. Otherwise empty.' },
  report: { ...list(obj({ part: { type: 'string', enum: Object.keys(PARTS) }, points: list(str) })), description: 'Notes on a script or a finished shape, only when asked for them. Otherwise empty.' },
  suggestions: { ...list(obj({ goes: { type: 'string', enum: Object.keys(PLACES) }, text: str })), description: 'Words the writer could put on the page. They press Keep it or leave it out. Often empty.' },
  question: { ...str, description: 'One question at most, or empty.' },
});

const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const rows = (v, max) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object').slice(0, max);
/** A reply the app can show, or null when there's nothing in it. Anything that isn't part of the shape is dropped. */
export function cleanReply(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = {
    methods: [...new Set((Array.isArray(raw.methods) ? raw.methods : []).filter((m) => Object.hasOwn(METHODS, m)))].slice(0, 3), explain: text(raw.explain, 4000),
    choices: rows(raw.choices, 3).map((x) => ({ title: text(x.title, 120), method: Object.hasOwn(METHODS, x.method) ? x.method : '', why: text(x.why, 800) })).filter((x) => x.title),
    report: rows(raw.report, 6).filter((x) => Object.hasOwn(PARTS, x.part)).map((x) => ({ part: x.part, points: (Array.isArray(x.points) ? x.points : []).map((p) => text(p, 1200)).filter(Boolean).slice(0, 12) })).filter((x) => x.points.length),
    suggestions: rows(raw.suggestions, 6).map((x) => ({ goes: Object.hasOwn(PLACES, x.goes) ? x.goes : 'idea', text: text(x.text, 2000) })).filter((x) => x.text),
    question: text(raw.question, 600),
  };
  return r.explain || r.question || r.choices.length || r.report.length || r.suggestions.length ? r : null;
}
/** The reply out of whatever text came back. A service that wraps its answer in a code block is still read. */
export function readReply(said) {
  const s = String(said ?? ''); const a = s.indexOf('{'); const b = s.lastIndexOf('}'); if (a < 0 || b < a) return null;
  try { return cleanReply(JSON.parse(s.slice(a, b + 1))); } catch { return null; }
}

/** The reminder, said by the app itself so no service can forget it: with the first answer, then every fifth. */
export const YOURS = 'This is your idea. I\'m just helping you develop it.';
export const remindAt = (turn) => turn % 5 === 0;

/** Ways in, so nobody faces an empty box. Each is only words put in for them, sent like anything they type. */
export function openers({ script, place }) {
  if (script) return ['Suggest a logline for this script', 'Tell me what\'s working and what needs work', 'What would be hard to get for this shoot?'];
  if (place === 'plan') return ['Which ways could this story be told?', 'Help me find the logline', 'Look at my beats with me'];
  return ['Read my idea and tell me what kind of story it could be', 'Which ways could this story be told?', 'Help me find what\'s missing'];
}

const KEEP = 40;
/** The conversation as it's sent each time: the last forty turns, theirs always first. Nothing about it is kept on the server. */
export function cleanTalk(raw) {
  const out = [];
  for (const m of (Array.isArray(raw) ? raw : []).slice(-KEEP)) {
    if (m?.me) { const t = text(m.text, 4000); if (t) out.push({ me: true, text: t }); continue; }
    const reply = cleanReply(m); if (reply) out.push({ me: false, reply, decided: reply.suggestions.map((_, i) => (['kept', 'left'].includes(m.decided?.[i]) ? m.decided[i] : '')) });
  }
  while (out.length && !out[0].me) out.shift();
  return out;
}
