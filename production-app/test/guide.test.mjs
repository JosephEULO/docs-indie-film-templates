// The story guide on each person's own AI key. The three services are played by stand-ins here, answering in the shapes their own pages
// show, so this proves what the app sends and how it reads what comes back. It doesn't prove a real service answers. The keys are made up.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startWorker, seedProduction } from './harness.mjs';
import { METHODS, PARTS, REPLY, cleanReply, cleanTalk, looksLike, readReply, remindAt, YOURS } from '../web/src/lib/guide.js';
import { GUIDE_KNOWS } from '../worker/src/modules/guide.js';

const FAKE = { claude: `sk-ant-${'not-a-real-key-'.repeat(2)}AAAA`, gemini: `AIza${'not-a-real-key-'.repeat(2)}BBBB`, openai: `sk-${'not-a-real-key-'.repeat(2)}CCCC` };
const SAID = { methods: ['nutshell'], explain: 'Jill Chamberlain says the want comes with a catch.', choices: [], report: [], suggestions: [{ goes: 'logline', text: 'A captain can\'t stop her ferry.' }], question: 'What does she want?' };
const HOSTS = { 'api.anthropic.com': 'claude', 'api.openai.com': 'openai', 'generativelanguage.googleapis.com': 'gemini' };
const wrap = {
  claude: (t) => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: t }] }),
  openai: (t) => ({ status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: t }] }] }),
  gemini: (t) => ({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'thinking it over', thought: true }, { text: t }] } }] }),
};
let w, S; const seen = []; let act = null;   // `act` lets one test decide what the services say
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
async function services(req) {
  const u = new URL(req.url); const service = HOSTS[u.host]; if (!service) return undefined;
  const key = req.headers.get('x-api-key') || req.headers.get('x-goog-api-key') || (req.headers.get('authorization') || '').replace('Bearer ', '');
  const x = { service, key, method: req.method, path: u.pathname, headers: Object.fromEntries(req.headers), body: req.method === 'POST' ? JSON.parse(await req.text()) : null }; seen.push(x);
  const own = act?.(x); if (own) return own;
  if (req.method === 'GET') return reply(200, { data: [], models: [] });
  return reply(200, wrap[service](JSON.stringify(SAID)));
}
const on = async (m, enabled = true) => assert.equal((await w.call('PUT', `/api/admin/modules/${m}`, { enabled }, S.dana)).status, 200);
const add = (service, who = S.eli, key = FAKE[service]) => w.call('PUT', `/api/me/ai/${service}`, { key }, who);
const ask = (talk, who = S.eli, item = S.idea, more = {}) => w.call('POST', `/api/story/${item}/guide`, { talk: typeof talk === 'string' ? [{ me: true, text: talk }] : talk, ...more }, who);

before(async () => {
  w = await startWorker('guide', { outbound: services }); S = await seedProduction(w, { modules: ['story_dept', 'story_plan'] });
  S.eli = await w.emailSignIn('eli@example.com', 'Eli Park'); S.vic = await w.emailSignIn('vic@example.com', 'Vic Moreno'); S.kira = await w.community('tok-member-kira-000000000000');
  for (const [email, role] of [['eli@example.com', 'editor'], ['vic@example.com', 'viewer']]) await w.call('POST', `/api/studios/${S.studio}/team`, { email, role }, S.joey);
  S.idea = (await w.call('POST', `/api/studios/${S.studio}/story`, {}, S.eli)).data.id;
  await w.call('PATCH', `/api/story/${S.idea}`, { title: 'Night Ferry', body: 'A ferry that only runs at night.', baseVersion: 1 }, S.eli);
  S.script = (await w.call('POST', `/api/studios/${S.studio}/story`, { kind: 'script', filename: 'Ferry.fdx', format: 'fdx', pageCount: 2, scenes: [{ number: '1', heading: 'EXT. DOCK - NIGHT', body: 'EXT. DOCK - NIGHT\n\nA helicopter lands.' }] }, S.eli)).data.id;
});
after(async () => { await w?.dispose(); });

test('it is off until it is switched on, for keys as well as the chat', async () => {
  assert.equal((await w.call('GET', '/api/me/ai', undefined, S.eli)).data.code, 'module_off'); assert.equal((await add('claude')).data.code, 'module_off');
  assert.equal((await ask('hi')).data.code, 'module_off'); assert.equal((await w.call('GET', '/api/me', undefined, S.eli)).data.user.guideOn, false); assert.equal(seen.length, 0);
  await on('story_guide'); assert.equal((await w.call('GET', '/api/me', undefined, S.eli)).data.user.guideOn, true);
  assert.equal((await w.call('GET', '/api/me/ai')).status, 401); assert.deepEqual((await w.call('GET', '/api/me/ai', undefined, S.eli)).data, { keys: [] });
});

