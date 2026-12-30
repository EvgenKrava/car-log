import { describe, it, expect, vi } from 'vitest';
import type { ConverseCommand, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { CHAT_TOOLS, type CarChatContext } from '@carlog/domain';
import { ClaudeLlmProvider } from './claude-llm-provider';
import { createConverseClient } from './converse-client';
import { pdfOf } from './pdf-fixture';

const ctx: CarChatContext = {
  car: { make: 'VW', model: 'Golf', fuelType: 'petrol', mileage: 1000 }, events: [], reminders: [],
};
const answer = (content: unknown[], stopReason = 'end_turn') =>
  ({ $metadata: { requestId: 'r1' }, stopReason, output: { message: { role: 'assistant', content } } }) as unknown as ConverseCommandOutput;

const setup = (res: ConverseCommandOutput) => {
  const send = vi.fn<(cmd: ConverseCommand) => Promise<ConverseCommandOutput>>(async () => res);
  const client = createConverseClient({ aws: { send } as never });
  const llm = new ClaudeLlmProvider({ client, model: { id: 'qwen-id', effort: false }, label: 't' });
  return { llm, send, input: (i = 0) => send.mock.calls[i]![0].input };
};

describe('createConverseClient', () => {
  it('sends the chat with its tools and reads text and tool calls back, without reasoning', async () => {
    const { llm, input } = setup(answer([
      { reasoningContent: { reasoningText: { text: 'hmm' } } },
      { text: 'Записую.' },
      { toolUse: { toolUseId: 'tu1', name: 'create_event', input: { cost: 5 } } },
    ], 'tool_use'));
    const res = await llm.chatTurn([{ role: 'user', content: 'hi' }], ctx, [], CHAT_TOOLS, 'auto');
    expect(res.text).toBe('Записую.');
    expect(res.toolCalls).toEqual([{ id: 'tu1', name: 'create_event', input: { cost: 5 } }]);
    expect(res.raw).toHaveLength(2);
    expect(input().modelId).toBe('qwen-id');
    expect(input().toolConfig?.tools).toHaveLength(CHAT_TOOLS.length);
    expect(input().system?.[0]?.text).not.toContain('Do not call any tool');
  });

  it('echoes the previous round and its tool results', async () => {
    const { llm, input } = setup(answer([{ text: 'Готово' }]));
    await llm.chatTurn([
      { role: 'user', content: 'hi' },
      { role: 'assistant', raw: [{ type: 'tool_use', id: 'tu1', name: 'sum_spend', input: {} }] },
      { role: 'tool_results', results: [{ id: 'tu1', content: 'nope', isError: true }] },
    ], ctx, [], CHAT_TOOLS, 'none');
    expect(input().messages?.slice(1)).toEqual([
      { role: 'assistant', content: [{ toolUse: { toolUseId: 'tu1', name: 'sum_spend', input: {} } }] },
      { role: 'user', content: [{ toolResult: { toolUseId: 'tu1', content: [{ text: 'nope' }], status: 'error' } }] },
    ]);
    expect(input().system?.[0]?.text).toContain('Do not call any tool now');
  });

  it('sends a photo as bytes and asks for the extraction tool in words', async () => {
    const { llm, input } = setup(answer([{ toolUse: { toolUseId: 'x', name: 'record_events', input: { events: [] } } }], 'tool_use'));
    const out = await llm.extractEventsFromDocument(Buffer.from('jpg').toString('base64'), 'image/jpeg', { car: { make: 'VW', model: 'Golf' } });
    expect(out).toEqual({ events: [] });
    const image = input().messages?.[0]?.content?.[0]?.image;
    expect(image?.format).toBe('jpeg');
    expect(Buffer.from(image!.source!.bytes!).toString()).toBe('jpg');
    expect(input().system?.[0]?.text).toContain('record_events');
  });

  it('hands over the text while the model writes it', async () => {
    const stream = (async function* () {
      yield { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'Записую ' } } };
      yield { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'заміну.' } } };
      yield { contentBlockStart: { contentBlockIndex: 1, start: { toolUse: { toolUseId: 'tu1', name: 'create_event' } } } };
      yield { contentBlockDelta: { contentBlockIndex: 1, delta: { toolUse: { input: '{"cost":5}' } } } };
      yield { messageStop: { stopReason: 'tool_use' } };
    })();
    const { llm } = setup({ $metadata: {}, stream } as unknown as ConverseCommandOutput);
    const seen: string[] = [];
    const res = await llm.chatTurn([{ role: 'user', content: 'hi' }], ctx, [], CHAT_TOOLS, 'auto', { onText: (t) => seen.push(t) });
    expect(seen).toEqual(['Записую', 'Записую заміну.']);
    expect(res).toMatchObject({ text: 'Записую заміну.', toolCalls: [{ id: 'tu1', name: 'create_event', input: { cost: 5 } }] });
  });

  it('sends a PDF as pictures of its pages', async () => {
    const { llm, input } = setup(answer([{ toolUse: { toolUseId: 'x', name: 'record_events', input: { events: [] } } }], 'tool_use'));
    const pdf = pdfOf(2).toString('base64');
    expect(await llm.extractEventsFromDocument(pdf, 'application/pdf', { car: { make: 'VW', model: 'Golf' } })).toEqual({ events: [] });
    const content = input().messages?.[0]?.content ?? [];
    expect(content.map((b) => b.image?.format)).toEqual(['png', 'png', undefined]);
    expect(input().modelId).toBe('qwen-id');
  });
});
