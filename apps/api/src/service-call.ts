import type { ApiEvent } from './router';
import { ADMIN_GROUP } from './admin-guard';

/**
 * A call from another Only Tools service that acts for one signed-in person.
 *
 * It arrives as a direct Lambda invoke, so IAM is the only gate: only roles that are given
 * `lambda:InvokeFunction` on this function can send one (today the Assistant worker). The caller
 * names the person (`sub`) and passes that person's groups from the shared pool. The app keeps
 * its own rules on top: only the routes in SERVICE_ROUTES, and never admin rights.
 */
export type ServiceCall = {
  kind: 'onlytools.service-call';
  v: 1;
  caller: string;
  sub: string;
  groups: string[];
  method: string;
  path: string;
  query?: Record<string, string>;
  body?: unknown;
};

export type ServiceResult = { status: number; body: unknown };

type ServiceRoute = { method: string; pattern: RegExp; params: string[] };

const ID = '([0-9a-fA-F-]{36})';

/** What another service may do for a person. Nothing under /admin, /me, /import or sharing. */
export const SERVICE_ROUTES: ServiceRoute[] = [
  { method: 'GET', pattern: /^\/cars$/, params: [] },
  { method: 'GET', pattern: new RegExp(`^/cars/${ID}$`), params: ['id'] },
  { method: 'PUT', pattern: new RegExp(`^/cars/${ID}$`), params: ['id'] },
  { method: 'GET', pattern: new RegExp(`^/cars/${ID}/events$`), params: ['id'] },
  { method: 'POST', pattern: new RegExp(`^/cars/${ID}/events$`), params: ['id'] },
  { method: 'DELETE', pattern: new RegExp(`^/cars/${ID}/events/${ID}$`), params: ['id', 'eventId'] },
  { method: 'GET', pattern: new RegExp(`^/cars/${ID}/reminders$`), params: ['id'] },
  { method: 'POST', pattern: new RegExp(`^/cars/${ID}/reminders$`), params: ['id'] },
  { method: 'DELETE', pattern: new RegExp(`^/cars/${ID}/reminders/${ID}$`), params: ['id', 'reminderId'] },
  { method: 'POST', pattern: new RegExp(`^/cars/${ID}/reminders/${ID}/complete$`), params: ['id', 'reminderId'] },
];

export const isServiceCall = (e: unknown): e is ServiceCall =>
  typeof e === 'object' && e !== null && (e as { kind?: unknown }).kind === 'onlytools.service-call';

/** The ApiEvent the router sees, or null when the call is not allowed. */
export function serviceApiEvent(call: ServiceCall): ApiEvent | null {
  if (call.v !== 1 || typeof call.sub !== 'string' || !call.sub) return null;
  const method = String(call.method).toUpperCase();
  for (const r of SERVICE_ROUTES) {
    if (r.method !== method) continue;
    const m = r.pattern.exec(call.path);
    if (!m) continue;
    const pathParams: Record<string, string> = {};
    r.params.forEach((name, i) => { pathParams[name] = m[i + 1] as string; });
    return {
      method,
      path: call.path,
      ownerId: call.sub,
      username: null,
      // A service never acts with admin rights, whatever the person has.
      groups: (Array.isArray(call.groups) ? call.groups.map(String) : []).filter((g) => g !== ADMIN_GROUP),
      pathParams,
      queryParams: call.query ?? {},
      body: call.body ?? null,
    };
  }
  return null;
}

export function serviceResult(statusCode: number, body: string): ServiceResult {
  let parsed: unknown = null;
  try { parsed = body ? JSON.parse(body) : null; } catch { parsed = body; }
  return { status: statusCode, body: parsed };
}
