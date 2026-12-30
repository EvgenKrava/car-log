import { describe, expect, it, beforeEach, vi } from 'vitest';
import { AiBusyError } from '@onlytools/ai-chat/server';
import type { Car, ChatRun, ChatSession, ChatAction } from '@carlog/contracts';
import type { ChatSessionRecord, LlmProvider, ChatTurnResult } from '@carlog/domain';
import { LlmUnavailableError } from './llm-errors';
import { InMemoryCarRepository } from './in-memory-car-repository';
import { InMemoryEventRepository } from './in-memory-event-repository';
import { InMemoryReminderRepository } from './in-memory-reminder-repository';
import { InMemoryChatSessionRepository } from './in-memory-chat-session-repository';
import { InMemoryProofRepository } from './in-memory-proof-repository';
import { InMemoryLlmProvider } from './in-memory-llm-provider';
import { handleChatRoute, type ChatDeps } from './chat-session-routes';
import { inMemoryChatRuns } from './in-memory-chat-runs';
import { toModelMessages, type ChatWorkerDeps } from './chat-worker';
import type { ApiEvent } from './router';

const OWNER = 'owner-1';
const CAR_ID = '33333333-3333-4333-8333-333333333333';
const SID = '55555555-5555-4555-8555-555555555555';
const AID = '66666666-6666-4666-8666-666666666666';
const RID = '77777777-7777-4777-8777-777777777777';

const car: Car = {
  id: CAR_ID, ownerId: OWNER, make: 'VW', model: 'Golf', year: 2018, mileage: 90000,
  fuelType: 'diesel', engineVolume: undefined, nickname: undefined, vin: undefined,
  licensePlate: undefined, createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z', mileageUpdatedAt: '2024-01-01T00:00:00.000Z', shared: false,
};

// A stub storage: chat attachments are not exercised by these tests.
const storage = {
  presignUpload: async () => ({ url: 'https://example.test/', fields: { key: 'k' } }),
  presignGet: async () => 'https://example.test/get',
  exists: async () => true,
  deleteObject: async () => undefined,
  copyObject: async () => undefined,
  deletePrefix: async () => 0,
};

const pendingAction: ChatAction = {
  id: AID, kind: 'delete_reminder', status: 'pending',
  summary: 'Delete reminder: Oil change', entityId: RID,
  pending: { target: 'reminder', entityId: RID },
};

const post = (path: string): ApiEvent => ({
  method: 'POST', path, ownerId: OWNER, username: null, groups: [],
  pathParams: { id: CAR_ID, sid: SID, aid: AID }, queryParams: {}, body: null,
});

// A counter-based unique id generator, valid-UUID-shaped so it satisfies the contract's
// `z.string().uuid()` fields. A fixed `() => AID` would collide with the pending action's
// own (explicitly-seeded) id the moment a test's turn creates a new entity/action —
// masking bugs that only show up when ids genuinely differ.
const makeNewId = (): () => string => {
  let n = 0;
  return () => `10000000-0000-4000-8000-${String(n++).padStart(12, '0')}`;
};

