import { EmailSubscriptionSchema, type EmailSubscriptionStatus } from '@carlog/contracts';
import { nowIso } from '@carlog/domain';
import { ok, type ApiResult } from './errors';
import type { EmailSubscriptionRepository } from './email-subscription-repository';
import type { ApiEvent } from './router';

export type EmailDeps = {
  emailSubs: EmailSubscriptionRepository;
  /** False until a sender address is configured (REMINDER_EMAIL_FROM). */
  emailEnabled: boolean;
  verifiedEmail: (username: string) => Promise<string | null>;
};

// GET/POST/DELETE /email/subscription; returns null otherwise.
export async function handleEmailRoute(deps: EmailDeps, event: ApiEvent, ownerId: string): Promise<ApiResult | null> {
  if (event.path !== '/email/subscription') return null;
  const { method, username } = event;

  // Turning letters off always works, whatever state sending is in.
  if (method === 'DELETE') {
    await deps.emailSubs.delete(ownerId);
    return ok(204, null);
  }
  if (method !== 'GET' && method !== 'POST') return null;

  const email = deps.emailEnabled && username ? await deps.verifiedEmail(username) : null;

  if (method === 'GET') {
    if (!email) return ok(200, { available: false, enabled: false } satisfies EmailSubscriptionStatus);
    const row = await deps.emailSubs.get(ownerId);
    return ok(200, { available: true, enabled: row !== null, email, lang: row?.lang } satisfies EmailSubscriptionStatus);
  }

  const { lang } = EmailSubscriptionSchema.parse(event.body);
  if (!email || !username) return ok(409, { error: 'email_unavailable' });
  await deps.emailSubs.upsert({ ownerId, username, lang, updatedAt: nowIso() });
  return ok(204, null);
}
