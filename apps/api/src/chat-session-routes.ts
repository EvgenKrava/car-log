import {
  PostMessageRequestSchema, RenameSessionRequestSchema, ChatAttachmentPresignRequestSchema,
  maxScanSize, type ChatSession, type ChatMessageView, type StoredChatMessage, type ChatAction,
} from '@carlog/contracts';
import {
  CarNotFoundError, newChatSession, appendMessage, nowIso,
  type CarRepository, type EventRepository, type ReminderRepository,
  type ChatSessionRepository, type ChatSessionRecord, type PhotoStorage, type ProofRepository,
} from '@carlog/domain';
import type { Car } from '@carlog/contracts';
import type { AiRuns } from '@onlytools/ai-chat/server';
import { channelOf } from './chat-worker';
import { deleteEventCascade } from './event-delete';
import { ok, type ApiResult } from './errors';
import type { ApiEvent } from './router';

export type ChatDeps = {
  cars: CarRepository;
  events: EventRepository;
  reminders: ReminderRepository;
  proofs: ProofRepository;   // needed to cascade a confirmed event delete
  sessions: ChatSessionRepository;
  storage: PhotoStorage;
  runs: Pick<AiRuns, 'start' | 'current' | 'stop' | 'retry' | 'forget'>;
  newId: () => string;
};

const ext = (contentType: string): string => (contentType === 'application/pdf' ? 'pdf' : contentType.split('/')[1] ?? 'bin');

// Hydrate stored attachment refs into display views with short-lived signed GET urls.
async function toSessionView(session: ChatSessionRecord, storage: PhotoStorage): Promise<ChatSession> {
  const messages: ChatMessageView[] = await Promise.all(session.messages.map(async (m) => ({
    role: m.role,
    content: m.content,
    attachments: await Promise.all(m.attachments.map(async (a) => ({ ...a, url: await storage.presignGet(a.key) }))),
    actions: m.actions,
    createdAt: m.createdAt,
  })));
  return {
    id: session.id, carId: session.carId, ownerId: session.ownerId, title: session.title,
    messages, createdAt: session.createdAt, updatedAt: session.updatedAt,
  };
}

// The same question is already waiting at the end: its answer failed or could not be started.
function isUnanswered(session: ChatSessionRecord, question: StoredChatMessage): boolean {
  const last = session.messages.at(-1);
  return last?.role === 'user' && last.content === question.content
    && last.attachments.length === 0 && question.attachments.length === 0;
}

