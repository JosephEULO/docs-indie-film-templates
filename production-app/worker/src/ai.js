// Asking one of the three AI services for an answer, on the account of whoever is asking. Plain web requests, one small function each, so
// nothing else in the app knows which service it is. The three were written from the services' own pages, read Dec 27, 2026, and tried
// here only against stand-in answers: nobody's key was used to build this.
//   Claude: Messages API, version 2026-10-21      platform.claude.com/docs
//   OpenAI: Responses API                         developers.openai.com/api/docs
//   Gemini: generateContent                       ai.google.dev/gemini-api/docs
// A service's own error text never leaves this file, because it can repeat part of a key.
import { HttpError } from './lib.js';
import { serviceOf } from '../../web/src/lib/guide.js';

/** The model each service answers with. A newer one only has to be changed here. */
export const MODELS = { claude: 'claude-opus-5-6', openai: 'gpt-6.2-sol', gemini: 'gemini-3.8-flash' };
const WAIT_MS = 150e3;
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models';

const headersFor = {
  claude: (key) => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21' }),
  openai: (key) => ({ Authorization: `Bearer ${key}` }),
  gemini: (key) => ({ 'x-goog-api-key': key }),
};
async function call(service, key, url, body, headers = {}, wait = WAIT_MS) {
  let res;
  try {
    res = await fetch(url, { method: body ? 'POST' : 'GET', headers: { ...headersFor[service](key), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(wait) });
  } catch { throw problem(service, 'down'); }
  const said = await res.text().catch(() => ''); let data = null; try { data = JSON.parse(said); } catch { /* not an answer we can read */ }
  if (!res.ok) throw problem(service, why(service, res.status, data));
  if (!data) throw problem(service, 'down');
  return data;
}

/** What went wrong, in one word: key, credit, rights, limit, model, down or odd. */
function why(service, status, data) {
  const e = data?.error ?? {}; const words = `${e.code ?? ''} ${e.type ?? ''} ${e.status ?? ''} ${e.message ?? ''} ${JSON.stringify(e.details ?? '')}`;
  if (status === 401 || (service === 'gemini' && status === 400 && /API_KEY_INVALID|API key/i.test(words))) return 'key';
  if (status === 402 || (status === 429 && /credit_balance_exhausted|insufficient_quota|spend_limit_exceeded/.test(words)) || (status === 400 && /credit balance/i.test(words))) return 'credit';
  if (status === 403) return 'rights';
  if (status === 429) return 'limit';
  if (status === 404) return 'model';
  return status >= 500 ? 'down' : 'odd';
}
// 401 would sign the person out of this app, so a refused key answers with another number.
const SAY = {
  key: (n) => [422, `${n} didn't accept your key. Add it again, or make a new one.`],
  credit: (n) => [402, `Your ${n} account has run out of credit. Add some on ${n}'s own site, then ask again.`],
  rights: (n) => [422, `${n} won't let this key answer. Check what the key is allowed to do on ${n}'s own site.`],
  limit: (n) => [429, `Your ${n} account has reached its limit for now. Wait a little and ask again.`],
  model: (n) => [422, `Your ${n} account can't use the model the guide needs.`],
  down: (n) => [503, `${n} isn't answering right now. Your words are still here, so try again in a moment.`],
  odd: (n) => [502, `${n} couldn't read that. Try asking another way.`],
  refused: (n) => [422, `${n} wouldn't answer that one. Try asking another way.`],
  long: (n) => [422, `${n} ran out of room before it finished. Ask about a smaller part.`],
  muddled: (n) => [502, `${n}'s answer came back muddled. Ask again.`],
};
export function problem(service, what) { const [status, words] = SAY[what](serviceOf(service).name); return Object.assign(new HttpError(status, `ai_${what}`, words), { ai: what }); }

/** Asks the service whether the key is a real one, without asking it to write anything, so it costs nothing. */
export async function tryKey(service, key) {
  const at = { claude: 'https://api.anthropic.com/v1/models?limit=1', openai: 'https://api.openai.com/v1/models', gemini: `${GEMINI}?pageSize=1` }[service];
  try { await call(service, key, at); return ''; } catch (e) { return e.ai ?? 'down'; }
}

const ASK = {
  async claude({ key, rules, about, talk, shape, room = 16000, wait }) {
    const d = await call('claude', key, 'https://api.anthropic.com/v1/messages', {
      model: MODELS.claude, max_tokens: room, cache_control: { type: 'ephemeral' }, fallbacks: 'default',
      system: [{ type: 'text', text: rules }, { type: 'text', text: about }], messages: talk.map((m) => ({ role: m.me ? 'user' : 'assistant', content: m.text })),
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: shape } },
    }, { 'anthropic-beta': 'server-side-fallback-2026-07-01' }, wait);
    if (d.stop_reason === 'refusal') throw problem('claude', 'refused');
    if (d.stop_reason === 'max_tokens') throw problem('claude', 'long');
    if (d.stop_reason !== 'end_turn') return '';   // it couldn't keep to the shape: what's there isn't used
    return (Array.isArray(d.content) ? d.content : []).filter((c) => c.type === 'text').at(-1)?.text ?? '';
  },
  async openai({ key, rules, about, talk, shape, room = 16000, wait }) {
    const d = await call('openai', key, 'https://api.openai.com/v1/responses', {
      model: MODELS.openai, store: false, max_output_tokens: room + 9000, reasoning: { effort: 'medium' }, instructions: `${rules}\n\n${about}`,
      input: talk.map((m) => ({ role: m.me ? 'user' : 'assistant', content: m.text })), text: { format: { type: 'json_schema', name: 'guide_reply', schema: shape, strict: true } },
    }, {}, wait);
    const parts = (Array.isArray(d.output) ? d.output : []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
    if (parts.some((p) => p.type === 'refusal') || d.incomplete_details?.reason === 'content_filter') throw problem('openai', 'refused');
    if (d.status === 'incomplete') throw problem('openai', 'long');
    return parts.filter((p) => p.type === 'output_text').map((p) => p.text).join('');
  },
  async gemini({ key, rules, about, talk, shape, room = 16000, wait }) {
    const ask = (format) => call('gemini', key, `${GEMINI}/${MODELS.gemini}:generateContent`, {
      systemInstruction: { parts: [{ text: rules }, { text: about }] }, contents: talk.map((m) => ({ role: m.me ? 'user' : 'model', parts: [{ text: m.text }] })),
      generationConfig: { maxOutputTokens: room + 9000, thinkingConfig: { thinkingLevel: 'medium' }, ...format },
    }, {}, wait);
    // Google's pages show two ways to ask for a shape, the newer one first here. A request turned down for how it's written isn't charged.
    let d; try { d = await ask({ responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: shape } } }); } catch (e) { if (e.ai !== 'odd') throw e; d = await ask({ responseMimeType: 'application/json', responseJsonSchema: shape }); }
    const one = d.candidates?.[0]; if (d.promptFeedback?.blockReason || !one) throw problem('gemini', 'refused');
    if (one.finishReason === 'MAX_TOKENS') throw problem('gemini', 'long');
    if (['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(one.finishReason)) throw problem('gemini', 'refused');
    return (one.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  },
};
/** `talk` is [{ me, text }], theirs first and last. Answers with the text that came back, which should be JSON in `shape`. `room` is how
 *  much it may write and `wait` how long to give it, for a whole script. */
export const askAi = (service, o) => ASK[service](o);
