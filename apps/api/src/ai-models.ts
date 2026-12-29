import type { AiModel } from '@carlog/contracts';
import type { ClaudeModelSpec } from './claude-llm-provider';

// Each selectable model's id on each provider, and whether it accepts
// output_config.effort. Bedrock serves these models only through cross-region inference
// profiles: a bare `anthropic.…` id 400s with "on-demand throughput isn't supported", and
// the `us.` prefix routes to whichever US region has capacity. Keep the Bedrock ids in
// sync with the Bedrock IAM policy in infra/main/lambda.tf.
//
// Qwen3 VL is called directly in this region (it has no inference profile) through Converse.
export type ClaudeModel = Exclude<AiModel, 'qwen3-vl'>;

export const MODEL_SPECS: { anthropic: Record<ClaudeModel, ClaudeModelSpec>; bedrock: Record<AiModel, ClaudeModelSpec> } = {
  anthropic: {
    'claude-haiku-5-5': { id: 'claude-haiku-5-5', effort: true },
    'claude-haiku-4-5': { id: 'claude-haiku-4-5', effort: false },
  },
  bedrock: {
    'qwen3-vl': { id: 'qwen.qwen3-vl-235b-a22b', effort: false },
    'claude-haiku-5-5': { id: 'us.anthropic.claude-haiku-5-5', effort: true },
    'claude-haiku-4-5': { id: 'us.anthropic.claude-haiku-4-5-20251001-v1:0', effort: false },
  },
};
