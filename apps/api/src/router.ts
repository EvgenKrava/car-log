import { CreateCarSchema, SetSharingSchema } from '@carlog/contracts';
import { CarNotFoundError, createCar, nowIso, consumeQuota, assertCanAddCar, consumeMonthlyScan, planOf, DEFAULT_PLAN_LIMITS, type PlanLimits, type CarRepository, type PhotoStorage, type EventRepository, type ProofRepository, type LlmProvider, type ReminderRepository, type ChatSessionRepository, type UsageQuota, type UserDataRepository } from '@carlog/domain';
import { ok, withErrorHandling, type ApiResult } from './errors';
import { handleEventRoute } from './event-routes';
import { handleReminderRoute } from './reminder-routes';
import { handleChatRoute } from './chat-session-routes';
import { handleTranscribeRoute } from './transcribe-route';
import type { TranscribeProvider } from './transcribe-provider';
import { handleImportRoute } from './llm-routes';
import { handleImportJobRoute } from './import-job-routes';
import { handleImportCarRoute } from './import-car-route';
import { handlePushRoute } from './push-routes';
import { handleScanRoute } from './scan-routes';
import { handleAdminRoute } from './admin-routes';
import type { AiSettingsDeps } from './ai-settings-service';
import { handlePublicRoute } from './public-routes';
import { handleSharePageRoute } from './share-page-route';
import { handleMeRoute } from './me-routes';
import { quotaKindFor } from './quota-gate';
import { hasAccess, isAdmin } from './admin-guard';
import type { ImportJobRepository } from './import-job-repository';
import type { ImportWorkPayload } from './import-worker';
import type { CognitoUserAdmin } from './cognito-user-admin';
import type { MetricsPort } from './cloudwatch-metrics';
import type { PushSubscriptionRepository } from './push-subscription-repository';

export type ApiEvent = {
  method: string;
  path: string;
  ownerId: string | null;
  // Cognito username (access-token `username` claim) — needed for AdminDeleteUser.
  username: string | null;
  groups: string[];
  pathParams: Record<string, string>;
  queryParams: Record<string, string>;
  body: unknown;
};

export type RouteDeps = {
  cars: CarRepository; storage: PhotoStorage;
  events: EventRepository; proofs: ProofRepository; reminders: ReminderRepository; llm: LlmProvider;
  sessions: ChatSessionRepository;
  transcriber: TranscribeProvider;
  importJobs: ImportJobRepository;
  enqueueImport: (p: ImportWorkPayload) => Promise<void>;
  loadScanBase64: (key: string) => Promise<string | null>;
  /** The web app's app.html, served with link-preview tags on /s/{carId}; null when unreadable. */
  loadAppShell: () => Promise<string | null>;
  webOrigin: string;
  newId: () => string;
  adminUsers: CognitoUserAdmin;
  metrics: MetricsPort;
  apiId: string;
  pushSubs: PushSubscriptionRepository;
  quota: UsageQuota;
  userData: UserDataRepository;
  aiSettings: AiSettingsDeps;
  claimLegacy: (sub: string, username: string) => Promise<number>;
  /** Free / Plus limits (SSM /onlytools/plans/limits); defaults when absent. */
  planLimits?: () => Promise<PlanLimits>;
};

