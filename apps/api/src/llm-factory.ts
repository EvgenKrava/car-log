import Anthropic from '@anthropic-ai/sdk';
import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import type { AiModel, AiProvider } from '@carlog/contracts';
import type { LlmProvider } from '@carlog/domain';
import { ClaudeLlmProvider, type MessagesClient } from './claude-llm-provider';
import { createConverseClient } from './converse-client';
import { MODEL_SPECS } from './ai-models';

// A provider the admin "Test" button can also probe with one tiny request.
export type TestableLlmProvider = LlmProvider & { ping(): Promise<void> };

// Builds the provider for a saved (or proposed) choice. `apiKey` is required for
// 'anthropic' and ignored for 'bedrock'.
export type ProviderFactory = (provider: AiProvider, model: AiModel, apiKey: string | null) => TestableLlmProvider;

export class MissingAnthropicKeyError extends Error {
  constructor() {
    super('The Claude API is selected but no API key is stored');
    this.name = 'MissingAnthropicKeyError';
  }
}

// Bedrock uses SigV4 via the Lambda's own execution role (default AWS credential
// provider chain) — no bearer token, no cross-account IAM. BEDROCK_REGION lets the call
// target a different region than this Lambda's AWS_REGION if ever needed. One client per
// container: it holds no per-request state.
const bedrockRegion = (): string => process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? 'us-east-1';

let bedrock: AnthropicBedrock | undefined;
const bedrockClient = (): AnthropicBedrock => {
  bedrock ??= new AnthropicBedrock({
    awsRegion: bedrockRegion(),
  });
  return bedrock;
};

// Qwen reads photos but not PDFs, so those go to Claude Haiku 4.5 in the same account.
let converse: MessagesClient | undefined;
const converseClient = (): MessagesClient => {
  converse ??= createConverseClient({
    aws: new BedrockRuntimeClient({ region: bedrockRegion(), maxAttempts: 2 }),
    documents: { client: bedrockClient(), model: MODEL_SPECS.bedrock['claude-haiku-4-5'].id },
  });
  return converse;
};

export const createClaudeProvider: ProviderFactory = (provider, model, apiKey) => {
  if (provider === 'anthropic') {
    if (model === 'qwen3-vl') throw new Error('The Claude API does not serve Qwen');
    if (!apiKey) throw new MissingAnthropicKeyError();
    return new ClaudeLlmProvider({ client: new Anthropic({ apiKey }), model: MODEL_SPECS.anthropic[model], label: 'Claude API' });
  }
  const client = model === 'qwen3-vl' ? converseClient() : bedrockClient();
  return new ClaudeLlmProvider({ client, model: MODEL_SPECS.bedrock[model], label: 'Bedrock' });
};
