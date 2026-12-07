// The AI behind the live investigator. Each session keeps its own conversation and answers one question:
// given these tool results, which tools does the model want next? The checks in agent.js are the same for both.
import Anthropic from '@anthropic-ai/sdk';

const { env } = process;
const MAX_TOKENS = 32_000;

export class InvestigationError extends Error {}
const declined = () => new InvestigationError('The model declined this request.');
const tooLong = () => new InvestigationError('The guide came out too long to finish.');

/** Which AI this server can use, or null. OpenAI is used when both keys are set. */
export const provider = (from = env) => (from.OPENAI_API_KEY ? 'openai' : from.ANTHROPIC_API_KEY ? 'anthropic' : null);

export const openSession = (options) => (options.client || provider() !== 'openai' ? claudeSession(options) : openaiSession(options));

function claudeSession({ system, tools, prompt, emit, client = new Anthropic(), model = env.MODEL || 'claude-opus-5-5' }) {
  const messages = [{ role: 'user', content: prompt }];
  const all = [{ type: 'web_search_20260209', name: 'web_search', max_uses: 8 }, ...tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema, eager_input_streaming: true }))];
  return {
    model,
    reply(results, note) {
      messages.push({ role: 'user', content: [...results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.content, ...(r.isError && { is_error: true }) })), ...(note ? [{ type: 'text', text: note }] : [])] });
    },
    async next(signal) {
      const stream = client.beta.messages.stream({
        model, system, messages, tools: all, max_tokens: MAX_TOKENS,
        cache_control: { type: 'ephemeral' },
        output_config: { effort: 'medium' },
        // If a safety classifier declines by mistake, the API retries on another model in the same call.
        ...(!/haiku/.test(model) && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
      }, { signal });
      stream.on('contentBlock', (block) => {
        if (block.type === 'server_tool_use' && block.input?.query) emit({ kind: 'search', text: block.input.query });
        if (block.type === 'text' && block.text.trim()) emit({ kind: 'note', text: block.text.trim().slice(0, 240) });
      });
      const message = await stream.finalMessage();
      if (message.stop_reason === 'refusal') throw declined();
      if (message.stop_reason === 'max_tokens') throw tooLong();
      messages.push({ role: 'assistant', content: message.content });
      const u = message.usage;
      return {
        paused: message.stop_reason === 'pause_turn',
        calls: message.content.filter((b) => b.type === 'tool_use'),
        input: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
        output: u.output_tokens ?? 0,
      };
    },
  };
}

/** Yields each event of a server-sent stream as parsed JSON. */
async function* events(body) {
  let text = '';
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    text += chunk;
    const parts = text.split(/\r?\n\r?\n/);
    text = parts.pop();
    for (const part of parts) {
      const data = part.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('\n').trim();
      if (data && data !== '[DONE]') yield JSON.parse(data);
    }
  }
}

/** OpenAI's Responses API: https://developers.openai.com/api/docs/guides/tools-web-search */
export function openaiSession({ system, tools, prompt, emit, model = env.MODEL || 'gpt-6.2-sol', key = env.OPENAI_API_KEY, request = fetch }) {
  const input = [{ role: 'user', content: prompt }];
  const all = [{ type: 'web_search' }, ...tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.schema, strict: false }))];
  // Only the status and code are kept: OpenAI's own message can repeat part of the key.
  const failed = (status, error) => Object.assign(new Error(`OpenAI error ${status ?? ''} ${error?.code ?? error?.type ?? ''}`.trim()), { status, code: error?.code });
  return {
    model,
    reply(results, note) {
      input.push(...results.map((r) => ({ type: 'function_call_output', call_id: r.id, output: r.isError ? `Error: ${r.content}` : r.content })));
      if (note) input.push({ role: 'user', content: note });
    },
    async next(signal) {
      const res = await request('https://api.openai.com/v1/responses', {
        method: 'POST', signal,
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        // Nothing is stored at OpenAI between turns, so each turn sends the conversation again.
        body: JSON.stringify({ model, instructions: system, input, tools: all, max_output_tokens: MAX_TOKENS, max_tool_calls: 8, reasoning: { effort: 'medium' }, store: false, stream: true }),
      });
      if (!res.ok) throw failed(res.status, (await res.json().catch(() => null))?.error);
      let done = null;
      const output = [];
      for await (const event of events(res.body)) {
        if (event.type === 'error') throw failed(undefined, event.error ?? event);
        if (event.type === 'response.output_item.done') {
          const { item } = event;
          output.push(item);
          if (item.type === 'web_search_call' && item.action?.type === 'search') for (const q of item.action.queries ?? [item.action.query].filter(Boolean)) emit({ kind: 'search', text: q });
          const text = item.type === 'message' ? item.content.map((c) => c.text ?? '').join(' ').trim() : '';
          if (text) emit({ kind: 'note', text: text.slice(0, 240) });
        }
        if (/^response\.(completed|incomplete|failed)$/.test(event.type)) done = event.response;
      }
      if (!done) throw failed(undefined, { code: 'stream_ended_early' });
      if (done.status === 'failed') throw failed(undefined, done.error);
      if (done.status === 'incomplete') throw done.incomplete_details?.reason === 'content_filter' ? declined() : tooLong();
      if (output.some((o) => o.type === 'message' && o.content.some((c) => c.type === 'refusal'))) throw declined();
      input.push(...output);
      return {
        paused: false,
        calls: output.filter((o) => o.type === 'function_call').map((o) => {
          let args = null; // not valid JSON: the schema check tells the model so
          try { args = JSON.parse(o.arguments); } catch { /* reported below */ }
          return { id: o.call_id, name: o.name, input: args };
        }),
        input: done.usage?.input_tokens ?? 0, output: done.usage?.output_tokens ?? 0,
      };
    },
  };
}
