import type { StoredRun } from '@onlytools/ai-chat/server';
import { parseChannel } from './chat-worker';
import { pick, type PushPayload } from './notify-copy';
import type { PushSender } from './notify-worker';
import type { PushSubscriptionRepository } from './push-subscription-repository';

const BODY_MAX = 140;

export type AnswerPushDeps = {
  subs: Pick<PushSubscriptionRepository, 'listByOwner' | 'delete'>;
  sender: PushSender;
};

// Tells an owner who has left the chat that the answer is there, on every subscribed device.
export async function announceAnswer(
  { subs, sender }: AnswerPushDeps, run: Pick<StoredRun, 'owner' | 'channel' | 'text'>,
): Promise<void> {
  const { carId, sid } = parseChannel(run.channel);
  // A notification shows plain text, so the common markdown marks go.
  const text = run.text.replace(/[*_`#>|]+/g, '').replace(/\s+/g, ' ').trim();
  const body = text.length > BODY_MAX ? `${text.slice(0, BODY_MAX - 1).trimEnd()}…` : text;
  await Promise.all((await subs.listByOwner(run.owner)).map(async (row) => {
    const payload: PushPayload = {
      title: pick(row.lang, { uk: 'Помічник відповів', ru: 'Помощник ответил', en: 'The assistant has answered' }),
      body,
      url: `/cars/${carId}/chat/${sid}`,
    };
    try {
      const result = await sender.send(row.subscription, JSON.stringify(payload));
      if (result === 'gone') await subs.delete(row.ownerId, row.endpointHash);
    } catch (err) {
      console.error('answer push failed', err instanceof Error ? err.message : err);
    }
  }));
}
