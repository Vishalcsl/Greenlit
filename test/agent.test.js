// Runs the real loop with a scripted model, so the checks are exercised without an API key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { investigate, InvestigationError } from '../src/agent.js';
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