test('a key goes in sealed and never comes back out', async () => {
  const r = await add('claude'); assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.keys.map((k) => [k.service, k.last4, k.inUse, k.trouble]), [['claude', 'AAAA', true, '']]);
  assert.deepEqual([seen.at(-1).method, seen.at(-1).path, seen.at(-1).key], ['GET', '/v1/models', FAKE.claude]);   // checked without asking it to write anything
  const row = await w.db.prepare('select * from ai_keys').first(); assert.ok(row.sealed.length > 40); assert.ok(!JSON.stringify(row).includes('not-a-real-key'));
  const log = JSON.stringify((await w.db.prepare('select * from activity_log').all()).results); assert.ok(log.includes('ai_key_added')); assert.ok(!log.includes('AAAA'));
  for (const path of ['/api/me/ai', '/api/me', `/api/story/${S.idea}`]) assert.ok(!JSON.stringify((await w.call('GET', path, undefined, S.eli)).data).includes('not-a-real-key'), path);
  assert.deepEqual((await w.call('GET', `/api/story/${S.idea}`, undefined, S.eli)).data.guide, { on: true, connected: true, service: 'claude' });
  assert.deepEqual((await w.call('GET', `/api/story/${S.idea}/plan`, undefined, S.eli)).data.guide, { on: true, connected: true, service: 'claude' });
});

test('a key belongs to one person: not a teammate, not the studio\'s owner, not a Super Admin', async () => {
  for (const who of [S.joey, S.dana]) { assert.deepEqual((await w.call('GET', '/api/me/ai', undefined, who)).data.keys, []); assert.equal((await w.call('GET', `/api/story/${S.idea}`, undefined, who)).data.guide.connected, false); assert.equal((await ask('hi', who)).data.code, 'ai_no_key'); }
  // A sealed key copied onto someone else's row doesn't open.
  const dana = (await w.call('GET', '/api/me', undefined, S.dana)).data.user.id;
  await w.db.prepare("insert into ai_keys (user_id, service, sealed, last4, in_use) select ?1, service, sealed, last4, 1 from ai_keys limit 1").bind(dana).run();
  const n = seen.length; assert.equal((await ask('hi', S.dana)).data.code, 'ai_key'); assert.equal(seen.length, n); await w.db.prepare('delete from ai_keys where user_id = ?1').bind(dana).run();
});

test('what is sent: the rules, the page as it is now, the talk so far, and the shape of the answer', async () => {
  const r = await ask('What kind of movie is it?'); assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.reply, { ...SAID, reminder: YOURS });
  const x = seen.at(-1); assert.equal(x.headers['anthropic-version'], '2026-10-21'); assert.equal(x.body.output_config.format.schema.required.length, Object.keys(REPLY.properties).length);
  for (const k of ['temperature', 'top_p', 'top_k', 'thinking', 'tool_choice']) assert.ok(!(k in x.body), k);
  assert.match(x.body.system[1].text, /Night Ferry[\s\S]*A ferry that only runs at night/); assert.deepEqual(x.body.messages, [{ role: 'user', content: 'What kind of movie is it?' }]);
  // Later on: the plan's words, and what they kept and left out of the last answer.
  await w.call('PATCH', `/api/story/${S.idea}/plan`, { genres: ['Horror'], logline: 'Nobody gets off.', baseVersion: 0 }, S.eli);
  const two = { ...SAID, suggestions: [...SAID.suggestions, { goes: 'genre', text: 'Horror' }], decided: ['left', 'kept'] };
  const b = await ask([{ me: true, text: 'one' }, two, { me: true, text: 'two' }], S.eli, S.idea, { place: 'plan' }); assert.equal(b.data.reply.reminder, undefined);
  const y = seen.at(-1).body; assert.deepEqual(y.messages.map((m) => m.role), ['user', 'assistant', 'user']); assert.match(y.system[1].text, /Genre: Horror[\s\S]*Logline: Nobody gets off/);
  assert.match(y.messages[2].content, /^\[They left out: A captain[\s\S]*\[They kept: Horror\]\n\ntwo$/); assert.deepEqual(JSON.parse(y.messages[1].content).question, SAID.question);
  // An imported script is read whole.
  await ask('Suggest a logline', S.eli, S.script); assert.match(seen.at(-1).body.system[1].text, /<script>\nSCENE 1\nEXT\. DOCK - NIGHT\n\nA helicopter lands\.\n<\/script>/);
  const rows = JSON.stringify((await w.db.prepare('select * from story_items').all()).results) + JSON.stringify((await w.db.prepare('select * from activity_log').all()).results); assert.ok(!rows.includes('Jill Chamberlain'));   // nothing said is kept
});

