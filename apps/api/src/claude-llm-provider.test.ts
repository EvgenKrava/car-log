import { describe, it, expect, vi } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { CHAT_TOOLS, type CarChatContext } from '@carlog/domain';
import { settleCosts, ClaudeLlmProvider, type MessagesClient } from './claude-llm-provider';
import { MODEL_SPECS } from './ai-models';
import { LlmUnavailableError } from './llm-errors';

const message = (over: Partial<Anthropic.Message>): Anthropic.Message => ({
  id: 'msg_1', type: 'message', role: 'assistant', model: 'm', content: [],
  stop_reason: 'end_turn', stop_sequence: null, container: null,
  usage: {} as Anthropic.Usage, ...over,
} as Anthropic.Message);

const fakeClient = (res: Anthropic.Message | Error) => {
  const create = vi.fn(async () => { if (res instanceof Error) throw res; return res; });
  return { client: { messages: { create } } as unknown as MessagesClient, create };
};

const ctx: CarChatContext = {
  car: { make: 'VW', model: 'Golf', fuelType: 'petrol', mileage: 1000 },
  events: [], reminders: [],
};

const paramsOf = (create: ReturnType<typeof fakeClient>['create']) =>
  (create.mock.calls[0] as unknown as [Anthropic.MessageCreateParamsNonStreaming])[0];

describe('ClaudeLlmProvider', () => {
  it('sends effort to Haiku 5.5 and leaves it out for Haiku 4.5 (which 400s on it)', async () => {
    for (const [spec, expected] of [
      [MODEL_SPECS.anthropic['claude-haiku-5-5'], { effort: 'low' }],
      [MODEL_SPECS.bedrock['claude-haiku-4-5'], undefined],
    ] as const) {
      const { client, create } = fakeClient(message({ content: [{ type: 'text', text: 'hi', citations: null }] }));
      await new ClaudeLlmProvider({ client, model: spec, label: 't' })
        .chatTurn([{ role: 'user', content: 'hi' }], ctx, [], CHAT_TOOLS, 'auto');
      expect(paramsOf(create).model).toBe(spec.id);
      expect(paramsOf(create).output_config).toEqual(expected);
    }
  });

  it('keeps the tools on the final text-only round and only switches tool_choice', async () => {
    const { client, create } = fakeClient(message({ content: [{ type: 'text', text: 'done', citations: null }] }));
    await new ClaudeLlmProvider({ client, model: MODEL_SPECS.anthropic['claude-haiku-5-5'], label: 't' })
      .chatTurn([{ role: 'user', content: 'hi' }], ctx, [], CHAT_TOOLS, 'none');
    expect(paramsOf(create).tools).toHaveLength(CHAT_TOOLS.length);
    expect(paramsOf(create).tool_choice).toEqual({ type: 'none' });
  });

  it('returns text and tool calls from the response', async () => {
    const { client } = fakeClient(message({
      stop_reason: 'tool_use',
      content: [
        { type: 'text', text: 'Adding it.', citations: null },
        { type: 'tool_use', id: 'tu_1', name: 'create_reminder', input: { title: 'Oil' }, caller: { type: 'direct' } } as Anthropic.ToolUseBlock,
      ],
    }));
    const res = await new ClaudeLlmProvider({ client, model: MODEL_SPECS.anthropic['claude-haiku-5-5'], label: 't' })
      .chatTurn([{ role: 'user', content: 'remind me' }], ctx, [], CHAT_TOOLS, 'auto');
    expect(res.text).toBe('Adding it.');
    expect(res.toolCalls).toEqual([{ id: 'tu_1', name: 'create_reminder', input: { title: 'Oil' } }]);
  });

  it('forces the record_events tool for extraction and returns its input', async () => {
    const { client, create } = fakeClient(message({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'tu_1', name: 'record_events', input: { events: [] }, caller: { type: 'direct' } } as Anthropic.ToolUseBlock],
    }));
    const out = await new ClaudeLlmProvider({ client, model: MODEL_SPECS.bedrock['claude-haiku-5-5'], label: 't' })
      .extractEvents('oil change 2024-01-01', { car: { make: 'VW', model: 'Golf' } });
    expect(out).toEqual({ events: [] });
    expect(paramsOf(create).tool_choice).toEqual({ type: 'tool', name: 'record_events' });
    expect(paramsOf(create).output_config).toEqual({ effort: 'medium' });
  });

  it('treats a refusal as empty output', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { client } = fakeClient(message({ stop_reason: 'refusal', content: [] }));
    const out = await new ClaudeLlmProvider({ client, model: MODEL_SPECS.anthropic['claude-haiku-5-5'], label: 't' })
      .extractEvents('x', { car: { make: 'VW', model: 'Golf' } });
    expect(out).toBeNull();
  });

  it('turns any SDK failure into LlmUnavailableError', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { client } = fakeClient(new Error('boom'));
    await expect(new ClaudeLlmProvider({ client, model: MODEL_SPECS.anthropic['claude-haiku-5-5'], label: 't' })
      .chatTurn([{ role: 'user', content: 'hi' }], ctx, [], CHAT_TOOLS, 'auto')).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it('lets ping() surface the raw SDK error for the admin test', async () => {
    const err = new Error('invalid x-api-key');
    const { client } = fakeClient(err);
    await expect(new ClaudeLlmProvider({ client, model: MODEL_SPECS.anthropic['claude-haiku-4-5'], label: 't' }).ping()).rejects.toBe(err);
  });
});

