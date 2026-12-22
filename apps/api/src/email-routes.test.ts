import { beforeEach, describe, expect, it } from 'vitest';
import { handleEmailRoute, type EmailDeps } from './email-routes';
import { InMemoryEmailSubscriptionRepository } from './in-memory-email-subscription-repository';
import type { ApiEvent } from './router';

const OWNER = 'owner-1';
const req = (method: string, body: unknown = null, username: string | null = 'user-1'): ApiEvent => ({
  method, path: '/email/subscription', ownerId: OWNER, username, groups: [], pathParams: {}, queryParams: {}, body,
});

describe('email subscription routes', () => {
  let deps: EmailDeps & { emailSubs: InMemoryEmailSubscriptionRepository };
  const call = async (e: ApiEvent) => {
    const res = (await handleEmailRoute(deps, e, OWNER))!;
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) as unknown : null };
  };
  beforeEach(() => {
    deps = { emailSubs: new InMemoryEmailSubscriptionRepository(), emailEnabled: true, verifiedEmail: async (u) => `${u}@example.com` };
  });

  it('turns letters on and off, always for the signed-in account', async () => {
    expect((await call(req('GET'))).body).toEqual({ available: true, enabled: false, email: 'user-1@example.com' });
    expect((await call(req('POST', { lang: 'uk', email: 'victim@example.com' }))).status).toBe(204);
    expect((await call(req('GET'))).body).toEqual({ available: true, enabled: true, email: 'user-1@example.com', lang: 'uk' });
    expect(JSON.stringify(await deps.emailSubs.listAll())).not.toContain('@example.com');
    expect((await call(req('DELETE'))).status).toBe(204);
    expect(await deps.emailSubs.listAll()).toEqual([]);
  });

  it('a language change keeps what was already emailed', async () => {
    await call(req('POST', { lang: 'uk' }));
    await deps.emailSubs.saveEmailed(OWNER, { 'c#r': 'overdue@2026-08-01' });
    await call(req('POST', { lang: 'ru' }));
    expect(await deps.emailSubs.get(OWNER)).toMatchObject({ lang: 'ru', emailed: { 'c#r': 'overdue@2026-08-01' } });
  });

  it('is unavailable while sending is off or the email is not verified, but can still be turned off', async () => {
    await call(req('POST', { lang: 'uk' }));
    for (const off of [{ emailEnabled: false }, { verifiedEmail: async () => null }]) {
      const saved = deps;
      deps = { ...deps, ...off };
      expect((await call(req('GET'))).body).toEqual({ available: false, enabled: false });
      expect((await call(req('POST', { lang: 'uk' }))).status).toBe(409);
      deps = saved;
    }
    deps = { ...deps, emailEnabled: false };
    expect((await call(req('DELETE'))).status).toBe(204);
    expect(await deps.emailSubs.listAll()).toEqual([]);
  });

  it('rejects an unknown language', async () => {
    await expect(handleEmailRoute(deps, req('POST', { lang: 'de' }), OWNER)).rejects.toThrow();
  });
});
