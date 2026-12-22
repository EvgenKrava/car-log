import { describe, it, expect } from 'vitest';
import { handleAdminRoute, type AdminRouteDeps } from './admin-routes';
import type { ApiEvent } from './router';
import { inMemoryAiSettingsDeps } from './in-memory-ai-settings';

const deps = (): AdminRouteDeps => ({ ai: inMemoryAiSettingsDeps() });
const base = (over: Partial<ApiEvent>): ApiEvent => ({
  method: 'GET', path: '/admin/ai-settings', ownerId: 'caller', username: 'caller', groups: ['carlog-admin'],
  pathParams: {}, queryParams: {}, body: null, ...over,
});

describe('handleAdminRoute', () => {
  it('returns undefined for non-admin paths', async () => {
    expect(await handleAdminRoute(deps(), base({ path: '/cars' }))).toBeUndefined();
  });
  it.each(['/admin/users', '/admin/metrics'])('404s %s, which moved to the Only Tools admin', async (path) => {
    expect((await handleAdminRoute(deps(), base({ path })))?.statusCode).toBe(404);
  });
});

describe('AI settings routes', () => {
  const KEY = `sk-ant-api03-${'k'.repeat(36)}WXYZ`;

  it('403s a non-admin on every AI settings route, before validating the body', async () => {
    for (const ev of [
      { method: 'GET', path: '/admin/ai-settings' },
      { method: 'PUT', path: '/admin/ai-settings', body: { provider: 'nope' } },
      { method: 'POST', path: '/admin/ai-settings/test', body: null },
    ]) {
      const res = await handleAdminRoute(deps(), base({ ...ev, groups: [] }));
      expect(res?.statusCode).toBe(403);
    }
  });

  it('saves a key and never returns it', async () => {
    const res = await handleAdminRoute(deps(), base({
      method: 'PUT', path: '/admin/ai-settings',
      body: { provider: 'anthropic', model: 'claude-haiku-5-5', anthropicApiKey: KEY },
    }));
    expect(res?.statusCode).toBe(200);
    expect(res!.body).not.toContain(KEY);
    expect(JSON.parse(res!.body).anthropicKey.hint).toBe('WXYZ');
  });

  it('400s switching to the Claude API with no key', async () => {
    const res = await handleAdminRoute(deps(), base({
      method: 'PUT', path: '/admin/ai-settings', body: { provider: 'anthropic', model: 'claude-haiku-5-5' },
    }));
    expect(res?.statusCode).toBe(400);
    expect(JSON.parse(res!.body).error).toBe('NoAnthropicKey');
  });

  it('runs a connection test for an admin', async () => {
    const res = await handleAdminRoute(deps(), base({
      method: 'POST', path: '/admin/ai-settings/test', body: { provider: 'bedrock', model: 'claude-haiku-4-5' },
    }));
    expect(res?.statusCode).toBe(200);
    expect(JSON.parse(res!.body).ok).toBe(true);
  });
});