// Handles /cars/{carId}/chat* ; returns null if not matched.
export async function handleChatRoute(
  deps: ChatDeps, event: ApiEvent, ownerId: string, carId: string,
): Promise<ApiResult | null> {
  const { method, path, pathParams, body } = event;
  const base = `/cars/${carId}/chat`;
  if (!path.startsWith(base)) return null;

  const car: Car | null = await deps.cars.getById(ownerId, carId);
  if (!car) throw new CarNotFoundError(carId);

  // POST /chat/attachments/presign
  if (path === `${base}/attachments/presign` && method === 'POST') {
    const req = ChatAttachmentPresignRequestSchema.parse(body);
    const key = `chat/${ownerId}/${carId}/${deps.newId()}.${ext(req.contentType)}`;
    const upload = await deps.storage.presignUpload(key, req.contentType, maxScanSize(req.contentType));
    return ok(200, { key, upload });
  }

  const sessionsBase = `${base}/sessions`;

  // GET /chat/sessions  |  POST /chat/sessions
  if (path === sessionsBase && method === 'GET') {
    return ok(200, await deps.sessions.listByCar(ownerId, carId));
  }
  if (path === sessionsBase && method === 'POST') {
    const session = await deps.sessions.create(newChatSession(ownerId, carId, deps.newId(), nowIso()));
    return ok(201, await toSessionView(session, deps.storage));
  }

  const sid = pathParams.sid;
  if (!sid) return ok(404, { error: 'NoRoute' });
  const sessionPath = `${sessionsBase}/${sid}`;
  const runRef = { owner: ownerId, channel: channelOf({ carId, sid }) };
  const loadSession = async (): Promise<ChatSessionRecord | null> => deps.sessions.getById(ownerId, carId, sid);

  // GET /chat/sessions/{sid}
  if (path === sessionPath && method === 'GET') {
    const session = await loadSession();
    if (!session) return ok(404, { error: 'NotFound', message: 'session not found' });
    return ok(200, await toSessionView(session, deps.storage));
  }

  // PUT /chat/sessions/{sid}  (rename)
  if (path === sessionPath && method === 'PUT') {
    const { title } = RenameSessionRequestSchema.parse(body);
    const session = await loadSession();
    if (!session) return ok(404, { error: 'NotFound', message: 'session not found' });
    const renamed = await deps.sessions.save({ ...session, title, updatedAt: nowIso() });
    return ok(200, await toSessionView(renamed, deps.storage));
  }

  // DELETE /chat/sessions/{sid}
  if (path === sessionPath && method === 'DELETE') {
    await deps.sessions.delete(ownerId, carId, sid);
    // An answer still being written stops at its next step and is not saved.
    await deps.runs.forget(runRef);
    return ok(204, null);
  }

  // POST /chat/sessions/{sid}/messages
  if (path === `${sessionPath}/messages` && method === 'POST') {
    const req = PostMessageRequestSchema.parse(body);
    const session = await loadSession();
    if (!session) return ok(404, { error: 'NotFound', message: 'session not found' });

    // Attachment keys must live under this owner's + car's chat prefix (defends against a
    // caller pointing at someone else's S3 object).
    const prefix = `chat/${ownerId}/${carId}/`;
    if (req.attachments.some((a) => !a.key.startsWith(prefix))) {
      return ok(400, { error: 'ValidationError', message: 'invalid attachment key' });
    }

    const userMsg: StoredChatMessage = { role: 'user', content: req.content, attachments: req.attachments, actions: [], createdAt: nowIso() };
    const run = await deps.runs.start(runRef, {
      input: null,
      requestId: req.requestId,
      before: async () => {
        // Re-read once the conversation is reserved: an answer may have just been added.
        const current = await loadSession();
        if (current && !isUnanswered(current, userMsg)) await deps.sessions.save(appendMessage(current, userMsg, nowIso()));
      },
    });
    const saved = await loadSession();
    if (!saved) return ok(404, { error: 'NotFound', message: 'session not found' });
    return ok(202, { run, session: await toSessionView(saved, deps.storage) });
  }

  // GET /chat/sessions/{sid}/run: the answer in the making
  if (path === `${sessionPath}/run` && method === 'GET') {
    return ok(200, { run: await deps.runs.current(runRef) });
  }
  if (path === `${sessionPath}/run/stop` && method === 'POST') {
    await deps.runs.stop(runRef);
    return ok(204, null);
  }
  if (path === `${sessionPath}/run/retry` && method === 'POST') {
    const run = await deps.runs.retry(runRef);
    return run ? ok(202, { run }) : ok(409, { error: 'Conflict', message: 'nothing to repeat' });
  }

  // POST /chat/sessions/{sid}/actions/{aid}/confirm | /decline
  const aid = pathParams.aid;
  if (aid && method === 'POST'
      && (path === `${sessionPath}/actions/${aid}/confirm` || path === `${sessionPath}/actions/${aid}/decline`)) {
    const confirm = path.endsWith('/confirm');
    const session = await loadSession();
    if (!session) return ok(404, { error: 'NotFound', message: 'session not found' });

    const msgIdx = session.messages.findIndex((m) => m.actions.some((a) => a.id === aid));
    const action = msgIdx >= 0 ? session.messages[msgIdx]!.actions.find((a) => a.id === aid) : undefined;
    if (!action) return ok(404, { error: 'NotFound', message: 'action not found' });
    // Only a pending action can be resolved — this makes confirm idempotent-safe rather
    // than deleting twice on a double tap.
    if (action.status !== 'pending' || !action.pending) {
      return ok(409, { error: 'Conflict', message: 'action is already resolved' });
    }

    let next: ChatAction;
    if (!confirm) {
      next = { ...action, status: 'declined' };
    } else {
      const { target, entityId } = action.pending;
      if (target === 'reminder') {
        const existing = await deps.reminders.getById(ownerId, carId, entityId);
        if (!existing) return ok(404, { error: 'NotFound', message: 'reminder not found' });
        await deps.reminders.delete(ownerId, carId, entityId);
      } else {
        const existing = await deps.events.getById(ownerId, carId, entityId);
        if (!existing) return ok(404, { error: 'NotFound', message: 'event not found' });
        await deleteEventCascade(
          { events: deps.events, proofs: deps.proofs, storage: deps.storage },
          ownerId, carId, entityId,
        );
      }
      next = { ...action, status: 'done' };
    }

    // Re-read rather than rewrite `session`: the background worker can save an answer inside
    // this route's own delete round-trips above, and saving off the pre-delete snapshot would
    // silently drop it. Mirror of the worker's own re-read.
    const freshSession = await loadSession();
    // The session vanished entirely while we were mutating the entity — nothing left to
    // attach the status flip to; the entity delete already happened, so 404 is honest here
    // (same as the initial read would have produced had it raced the same way).
    if (!freshSession) return ok(404, { error: 'NotFound', message: 'session not found' });

    const freshMsgIdx = freshSession.messages.findIndex((m) => m.actions.some((a) => a.id === aid));
    if (freshMsgIdx < 0) {
      // The action's carrying message fell off the fresh record (e.g. a concurrent turn's
      // SESSION_MESSAGE_CAP slice dropped it while we were deleting). The entity operation
      // already happened and must not be undone — save nothing extra, just hand back the
      // fresh view; there is simply no action row left to flip.
      return ok(200, await toSessionView(freshSession, deps.storage));
    }

    const messages = freshSession.messages.map((m, i) => (i === freshMsgIdx
      ? { ...m, actions: m.actions.map((a) => (a.id === aid ? next : a)) }
      : m));
    const saved = await deps.sessions.save({ ...freshSession, messages, updatedAt: nowIso() });
    return ok(200, await toSessionView(saved, deps.storage));
  }

  return null;
}