test('the same chat works with Gemini and with OpenAI, whichever key they add last', async () => {
  for (const service of ['gemini', 'openai']) {
    const a = await add(service); assert.deepEqual(a.data.keys.filter((k) => k.inUse).map((k) => k.service), [service]);
    const r = await ask([{ me: true, text: 'one' }, SAID, { me: true, text: 'two' }]); assert.deepEqual([r.status, r.data.reply.explain], [200, SAID.explain]);
    const x = seen.at(-1); assert.deepEqual([x.service, x.key], [service, FAKE[service]]);
    if (service === 'gemini') { assert.match(x.path, /^\/v1beta\/models\/gemini-[\w.-]+:generateContent$/); assert.deepEqual(x.body.contents.map((c) => c.role), ['user', 'model', 'user']); assert.ok(x.body.generationConfig.responseFormat.text.schema); }
    else { assert.deepEqual([x.path, x.body.store, x.body.text.format.strict], ['/v1/responses', false, true]); assert.deepEqual(x.body.input.map((c) => c.role), ['user', 'assistant', 'user']); }
  }
  assert.equal((await w.call('POST', '/api/me/ai/claude/use', {}, S.eli)).data.keys.find((k) => k.inUse).service, 'claude'); await ask('hi'); assert.equal(seen.at(-1).service, 'claude');
  // Gemini turning down the newer way of asking is asked the older way.
  await w.call('POST', '/api/me/ai/gemini/use', {}, S.eli); act = (x) => (x.body?.generationConfig?.responseFormat ? reply(400, { error: { status: 'INVALID_ARGUMENT', message: 'Unknown name "responseFormat"' } }) : null);
  assert.equal((await ask('hi')).status, 200); assert.ok(seen.at(-1).body.generationConfig.responseJsonSchema); act = null;
});

