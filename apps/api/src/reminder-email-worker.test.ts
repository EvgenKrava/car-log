import { UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Car, Reminder } from '@carlog/contracts';
import type { Email, EmailSender } from './email-sender';
import { InMemoryCarRepository } from './in-memory-car-repository';
import { InMemoryEmailSubscriptionRepository } from './in-memory-email-subscription-repository';
import { InMemoryPushSender } from './in-memory-push-sender';
import { InMemoryPushSubscriptionRepository } from './in-memory-push-subscription-repository';
import { InMemoryReminderRepository } from './in-memory-reminder-repository';
import { runNotifyJob } from './notify-worker';

const STAMP = '2026-08-01T00:00:00.000Z';
const CAR = '11111111-1111-4111-8111-111111111111';

const car = (over: Partial<Car> = {}): Car => ({
  id: CAR, ownerId: 'a', make: 'VW', model: 'Golf', year: 2018, mileage: 50000, fuelType: 'diesel',
  createdAt: STAMP, updatedAt: STAMP, mileageUpdatedAt: '2026-08-07T00:00:00.000Z', shared: false, ...over,
});
const reminder = (over: Partial<Reminder> = {}): Reminder => ({
  id: '33333333-3333-4333-8333-333333333333', carId: CAR, ownerId: 'a', createdAt: STAMP, updatedAt: STAMP,
  title: 'Oil change', category: 'oil_change', dueDate: '2026-08-08', ...over,
});

describe('reminder emails in the notify job', () => {
  const cars = () => repos.cars;
  let repos: {
    subs: InMemoryPushSubscriptionRepository; cars: InMemoryCarRepository;
    reminders: InMemoryReminderRepository; emailSubs: InMemoryEmailSubscriptionRepository;
  };
  let push: InMemoryPushSender;
  let sent: { to: string; email: Email }[];
  let emailSender: EmailSender;
  let verifiedEmail: (u: string) => Promise<string | null>;

  beforeEach(async () => {
    repos = {
      subs: new InMemoryPushSubscriptionRepository(), cars: new InMemoryCarRepository(),
      reminders: new InMemoryReminderRepository(), emailSubs: new InMemoryEmailSubscriptionRepository(),
    };
    push = new InMemoryPushSender();
    sent = [];
    emailSender = { send: async (to, email) => { sent.push({ to, email }); } };
    verifiedEmail = async (u) => `${u}@example.com`;
    await cars().create(car());
    await repos.reminders.create(reminder());
    await repos.emailSubs.upsert({ ownerId: 'a', username: 'anna', lang: 'en', updatedAt: STAMP });
  });

  const run = (today = '2026-08-08') => runNotifyJob({
    subs: repos.subs, cars: repos.cars, reminders: repos.reminders, sender: push,
    remainingMs: () => 300_000, today: () => today,
    email: { emailSubs: repos.emailSubs, emailSender, verifiedEmail, webOrigin: 'https://carlog.example' },
  }, { jobType: 'notify' });

  const addPush = (endpoint: string) => repos.subs.upsert({
    ownerId: 'a', endpointHash: endpoint, lang: 'en', lastNotified: {}, updatedAt: STAMP,
    subscription: { endpoint, keys: { p256dh: 'p', auth: 'a' }, lang: 'en' },
  });

  it('sends one letter and does not repeat it the next day', async () => {
    await run();
    await run('2026-08-09');
    expect(sent.map((s) => s.to)).toEqual(['anna@example.com']);
    expect(sent[0]!.email.subject).toBe('Oil change · VW Golf');
  });

  it('puts all cars into one letter', async () => {
    const second = '22222222-2222-4222-8222-222222222222';
    await cars().create(car({ id: second, nickname: 'Галя' }));
    await repos.reminders.create(reminder({ id: '44444444-4444-4444-8444-444444444444', carId: second, title: 'Insurance' }));
    await run();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.email.text).toContain('Галя');
    expect(sent[0]!.email.subject).toContain('and 1 more');
  });

  it('stays quiet while push works, and steps in the same day push turns out dead', async () => {
    await addPush('https://push.example.com/x');
    await run();
    expect(sent).toHaveLength(0);
    push.markGone('https://push.example.com/x');
    await run('2026-08-20');
    expect(sent).toHaveLength(1);
  });

  it('a stale odometer alone sends nothing', async () => {
    await repos.reminders.delete('a', CAR, reminder().id);
    await cars().update('a', CAR, car(), '2026-01-01T00:00:00.000Z');
    await run();
    expect(sent).toHaveLength(0);
  });

  it('a failed send is retried the next day and does not stop other owners', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    await cars().create(car({ id: '55555555-5555-4555-8555-555555555555', ownerId: 'b' }));
    await repos.reminders.create(reminder({ carId: '55555555-5555-4555-8555-555555555555', ownerId: 'b' }));
    await repos.emailSubs.upsert({ ownerId: 'b', username: 'bob', lang: 'uk', updatedAt: STAMP });
    const good = emailSender;
    emailSender = { send: async (to, e) => { if (to.startsWith('anna')) throw new Error('throttled'); await good.send(to, e); } };
    await run();
    expect(sent.map((s) => s.to)).toEqual(['bob@example.com']);
    emailSender = good;
    await run('2026-08-09');
    expect(sent.map((s) => s.to)).toEqual(['bob@example.com', 'anna@example.com']);
    errors.mockRestore();
  });

  it('forgets the subscription of a deleted Only Tools account', async () => {
    verifiedEmail = async () => { throw new UserNotFoundException({ message: 'gone', $metadata: {} }); };
    await run();
    expect(await repos.emailSubs.listAll()).toEqual([]);
  });
});