describe('settleCosts', () => {
  const work = (description: string, amount: number, ...parts: number[]) => ({
    description, amount, parts: parts.map((p, i) => ({ name: `part ${i}`, quantity: 1, amount: p })),
  });
  const costs = (raw: unknown) => (settleCosts(raw) as { events: { cost?: number }[] }).events.map((e) => e.cost);

  it('adds up the copied lines of a split document, whatever totals the model gave', () => {
    const out = settleCosts({ documentTotal: 7220, events: [
      { category: 'oil_change', cost: 2610, works: [work('oil', 500, 2100, 310)] },
      { category: 'brakes', cost: 0, works: [work('pads', 900, 2450), work('fluid', 600, 360)] },
    ] });
    expect(costs(out)).toEqual([2910, 4310]);
    expect(JSON.stringify(out)).not.toMatch(/amount|documentTotal/);
  });

  it('makes one event with the printed total when the lines miss it', () => {
    expect(settleCosts({ documentTotal: 7000, events: [
      { date: '2026-11-14', category: 'oil_change', title: 'Oil', notes: 'a', works: [work('oil', 500)] },
      { date: '2026-11-14', category: 'brakes', title: 'Pads', works: [work('pads', 900)] },
    ] })).toEqual({ events: [{
      date: '2026-11-14', category: 'repair', title: 'Oil, Pads', notes: 'a', cost: 7000,
      works: [{ description: 'oil', parts: [] }, { description: 'pads', parts: [] }],
    }] });
  });

  it('never merges visits of different days', () => {
    expect(costs({ documentTotal: 9999, events: [
      { date: '2026-11-14', category: 'other', cost: 100 },
      { date: '2026-11-15', category: 'other', cost: 200 },
    ] })).toEqual([100, 200]);
  });

  it('keeps the stated cost when some lines have no printed amount', () => {
    expect(costs({ events: [
      { category: 'oil_change', cost: 2300, works: [{ description: 'oil', parts: [{ name: 'filter', quantity: 1, amount: 300 }] }] },
      { category: 'tires', cost: 1200, works: [{ description: 'tires' }] },
    ] })).toEqual([2300, 1200]);
  });

  it('keeps the printed total of a single event and fills a missing one', () => {
    expect(costs({ events: [{ category: 'repair', cost: 25, works: [work('x', 10, 20)] }] })).toEqual([25]);
    expect(costs({ events: [{ category: 'repair', works: [work('x', 0.1, 0.2)] }] })).toEqual([0.3]);
  });

  it('gives a single event the total to pay, not the sum of its labor lines', () => {
    expect(costs({ documentTotal: 10868, events: [
      { category: 'repair', cost: 4050, works: [work('belt', 3200, 4650), work('pump', 850, 1390, 870), work('balancing', 480)] },
    ] })).toEqual([10868]);
  });

  it('finds a total that the model repeated inside the events', () => {
    const out = settleCosts({ events: [
      { category: 'repair', documentTotal: 900, works: [work('a', 500)] },
      { category: 'repair', documentTotal: 900, works: [work('b', 450)] },
    ] });
    expect(costs(out)).toEqual([900]);
    expect(JSON.stringify(out)).not.toContain('documentTotal');
  });

  it('leaves other shapes alone', () => {
    expect(settleCosts(null)).toBeNull();
    expect(settleCosts({ events: ['x', { category: 'repair', works: 'x' }] }))
      .toEqual({ events: ['x', { category: 'repair', works: 'x' }] });
  });
});