describe('chat action confirm/decline', () => {
  let deps: ChatDeps;
  let worker: ChatWorkerDeps;
  let chat: ReturnType<typeof inMemoryChatRuns>;
  let reminders: InMemoryReminderRepository;
  let sessions: InMemoryChatSessionRepository;

  const seedSession = async (action: ChatAction) => {
    const record: ChatSessionRecord = {
      id: SID, carId: CAR_ID, ownerId: OWNER, title: 'chat',
      messages: [
        { role: 'user', content: 'delete it', attachments: [], actions: [], createdAt: '2026-08-04T10:00:00.000Z' },
        { role: 'assistant', content: 'awaiting confirmation', attachments: [], actions: [action], createdAt: '2026-08-04T10:00:01.000Z' },
      ],
      createdAt: '2026-08-04T10:00:00.000Z', updatedAt: '2026-08-04T10:00:01.000Z',
    };
    await sessions.create(record);
  };

  beforeEach(async () => {
    const cars = new InMemoryCarRepository();
    await cars.create(car);
    reminders = new InMemoryReminderRepository();
    await reminders.create({
      id: RID, carId: CAR_ID, ownerId: OWNER, title: 'Oil change', category: 'oil_change',
      dueMileage: 100000, notes: undefined,
      createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z',
    });
    sessions = new InMemoryChatSessionRepository();
    const events = new InMemoryEventRepository();
    const newId = makeNewId();
    worker = { cars, events, reminders, sessions, llm: new InMemoryLlmProvider(null), loadS3Base64: async () => null, newId };
    chat = inMemoryChatRuns(() => worker);
    deps = {
      cars, events, reminders, sessions, runs: chat.runs,
      proofs: new InMemoryProofRepository(), storage,
      // Counter-based: AID is seeded explicitly wherever a test needs a KNOWN id (the
      // pending action itself), never relied upon as newId's output — see makeNewId above.
      newId,
    };
  });

  it('confirm performs the delete and marks the action done', async () => {
    await seedSession(pendingAction);
    const res = await handleChatRoute(deps, post(`/cars/${CAR_ID}/chat/sessions/${SID}/actions/${AID}/confirm`), OWNER, CAR_ID);
    expect(res?.statusCode).toBe(200);
    const session = JSON.parse(res!.body) as ChatSession;
    expect(session.messages[1]!.actions[0]!.status).toBe('done');
    expect(await reminders.getById(OWNER, CAR_ID, RID)).toBeNull();
  });

  it('decline leaves the entity alone and marks the action declined', async () => {
    await seedSession(pendingAction);
    const res = await handleChatRoute(deps, post(`/cars/${CAR_ID}/chat/sessions/${SID}/actions/${AID}/decline`), OWNER, CAR_ID);
    expect(res?.statusCode).toBe(200);
    const session = JSON.parse(res!.body) as ChatSession;
    expect(session.messages[1]!.actions[0]!.status).toBe('declined');
    expect(await reminders.getById(OWNER, CAR_ID, RID)).not.toBeNull();
  });

  it('a second confirm is a 409, not a second delete', async () => {
    await seedSession(pendingAction);
    const path = `/cars/${CAR_ID}/chat/sessions/${SID}/actions/${AID}/confirm`;

    const deleteSpy = vi.spyOn(reminders, 'delete');
    expect((await handleChatRoute(deps, post(path), OWNER, CAR_ID))?.statusCode).toBe(200);
    const again = await handleChatRoute(deps, post(path), OWNER, CAR_ID);
    expect(again?.statusCode).toBe(409);
    // Finding 8: the 409 alone doesn't prove the second confirm skipped the delete call —
    // assert the repository was only ever asked to delete once.
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });

  it('an unknown action id is a 404', async () => {
    await seedSession({ ...pendingAction, id: '88888888-8888-4888-8888-888888888888' });
    const res = await handleChatRoute(deps, post(`/cars/${CAR_ID}/chat/sessions/${SID}/actions/${AID}/confirm`), OWNER, CAR_ID);
    expect(res?.statusCode).toBe(404);
  });

  it('confirming an already-declined action is a 409', async () => {
    await seedSession({ ...pendingAction, status: 'declined' });
    const res = await handleChatRoute(deps, post(`/cars/${CAR_ID}/chat/sessions/${SID}/actions/${AID}/confirm`), OWNER, CAR_ID);
    expect(res?.statusCode).toBe(409);
  });

  it('confirming a pending action whose entity no longer exists under this owner is a 404, and does not delete', async () => {
    // Finding 4: the getById + 404 guard before reminders.delete is unexercised by any
    // existing test — deleting that guard left the whole suite green. Point the pending
    // action's entityId at a reminder id that was never created (simplest foreign/missing
    // case) and confirm the route 404s instead of calling delete on a non-existent row.
    const missingId = '99999999-9999-4999-8999-999999999999';
    await seedSession({
      ...pendingAction, entityId: missingId, pending: { target: 'reminder', entityId: missingId },
    });
    const deleteSpy = vi.spyOn(reminders, 'delete');
    const res = await handleChatRoute(deps, post(`/cars/${CAR_ID}/chat/sessions/${SID}/actions/${AID}/confirm`), OWNER, CAR_ID);
    expect(res?.statusCode).toBe(404);
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  const empty: ChatSessionRecord = {
    id: SID, carId: CAR_ID, ownerId: OWNER, title: '', messages: [],
    createdAt: '2026-08-04T10:00:00.000Z', updatedAt: '2026-08-04T10:00:00.000Z',
  };
  const SESSION = `/cars/${CAR_ID}/chat/sessions/${SID}`;
  const call = (path: string, method = 'POST', body: unknown = null) =>
    handleChatRoute(deps, { ...post(path), method, body }, OWNER, CAR_ID);
  const ask = (content: string, requestId?: string) => call(`${SESSION}/messages`, 'POST', { content, requestId });
  const currentRun = async () => (JSON.parse((await call(`${SESSION}/run`, 'GET'))!.body) as { run: ChatRun | null }).run;
  const stored = async () => (await sessions.getById(OWNER, CAR_ID, SID))!.messages;
  const provider = (chatTurn: LlmProvider['chatTurn']): LlmProvider => ({
    extractEvents: async () => null, extractEventsFromDocument: async () => null, chatTurn,
  });
  const gate = () => {
    let open!: () => void;
    const opened = new Promise<void>((resolve) => { open = resolve; });
    return { open, opened };
  };
  const createReminder: ChatTurnResult = {
    text: '', raw: { r: 1 },
    toolCalls: [{ id: 'tu1', name: 'create_reminder', input: { title: 'From chat', category: 'other', dueMileage: 150000 } }],
  };

  it('keeps the question when the provider is down, and a retry answers it', async () => {
    await sessions.create(empty);
    worker.llm = new InMemoryLlmProvider(null, new LlmUnavailableError());
    expect((await ask('hello'))?.statusCode).toBe(202);
    await chat.settled();
    expect(await currentRun()).toMatchObject({ status: 'failed', canRetry: true });
    expect((await stored()).map((m) => m.role)).toEqual(['user']); // no blank assistant message

    worker.llm = new InMemoryLlmProvider(null);
    expect((await call(`${SESSION}/run/retry`))?.statusCode).toBe(202);
    await chat.settled();
    expect((await stored()).map((m) => m.content)).toEqual(['hello', 'stub chat reply']);
    expect((await call(`${SESSION}/run/retry`))?.statusCode).toBe(409); // nothing left to repeat
  });

  it('asks a question once when the browser sends it twice, and one question at a time', async () => {
    await sessions.create(empty);
    const { open, opened } = gate();
    worker.llm = provider(async () => { await opened; return { text: 'ok', toolCalls: [], raw: {} }; });
    const requestId = '12121212-1212-4212-8212-121212121212';
    const first = JSON.parse((await ask('hello', requestId))!.body) as { run: ChatRun };
    const again = JSON.parse((await ask('hello', requestId))!.body) as { run: ChatRun };
    expect(again.run.id).toBe(first.run.id);
    await expect(ask('and another')).rejects.toBeInstanceOf(AiBusyError);
    open();
    await chat.settled();
    expect((await stored()).map((m) => m.content)).toEqual(['hello', 'ok']);
  });

  it('shows the text and the actions while the answer is being written', async () => {
    await sessions.create(empty);
    const { open, opened } = gate();
    let round = 0;
    worker.llm = provider(async (_t, _c, _a, _tools, _choice, live) => {
      round += 1;
      if (round === 1) return createReminder;
      live?.onText?.('Нагадування');
      await opened;
      return { text: 'Нагадування створено.', toolCalls: [], raw: {} };
    });
    await ask('add a reminder');
    await vi.waitFor(async () => expect(await currentRun()).toMatchObject({ status: 'running', text: 'Нагадування', step: null }));
    expect((await currentRun())!.items).toMatchObject([{ kind: 'create_reminder', status: 'done' }]);
    open();
    await chat.settled();
    expect((await stored()).at(-1)).toMatchObject({ content: 'Нагадування створено.', actions: [{ kind: 'create_reminder' }] });
  });

  it('a stop keeps what was written so far', async () => {
    await sessions.create(empty);
    worker.llm = provider((_t, _c, _a, _tools, _choice, live) => new Promise((_resolve, reject) => {
      live?.onText?.('Половина відповіді');
      live?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    await ask('a long story');
    await vi.waitFor(async () => expect((await currentRun())?.text).toBe('Половина відповіді'));
    expect((await call(`${SESSION}/run/stop`))?.statusCode).toBe(204);
    await chat.settled();
    expect((await currentRun())?.status).toBe('stopped');
    expect((await stored()).map((m) => m.content)).toEqual(['a long story', 'Половина відповіді']);
  });

  it('deleting the session drops the answer in the making', async () => {
    await sessions.create(empty);
    const { open, opened } = gate();
    worker.llm = provider(async () => { await opened; return { text: 'late', toolCalls: [], raw: {} }; });
    await ask('hello');
    expect((await call(SESSION, 'DELETE'))?.statusCode).toBe(204);
    open();
    await chat.settled();
    expect(await sessions.getById(OWNER, CAR_ID, SID)).toBeNull();
    expect(await currentRun()).toBeNull();
  });

  it('persists committed actions when the provider dies mid-turn', async () => {
    // Round 1 creates a reminder; round 2 throws. The turn must still be recorded.
    await sessions.create(empty);
    let round = 0;
    worker.llm = provider(async () => {
      round += 1;
      if (round === 1) return createReminder;
      throw new LlmUnavailableError();
    });
    await ask('add a reminder');
    await chat.settled();
    expect((await stored()).at(-1)).toMatchObject({
      role: 'assistant', actions: [{ kind: 'create_reminder', status: 'done' }],
    });
    // The write really happened — it must not be silently lost.
    expect(await reminders.listByCar(OWNER, CAR_ID)).toHaveLength(2);
  });

  it('a confirm that lands while an answer is being written is not overwritten by it', async () => {
    await seedSession(pendingAction);
    const { open, opened } = gate();
    worker.llm = provider(async () => { await opened; return { text: 'Here is what I found.', toolCalls: [], raw: {} }; });
    await ask('how are things?');
    expect((await call(`${SESSION}/actions/${AID}/confirm`))?.statusCode).toBe(200);
    expect(await reminders.getById(OWNER, CAR_ID, RID)).toBeNull(); // the delete really happened
    open();
    await chat.settled();

    const messages = await stored();
    expect(messages.flatMap((m) => m.actions).find((a) => a.id === AID)?.status).toBe('done');
    expect(messages.slice(-2).map((m) => m.content)).toEqual(['how are things?', 'Here is what I found.']);
  });

  it('an answer saved inside a confirm\'s own round-trips is not overwritten by that confirm', async () => {
    // Suspend the confirm right after its first session read, but before it touches the
    // entity; let a whole turn finish meanwhile; then release it.
    await seedSession(pendingAction);
    const { open, opened } = gate();
    const originalGetById = reminders.getById.bind(reminders);
    vi.spyOn(reminders, 'getById').mockImplementation(async (...args) => {
      await opened;
      return originalGetById(...args);
    });
    const confirming = call(`${SESSION}/actions/${AID}/confirm`);
    await ask('how are things?');
    await chat.settled();
    open();
    expect((await confirming)?.statusCode).toBe(200);
    expect(await reminders.getById(OWNER, CAR_ID, RID)).toBeNull();

    const messages = await stored();
    expect(messages.flatMap((m) => m.actions).find((a) => a.id === AID)?.status).toBe('done');
    expect(messages.slice(-2).map((m) => m.content)).toEqual(['how are things?', 'stub chat reply']);
  });
});

describe('toModelMessages', () => {
  it('joins a question left without an answer to the next one', () => {
    const at = { attachments: [], actions: [], createdAt: '2026-08-04T10:00:00.000Z' };
    expect(toModelMessages([
      { ...at, role: 'user', content: 'one' }, { ...at, role: 'user', content: 'two' },
      { ...at, role: 'assistant', content: 'reply' }, { ...at, role: 'user', content: 'three' },
    ])).toEqual([
      { role: 'user', content: 'one\n\ntwo' }, { role: 'assistant', content: 'reply' }, { role: 'user', content: 'three' },
    ]);
  });
});
