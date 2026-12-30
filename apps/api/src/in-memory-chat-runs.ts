import { createAiRuns, MemoryRunStore, type StoredRun } from '@onlytools/ai-chat/server';
import { answerChat, type ChatWorkerDeps } from './chat-worker';

// The background side of the chat for tests: the worker starts at once in the same process.
// `settled` waits for every started answer; `unseen` collects the answers nobody picked up.
export function inMemoryChatRuns(deps: () => ChatWorkerDeps) {
  const started: Promise<void>[] = [];
  const unseen: StoredRun[] = [];
  const runs = createAiRuns({
    store: new MemoryRunStore(),
    dispatch: async (job) => { started.push(runs.work(job, answerChat(deps()))); },
    onUnseen: async (run) => { unseen.push(run); },
    flushMs: 5,
    graceMs: 0,
  });
  return { runs, unseen, settled: async (): Promise<void> => { await Promise.all(started); } };
}
