import type Anthropic from '@anthropic-ai/sdk';
import type {
  BedrockRuntimeClient, ContentBlock, ConverseCommandOutput, Message, Tool, ToolConfiguration,
} from '@aws-sdk/client-bedrock-runtime';
import { ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import type { MessagesClient } from './claude-llm-provider';

// Bedrock serves the non-Claude models through its own Converse API. This client takes the
// Messages API requests ClaudeLlmProvider already builds and translates them both ways, so
// prompts, tools and parsing stay in one place for every model.

type Json = NonNullable<ContentBlock.ToolUseMember['toolUse']['input']>;
type CreateParams = Anthropic.MessageCreateParamsNonStreaming;

// Low, because every call here either fills in records or picks a tool.
const TEMPERATURE = 0.2;

const isBase64Image = (b: Anthropic.ImageBlockParam): b is Anthropic.ImageBlockParam & { source: Anthropic.Base64ImageSource } =>
  b.source.type === 'base64';

const resultText = (content: Anthropic.ToolResultBlockParam['content']): string =>
  typeof content === 'string'
    ? content
    : (content ?? []).map((c) => (c.type === 'text' ? c.text : '')).join('');

function toConverseBlock(block: Anthropic.ContentBlockParam): ContentBlock {
  switch (block.type) {
    case 'text':
      return { text: block.text };
    case 'image': {
      if (!isBase64Image(block)) throw new Error('Only base64 images are supported');
      const format = block.source.media_type.replace('image/', '') as 'jpeg' | 'png' | 'gif' | 'webp';
      return { image: { format, source: { bytes: Buffer.from(block.source.data, 'base64') } } };
    }
    case 'tool_use':
      return { toolUse: { toolUseId: block.id, name: block.name, input: block.input as Json } };
    case 'tool_result':
      return {
        toolResult: {
          toolUseId: block.tool_use_id,
          content: [{ text: resultText(block.content) }],
          // Some models reject the field, so it is sent only when it says something.
          ...(block.is_error ? { status: 'error' as const } : {}),
        },
      };
    default:
      throw new Error(`Block type ${block.type} is not supported on Converse`);
  }
}

const toConverseMessage = (m: Anthropic.MessageParam): Message => ({
  // A mid-conversation system entry never occurs here; the provider sends its own `system`.
  role: m.role === 'assistant' ? 'assistant' : 'user',
  content: typeof m.content === 'string' ? [{ text: m.content }] : m.content.map(toConverseBlock),
});

const systemText = (system: CreateParams['system']): string =>
  typeof system === 'string' ? system : (system ?? []).map((b) => b.text).join('\n');

// Converse has no "none" choice and these models take no forced tool, so both are asked
// for in words. The domain ignores tool calls on a text-only round anyway.
function choiceNote(choice: CreateParams['tool_choice']): string {
  if (choice?.type === 'none') return '\nDo not call any tool now. Answer the owner in plain text.';
  if (choice?.type === 'tool') return `\nAnswer only by calling the ${choice.name} tool.`;
  return '';
}

function toToolConfig(tools: CreateParams['tools']): ToolConfiguration | undefined {
  const specs = (tools ?? []).flatMap((t): Tool[] => (
    'input_schema' in t
      ? [{ toolSpec: { name: t.name, description: t.description, inputSchema: { json: t.input_schema as Json } } }]
      : []
  ));
  return specs.length > 0 ? { tools: specs } : undefined;
}

const STOP_REASONS: Record<string, Anthropic.StopReason> = {
  end_turn: 'end_turn', tool_use: 'tool_use', max_tokens: 'max_tokens', stop_sequence: 'stop_sequence',
  guardrail_intervened: 'refusal', content_filtered: 'refusal',
};

// Text and tool calls only: reasoning some models put first is dropped, so the blocks the
// provider echoes back on the next round are ones Converse accepts from any model.
function fromConverse(model: string, res: ConverseCommandOutput): Anthropic.Message {
  const content = (res.output?.message?.content ?? []).flatMap((b): Anthropic.ContentBlock[] => {
    if (b.toolUse?.toolUseId && b.toolUse.name) {
      return [{
        type: 'tool_use', id: b.toolUse.toolUseId, name: b.toolUse.name, input: b.toolUse.input ?? {},
      } as Anthropic.ToolUseBlock];
    }
    return b.text?.trim() ? [{ type: 'text', text: b.text, citations: null }] : [];
  });
  return {
    id: res.$metadata.requestId ?? 'converse', type: 'message', role: 'assistant', model, content,
    stop_reason: STOP_REASONS[res.stopReason ?? ''] ?? 'end_turn', stop_sequence: null,
    usage: { input_tokens: res.usage?.inputTokens ?? 0, output_tokens: res.usage?.outputTokens ?? 0 },
  } as Anthropic.Message;
}

const hasDocument = (params: CreateParams): boolean =>
  params.messages.some((m) => typeof m.content !== 'string' && m.content.some((b) => b.type === 'document'));

export type ConverseClientOptions = {
  aws: Pick<BedrockRuntimeClient, 'send'>;
  // Takes the requests that carry a PDF, which the model behind `aws` cannot read. Every
  // round of a turn carries the same files, so a whole turn stays on one model.
  documents: { client: MessagesClient; model: string };
};

export function createConverseClient({ aws, documents }: ConverseClientOptions): MessagesClient {
  const create = async (params: CreateParams): Promise<Anthropic.Message> => {
    if (hasDocument(params)) {
      return documents.client.messages.create({ ...params, model: documents.model });
    }
    const system = `${systemText(params.system)}${choiceNote(params.tool_choice)}`.trim();
    const toolConfig = toToolConfig(params.tools);
    const res = await aws.send(new ConverseCommand({
      modelId: params.model,
      messages: params.messages.map(toConverseMessage),
      ...(system ? { system: [{ text: system }] } : {}),
      ...(toolConfig ? { toolConfig } : {}),
      inferenceConfig: { maxTokens: params.max_tokens, temperature: TEMPERATURE },
    }));
    return fromConverse(params.model, res);
  };
  return { messages: { create: create as MessagesClient['messages']['create'] } };
}
