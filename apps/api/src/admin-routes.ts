import { TestAiSettingsSchema, UpdateAiSettingsSchema } from '@carlog/contracts';
import { ok, type ApiResult } from './errors';
import type { ApiEvent } from './router';
import { isAdmin } from './admin-guard';
import { requireAdmin, ForbiddenError, type AdminActor } from './admin-service';
import {
  getAiSettings, updateAiSettings, testAiSettings, NoAnthropicKeyError, type AiSettingsDeps,
} from './ai-settings-service';

export type AdminRouteDeps = {
  // App-wide AI provider/model choice and the Claude API key.
  ai: AiSettingsDeps;
};

// Users, roles, costs and errors live in the shared Only Tools admin (onlytools.click/admin);
// CarLog keeps only its own AI settings.
// Returns undefined for non-/admin paths so the main router can continue.
export async function handleAdminRoute(deps: AdminRouteDeps, event: ApiEvent): Promise<ApiResult | undefined> {
  const { method, path, ownerId, groups, body } = event;
  if (!path.startsWith('/admin/')) return undefined;

  const actor: AdminActor = { sub: ownerId ?? '', isAdmin: isAdmin(groups) };

  try {
    if (path === '/admin/ai-settings' && method === 'GET') {
      return ok(200, await getAiSettings(deps.ai, actor));
    }
    if (path === '/admin/ai-settings' && method === 'PUT') {
      requireAdmin(actor); // 403 before the body is validated
      return ok(200, await updateAiSettings(deps.ai, actor, UpdateAiSettingsSchema.parse(body)));
    }
    if (path === '/admin/ai-settings/test' && method === 'POST') {
      requireAdmin(actor); // 403 before the body is validated
      return ok(200, await testAiSettings(deps.ai, actor, TestAiSettingsSchema.parse(body)));
    }
    return ok(404, { error: 'Not found' });
  } catch (e) {
    if (e instanceof ForbiddenError) return ok(403, { error: 'Forbidden' });
    if (e instanceof NoAnthropicKeyError) return ok(400, { error: 'NoAnthropicKey', message: e.message });
    throw e;
  }
}
