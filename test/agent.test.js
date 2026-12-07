// Runs the real loop with a scripted model, so the checks are exercised without an API key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { investigate, InvestigationError } from '../src/agent.js';
import { openaiSession, provider } from '../src/models.js';
import { draft } from './fixture.js';

const usage = { input_tokens: 10, output_tokens: 5 };
const call = (name, input, id = name) => ({ type: 'tool_use', id, name, input });
function scripted(turns) {
  const seen = [];
  return {
    seen,
    beta: { messages: { stream(params) {
      seen.push(structuredClone(params));
      const turn = turns.shift() ?? { content: [{ type: 'text', text: 'Nothing more.' }], stop_reason: 'end_turn' };
      return { on() {}, finalMessage: async () => ({ stop_reason: 'tool_use', usage, ...turn }) };
    } } },
  };
}
const results = (params) => params.messages.at(-1).content.filter((c) => c.type === 'tool_result');

test('invented quotes are sent back, then dropped', async () => {
  const events = [];
  const client = scripted([1, 2, 3].map((i) => ({ content: [call('submit_guide', draft(), `c${i}`)] })));
  const guide = await investigate({ query: 'Acme', client, emit: (e) => events.push(e) });
  assert.match(results(client.seen[1])[0].content, /S1: this page was never opened/);
  assert.equal(events.filter((e) => e.kind === 'caught').length, 2);
  assert.equal(guide.evidence.length, 0);
  assert.deepEqual(guide.milestones.map((m) => m.waitDays), [null, null, null]);
  assert.equal(guide.meta.dropped, 1);
});

test('bad tool input and private addresses come back as errors the model can act on', async () => {
  const client = scripted([
    { content: [call('read_page', { url: 5 }, 'a'), call('read_page', { url: 'http://169.254.169.254/latest', find: [] }, 'b'), call('rm', {}, 'c')] },
    ...[1, 2, 3].map(() => ({ content: [call('submit_guide', draft())] })),
  ]);
  await investigate({ query: 'Acme', client });
  assert.deepEqual(results(client.seen[1]).map((r) => r.is_error), [true, true, true]);
});

test('a model that stops early is asked once, then the run fails cleanly', async () => {
  const client = scripted([]);
  await assert.rejects(investigate({ query: 'Acme', client }), InvestigationError);
  assert.equal(client.seen.length, 2);
});

test('a refusal is reported as one', async () => {
  await assert.rejects(investigate({ query: 'Acme', client: scripted([{ content: [], stop_reason: 'refusal' }]) }), /declined/);
});

// The same loop on OpenAI, with the network replaced by scripted responses.
const item = (name, args, id = name) => ({ type: 'function_call', call_id: id, name, arguments: typeof args === 'string' ? args : JSON.stringify(args) });
function openai(turns) {
  const seen = [];
  const request = async (_, { body }) => {
    seen.push(JSON.parse(body));
    const turn = turns.shift();
    if (turn.http) return Response.json({ error: { code: turn.code, message: 'Incorrect API key provided: sk-secret' } }, { status: turn.http });
    const all = [...turn.map((i) => ({ type: 'response.output_item.done', item: i })), { type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 10, output_tokens: 5 } } }];
    // Cut into small pieces, the way a network delivers them.
    const bytes = new TextEncoder().encode(all.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''));
    return new Response(new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 97) c.enqueue(bytes.slice(i, i + 97)); c.close(); } }));
  };
  return { seen, session: (o) => openaiSession({ ...o, key: 'test', model: 'test-model', request }) };
}

test('OpenAI: searches are shown, bad calls come back as errors, quotes are still checked', async () => {
  const events = [];
  const search = { type: 'web_search_call', action: { type: 'search', queries: ['acme oauth'] } };
  const ai = openai([[search, item('read_page', '{oops', 'a'), item('read_page', { url: 'http://127.0.0.1/', find: [] }, 'b')], ...[1, 2, 3].map((n) => [item('submit_guide', draft(), `s${n}`)])]);
  const guide = await investigate({ query: 'Acme', session: ai.session, emit: (e) => events.push(e) });
  assert.ok(events.some((e) => e.kind === 'search' && e.text === 'acme oauth'));
  const outputs = ai.seen[1].input.filter((i) => i.type === 'function_call_output');
  assert.deepEqual(outputs.map((o) => [o.call_id, o.output.startsWith('Error: ')]), [['a', true], ['b', true]]);
  assert.ok(ai.seen[1].input.some((i) => i.type === 'web_search_call'), 'earlier output is sent back');
  assert.equal(guide.evidence.length, 0, 'a quote from a page nobody opened is dropped');
  assert.deepEqual([guide.meta.model, guide.meta.tokens.input], ['test-model', 40]);
});

test('OpenAI: a rejected key is reported without repeating it', async () => {
  const ai = openai([{ http: 401, code: 'invalid_api_key' }]);
  await assert.rejects(investigate({ query: 'Acme', session: ai.session }), (e) => e.status === 401 && !/sk-/.test(e.message));
});

test('the server picks the AI it has a key for', () => {
  assert.deepEqual([{}, { ANTHROPIC_API_KEY: 'a' }, { OPENAI_API_KEY: 'o', ANTHROPIC_API_KEY: 'a' }].map((e) => provider(e)), [null, 'anthropic', 'openai']);
});
