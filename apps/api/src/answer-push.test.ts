import { expect, it, vi } from 'vitest';
import { announceAnswer } from './answer-push';
import { InMemoryPushSubscriptionRepository } from './in-memory-push-subscription-repository';
import { channelOf } from './chat-worker';

it('tells every device of the owner, and drops the ones that are gone', async () => {
  const subs = new InMemoryPushSubscriptionRepository();
  const add = (ownerId: string, endpointHash: string) => subs.upsert({
    ownerId, endpointHash, lang: 'uk', lastNotified: {}, updatedAt: '2026-12-30T10:00:00.000Z',
    subscription: { lang: 'uk', endpoint: `https://push.example/${endpointHash}`, keys: { p256dh: 'p', auth: 'a' } },
  });
  await Promise.all([add('me', 'phone'), add('me', 'old'), add('other', 'phone')]);
  const send = vi.fn(async (...[sub]: [{ endpoint: string }, string]) => (sub.endpoint.endsWith('old') ? 'gone' as const : 'ok' as const));

  await announceAnswer({ subs, sender: { send } }, {
    owner: 'me', channel: channelOf({ carId: 'c1', sid: 's1' }), text: `**Гальма**\n\n${'слово '.repeat(60)}`,
  });

  expect(send).toHaveBeenCalledTimes(2);
  const payload = JSON.parse(send.mock.calls[0]![1]) as { title: string; body: string; url: string };
  expect(payload).toMatchObject({ title: 'Помічник відповів', url: '/cars/c1/chat/s1' });
  expect(payload.body.startsWith('Гальма слово')).toBe(true);
  expect(payload.body.length).toBeLessThanOrEqual(140);
  expect((await subs.listByOwner('me')).map((r) => r.endpointHash)).toEqual(['phone']);
});