test('when a service says no, they are told why in plain words, never in the service\'s', async () => {
  const leak = 'Incorrect API key provided: sk-SECRETSECRET';
  const cases = [
    ['claude', 401, { error: { type: 'authentication_error', message: leak } }, 422, 'ai_key', 'key'], ['claude', 402, { error: { type: 'billing_error' } }, 402, 'ai_credit', 'credit'], ['claude', 529, { error: { type: 'overloaded_error' } }, 503, 'ai_down', ''],
    ['openai', 401, { error: { code: 'invalid_api_key', message: leak } }, 422, 'ai_key', 'key'], ['openai', 429, { error: { type: 'insufficient_quota', code: 'credit_balance_exhausted' } }, 402, 'ai_credit', 'credit'], ['openai', 429, { error: { code: 'slow_down' } }, 429, 'ai_limit', ''], ['openai', 404, { error: { code: 'model_not_found' } }, 422, 'ai_model', ''],
    ['gemini', 400, { error: { status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }, 422, 'ai_key', 'key'], ['gemini', 403, { error: { status: 'PERMISSION_DENIED' } }, 422, 'ai_rights', ''], ['gemini', 503, {}, 503, 'ai_down', ''],
  ];
  for (const [service, status, body, code, name, trouble] of cases) {
    await w.call('POST', `/api/me/ai/${service}/use`, {}, S.eli); act = () => reply(status, body); const r = await ask('hi');
    assert.deepEqual([r.status, r.data.code], [code, name], `${service} ${status}`); assert.ok(!r.data.error.includes('SECRET')); assert.notEqual(r.status, 401);   // 401 would sign them out here
    assert.equal((await w.call('GET', '/api/me/ai', undefined, S.eli)).data.keys.find((k) => k.service === service).trouble, trouble);
    act = null; assert.equal((await ask('hi')).status, 200); assert.equal((await w.call('GET', '/api/me/ai', undefined, S.eli)).data.keys.find((k) => k.service === service).trouble, '');
  }
  const odd = [['claude', { stop_reason: 'refusal', content: [] }, 'ai_refused'], ['claude', { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"explain":"half' }] }, 'ai_long'], ['openai', { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] }, 'ai_refused'],
    ['openai', { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] }, 'ai_long'], ['gemini', { promptFeedback: { blockReason: 'SAFETY' } }, 'ai_refused'], ['gemini', { candidates: [{ finishReason: 'MAX_TOKENS' }] }, 'ai_long']];
  for (const [service, body, name] of odd) { await w.call('POST', `/api/me/ai/${service}/use`, {}, S.eli); act = () => reply(200, body); assert.equal((await ask('hi')).data.code, name, `${service} ${name}`); }
  // An answer out of shape is asked for once more, and only once.
  await w.call('POST', '/api/me/ai/claude/use', {}, S.eli); let n = 0; act = () => { n += 1; return reply(200, n === 1 ? { stop_reason: 'schema_enforcement_failed', content: [] } : wrap.claude(JSON.stringify(SAID))); }; assert.equal((await ask('hi')).status, 200); assert.equal(n, 2);
  n = 0; act = () => { n += 1; return reply(200, wrap.claude('Sure! Here is my answer.')); }; assert.equal((await ask('hi')).data.code, 'ai_muddled'); assert.equal(n, 2); act = null;
});

test('a wrong key isn\'t kept; one that can\'t be checked is, and says so', async () => {
  assert.equal((await add('claude', S.eli, 'short')).status, 400); assert.match((await add('openai', S.eli, FAKE.claude)).data.error, /looks like a key from Claude/); assert.equal((await add('mistral', S.eli, FAKE.openai)).status, 404);
  act = () => reply(401, { error: {} }); assert.equal((await add('claude', S.joey)).data.code, 'ai_key'); assert.deepEqual((await w.call('GET', '/api/me/ai', undefined, S.joey)).data.keys, []);
  act = () => reply(503, {}); const r = await add('claude', S.joey); assert.deepEqual([r.status, r.data.unchecked, r.data.keys.length], [200, true, 1]); act = null;
});

test('taking a key out: the next one takes over, and it works with the switch off', async () => {
  await w.call('POST', '/api/me/ai/openai/use', {}, S.eli); const r = await w.call('DELETE', '/api/me/ai/openai', undefined, S.eli); assert.equal(r.data.keys.length, 2); assert.equal(r.data.keys.filter((k) => k.inUse).length, 1);
  await on('story_guide', false); assert.equal((await w.call('DELETE', '/api/me/ai/claude', undefined, S.joey)).status, 200); await on('story_guide');
  assert.equal(await w.db.prepare("select count(*) as n from ai_keys k join users u on u.id = k.user_id where u.email = 'joey@example.com'").first().then((x) => x.n), 0);
});

test('viewers and strangers can\'t use it on a studio\'s story, and empty talk is turned away', async () => {
  await add('claude', S.vic); assert.equal((await ask('hi', S.vic)).status, 403); await add('claude', S.kira); assert.equal((await ask('hi', S.kira)).status, 404);
  assert.equal((await ask([])).status, 400); assert.equal((await ask([{ me: true, text: 'a' }, SAID])).status, 400);
});

test('a database without the new table: the story pages still open and the guide says it needs a key', async () => {
  const old = await startWorker('guide-old', { outbound: services }); const O = await seedProduction(old, { modules: ['story_dept', 'story_guide'] }); await old.db.prepare('drop table ai_keys').run();
  const id = (await old.call('POST', `/api/studios/${O.studio}/story`, {}, O.joey)).data.id; assert.equal((await old.call('GET', `/api/story/${id}`, undefined, O.joey)).data.guide.connected, false);
  await old.dispose();
});

test('a reply is held to its shape whichever service wrote it, and credits come from the app\'s own list', () => {
  assert.deepEqual(Object.keys(METHODS).filter((m) => !GUIDE_KNOWS.rules.includes(`- ${m}: `)), []); assert.ok(Object.values(METHODS).every((m) => m.length > 10)); assert.ok(Object.keys(PARTS).every((p) => REPLY.properties.report.items.properties.part.enum.includes(p)));
  const odd = cleanReply({ methods: ['nutshell', 'made_up', 'nutshell'], explain: ' x ', choices: [{ title: 'A', method: 'none', why: '' }, { title: '' }], report: [{ part: 'nope', points: ['x'] }, { part: 'fixes', points: ['', 'y'] }], suggestions: [{ goes: 'moon', text: 'z' }], question: 3 });
  assert.deepEqual(odd, { methods: ['nutshell'], explain: 'x', choices: [{ title: 'A', method: '', why: '' }], report: [{ part: 'fixes', points: ['y'] }], suggestions: [{ goes: 'idea', text: 'z' }], question: '3' });
  assert.equal(cleanReply({}), null); assert.equal(readReply('no json'), null); assert.equal(readReply('```json\n{"question":"Why?"}\n```').question, 'Why?');
  assert.equal(cleanTalk([SAID, { me: true, text: 'a' }]).length, 1); assert.equal(cleanTalk(Array.from({ length: 90 }, (_, i) => (i % 2 ? SAID : { me: true, text: `${i}` }))).length, 40);
  assert.deepEqual([looksLike(FAKE.claude), looksLike(FAKE.gemini), looksLike(FAKE.openai), looksLike('zzz')], ['claude', 'gemini', 'openai', null]); assert.deepEqual([0, 1, 4, 5].map(remindAt), [true, false, false, true]);
});
