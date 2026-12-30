import type { AiAnswer, AiContext, AiHandler } from '@onlytools/ai-chat/server';
import type { ChatAction, ChatMessage, StoredChatMessage } from '@carlog/contracts';
import {
  CarNotFoundError, chatAboutCar, ChatTurnInterruptedError, buildCarChatContext, clampReply,
  appendMessage, nowIso,
  type CarRepository, type EventRepository, type ReminderRepository, type LlmProvider,
  type ChatSessionRepository, type ChatAttachment,
} from '@carlog/domain';
import { DomainChatToolExecutor } from './chat-tool-executor';

export type ChatWorkerDeps = {
  cars: CarRepository;
  events: EventRepository;
  reminders: ReminderRepository;
  sessions: ChatSessionRepository;
  llm: LlmProvider;
  loadS3Base64: (key: string) => Promise<string | null>;
  newId: () => string;
};

// The conversation id the shared chat module keeps a run under. Built from the JWT owner's own
// path in the routes, read back in the background worker and the push.
export type ChatChannel = { carId: string; sid: string };
export const channelOf = ({ carId, sid }: ChatChannel): string => `${carId}#${sid}`;
export const parseChannel = (channel: string): ChatChannel => {
  const [carId = '', sid = ''] = channel.split('#');
  return { carId, sid };
};

// The text an attachment-bearing historical turn contributes to the model prompt (its bytes
// are not re-sent — only the current turn's are). Lets the model know a file was present.
function renderForModel(m: StoredChatMessage, isLast: boolean): string {
  if (isLast) {
    // Current user turn: the provider attaches the real bytes; give a default instruction
    // when the user sent a file with no text.
    return m.content.trim() !== '' ? m.content : (m.attachments.length > 0 ? 'Please analyze the attached file(s).' : m.content);
  }
  if (m.attachments.length === 0) return m.content;
  const names = m.attachments.map((a) => a.filename ?? `${a.contentType} file`).join(', ');
  return `[attached: ${names}] ${m.content}`.trim();
}

// A stopped or failed answer leaves its question without a reply, and models want the roles to
// alternate, so neighbouring messages of one side are joined.
export function toModelMessages(messages: StoredChatMessage[]): ChatMessage[] {
  return messages.reduce<ChatMessage[]>((out, m, i) => {
    const content = renderForModel(m, i === messages.length - 1);
    const previous = out.at(-1);
    if (previous?.role !== m.role) return [...out, { role: m.role, content }];
    return [...out.slice(0, -1), { role: m.role, content: `${previous.content}\n\n${content}` }];
  }, []);
}

// Writes the answer to a session's last question. Runs in the background worker: nothing here
// depends on the page that asked still being open.
export function answerChat(deps: ChatWorkerDeps): AiHandler<unknown> {
  return async (ctx: AiContext<unknown>): Promise<AiAnswer> => {
    const ownerId = ctx.owner;
    const { carId, sid } = parseChannel(ctx.channel);
    const [car, session, events, reminders] = await Promise.all([
      deps.cars.getById(ownerId, carId),
      deps.sessions.getById(ownerId, carId, sid),
      deps.events.listByCar(ownerId, carId),
      deps.reminders.listByCar(ownerId, carId),
    ]);
    if (!car) throw new CarNotFoundError(carId);
    const question = session?.messages.at(-1);
    if (!session || question?.role !== 'user') throw new Error('the session has no question to answer');

    // Decode the current turn's attachments for the model (skip any that fail to load).
    const decoded = await Promise.all(question.attachments.map(async (a): Promise<ChatAttachment | null> => {
      const base64 = await deps.loadS3Base64(a.key);
      return base64 ? { base64, mediaType: a.contentType } : null;
    }));
    const attachments = decoded.filter((a): a is ChatAttachment => a !== null);

    const executor = new DomainChatToolExecutor({
      cars: deps.cars, events: deps.events, reminders: deps.reminders,
      car, timeline: events, ownerId, carId, newId: deps.newId,
    });

    let shown = '';
    let reply: string;
    let actions: ChatAction[];
    try {
      ({ reply, actions } = await chatAboutCar(
        toModelMessages(session.messages), deps.llm, buildCarChatContext(car, events, reminders), executor, attachments,
        {
          observer: {
            signal: ctx.signal,
            onText: (text) => { shown = text; ctx.show(text); },
            onStep: ctx.step,
            // Losing a progress write must not undo a change that already happened.
            onActions: (done) => ctx.record(...done).catch(() => undefined),
          },
        },
      ));
    } catch (err) {
      // A provider failure or a stop AFTER a write already committed must not lose the record
      // of it: the answer keeps what was said and done so far.
      if (err instanceof ChatTurnInterruptedError) {
        actions = err.actions;
        reply = shown || clampReply(err.actions.map((a) => a.summary).join('\n'));
        if (!ctx.stopped()) console.error('chat turn interrupted after committing changes', err.cause);
      } else if (ctx.stopped()) {
        actions = [];
        reply = shown;
      } else {
        throw err;
      }
    }

    return {
      text: reply,
      save: async () => {
        if (reply === '' && actions.length === 0) return;
        // Re-read: a confirm or decline of an earlier action may have landed while the model
        // was writing, and the pre-turn copy would undo it. A deleted session stays deleted.
        const fresh = await deps.sessions.getById(ownerId, carId, sid);
        if (!fresh) return;
        const answer: StoredChatMessage = { role: 'assistant', content: reply, attachments: [], actions, createdAt: nowIso() };
        await deps.sessions.save(appendMessage(fresh, answer, nowIso()));
      },
    };
  };
}
