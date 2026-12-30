import type { ChatToolCall, ChatToolDefinition } from './chat-tools';

export type ExtractionContext = {
  car: { make: string; model: string; year?: number };
  // Recent known (date, mileage) points from the car's existing timeline, newest first.
  // Used to estimate an event's date from a stated odometer reading when the document
  // gives no date. Empty/undefined when the car has no usable history.
  history?: { date: string; mileage: number }[];
};

// Sanitized snapshot of one car handed to the chat model as grounding context.
// Deliberately carries NO owner or car identifiers — but event/reminder ids ARE included
// on purpose, so the model can address them with the update/delete tools (which require
// an id sourced "from the ... listed in the context" per their tool descriptions).
export type CarChatContext = {
  car: {
    make: string; model: string; year?: number; nickname?: string;
    fuelType: string; engineVolume?: number; mileage: number;
    vin?: string; licensePlate?: string;
  };
  events: {
    id: string; date: string; category: string; mileage: number; cost: number; currency: string;
    title?: string; notes?: string;
    works: { description: string; parts: { name: string; brand?: string; partNumber?: string; quantity: number; notes?: string }[] }[];
  }[];
  reminders: { id: string; title: string; category: string; dueDate?: string; dueMileage?: number; notes?: string }[];
};

// A decoded attachment for the current chat turn — base64 bytes + its MIME type. The API
// adapter fetches these from S3; the domain/provider never touches storage.
export type ChatAttachment = { base64: string; mediaType: string };

// One entry per model round, plus the tool results between rounds. There are two distinct
// assistant variants: `assistant` carries `raw` — the provider's own content blocks from a
// round of THIS turn, echoed back UNCHANGED on the next round (the API rejects modified
// thinking blocks); the domain forwards it, never reads it. `assistant_text` is a stored
// assistant reply replayed from history — text only, no provider `raw` to echo since it
// was never part of an in-flight round.
export type ChatTurnEntry =
  | { role: 'user'; content: string }
  | { role: 'assistant_text'; content: string }
  | { role: 'assistant'; raw: unknown }
  | { role: 'tool_results'; results: ChatToolResult[] };

export type ChatToolResult = { id: string; content: string; isError: boolean };

// The outcome of ONE model call in the tool loop. `toolCalls` empty ⇒ the turn is done.
export type ChatTurnResult = { text: string; toolCalls: ChatToolCall[]; raw: unknown };

// 'auto' lets the model call the offered tools; 'none' forces a text-only answer while
// still offering the same tools, so the request prefix stays identical across rounds.
export type ChatToolChoice = 'auto' | 'none';

// Lets a caller follow a model call while it runs. `onText` gets the whole text of this call
// so far; `signal` ends the call early.
export type ChatTurnLive = { onText?: (text: string) => void; signal?: AbortSignal };

export interface LlmProvider {
  // Returns the model's raw structured output as unknown JSON. The extractEvents
  // use-case validates it against the contract schema — the provider is NOT
  // responsible for schema conformance.
  extractEvents(text: string, ctx: ExtractionContext): Promise<unknown>;
  // Vision: read a maintenance document (image or PDF) and return raw structured output.
  extractEventsFromDocument(base64: string, mediaType: string, ctx: ExtractionContext): Promise<unknown>;
  // ONE model call in the chat tool loop. `transcript` is the conversation so far plus any
  // prior rounds of this turn; `attachments` are the current turn's decoded files (same on
  // every round); `tools` is the same set on every round, and `toolChoice` is 'none' on
  // the final forced-text round. Everything before the newest round must be sent
  // unchanged — a provider may bind its echoed reasoning to that exact prefix. Loop
  // policy lives in the domain use-case, not here.
  chatTurn(
    transcript: ChatTurnEntry[],
    context: CarChatContext,
    attachments: ChatAttachment[],
    tools: ChatToolDefinition[],
    toolChoice: ChatToolChoice,
    live?: ChatTurnLive,
  ): Promise<ChatTurnResult>;
}