export function route(deps: RouteDeps, event: ApiEvent): Promise<ApiResult> {
  return withErrorHandling(async () => {
    const { method, path, ownerId, pathParams, body } = event;

    if (path.startsWith('/public/')) {
      const result = await handlePublicRoute(
        { cars: deps.cars, events: deps.events },
        event,
      );
      if (result) return result;
    }

    if (path.startsWith('/s/')) {
      const result = await handleSharePageRoute(
        { cars: deps.cars, events: deps.events, loadAppShell: deps.loadAppShell, webOrigin: deps.webOrigin },
        event,
      );
      if (result) return result;
    }

    if (!ownerId) return ok(401, { error: 'Unauthorized' });
    // Signed in with Only Tools but CarLog is not granted to this account.
    if (!hasAccess(event.groups)) return ok(403, { error: 'no_access' });
    const id = pathParams.id;

    // Metered operations consume the caller's daily quota before any handler runs.
    const kind = quotaKindFor(method, path);
    if (kind) await consumeQuota(deps.quota, ownerId, kind, isAdmin(event.groups));
    // Plan allowance: receipt scans per month (admins are not limited).
    if (method === 'POST' && path === '/import/scan' && !isAdmin(event.groups)) {
      const limits = deps.planLimits ? await deps.planLimits() : DEFAULT_PLAN_LIMITS;
      await consumeMonthlyScan(deps.quota, ownerId, planOf(event.groups, limits), limits);
    }

    if (path === '/me') {
      const result = await handleMeRoute(
        { cars: deps.cars, storage: deps.storage, userData: deps.userData, identity: deps.adminUsers, claimLegacy: deps.claimLegacy },
        event, ownerId,
      );
      if (result) return result;
    }

    if (path.startsWith('/admin/')) {
      const result = await handleAdminRoute(
        {
          users: deps.adminUsers, metrics: deps.metrics, events: deps.events, apiId: deps.apiId,
          cars: deps.cars, storage: deps.storage, userData: deps.userData, ai: deps.aiSettings,
        },
        event,
      );
      if (result) return result;
    }

    if (path === '/import/extract') {
      const result = await handleImportRoute(deps, event, ownerId);
      if (result) return result;
    }

    if (path.startsWith('/import/scan')) {
      const result = await handleScanRoute(
        { cars: deps.cars, events: deps.events, storage: deps.storage, llm: deps.llm, loadScanBase64: deps.loadScanBase64, newId: deps.newId },
        event, ownerId,
      );
      if (result) return result;
    }

    if (path === '/push/subscription') {
      const result = await handlePushRoute({ pushSubs: deps.pushSubs }, event, ownerId);
      if (result) return result;
    }

    if (path === '/import/car') {
      const result = await handleImportCarRoute(
        { cars: deps.cars, events: deps.events, reminders: deps.reminders },
        event, ownerId,
      );
      if (result) return result;
    }

    if (path.startsWith('/import/')) {
      const result = await handleImportJobRoute(
        { cars: deps.cars, jobs: deps.importJobs, storage: deps.storage, enqueueImport: deps.enqueueImport, newId: deps.newId },
        event, ownerId,
      );
      if (result) return result;
    }

    if (id && path.startsWith(`/cars/${id}/events`)) {
      const result = await handleEventRoute(deps, event, ownerId, id);
      if (result) return result;
    }

    if (id && path.startsWith(`/cars/${id}/reminders`)) {
      const result = await handleReminderRoute({ cars: deps.cars, reminders: deps.reminders }, event, ownerId, id);
      if (result) return result;
    }

    if (id && path === `/cars/${id}/chat/transcribe`) {
      const result = await handleTranscribeRoute({ cars: deps.cars, transcriber: deps.transcriber }, event, ownerId, id);
      if (result) return result;
    }

    if (id && path.startsWith(`/cars/${id}/chat`)) {
      const result = await handleChatRoute(
        {
          cars: deps.cars, events: deps.events, reminders: deps.reminders, sessions: deps.sessions,
          proofs: deps.proofs,
          storage: deps.storage, llm: deps.llm, loadS3Base64: deps.loadScanBase64, newId: deps.newId,
        },
        event, ownerId, id,
      );
      if (result) return result;
    }

    if (path === '/cars' && method === 'GET') return ok(200, await deps.cars.listByOwner(ownerId));
    if (path === '/cars' && method === 'POST') {
      const input = CreateCarSchema.parse(body);
      if (!isAdmin(event.groups)) {
        const limits = deps.planLimits ? await deps.planLimits() : DEFAULT_PLAN_LIMITS;
        assertCanAddCar((await deps.cars.listByOwner(ownerId)).length, planOf(event.groups, limits), limits);
      }
      const car = createCar(ownerId, input);
      return ok(201, await deps.cars.create(car));
    }
    if (id && path === `/cars/${id}/sharing` && method === 'PUT') {
      const { shared, settings } = SetSharingSchema.parse(body);
      return ok(200, await deps.cars.setShared(ownerId, id, shared, settings));
    }
    if (id && path === `/cars/${id}` && method === 'PUT') {
      const input = CreateCarSchema.parse(body);
      const existing = await deps.cars.getById(ownerId, id);
      if (!existing) throw new CarNotFoundError(id);
      const mileageUpdatedAt = input.mileage !== existing.mileage ? nowIso() : undefined;
      return ok(200, await deps.cars.update(ownerId, id, input, mileageUpdatedAt));
    }
    if (id && path === `/cars/${id}` && method === 'DELETE') { await deps.cars.delete(ownerId, id); return ok(204, null); }
    if (id && path === `/cars/${id}` && method === 'GET') {
      const car = await deps.cars.getById(ownerId, id);
      if (!car) throw new CarNotFoundError(id);
      return ok(200, car);
    }
    return ok(404, { error: 'NoRoute' });
  });
}
