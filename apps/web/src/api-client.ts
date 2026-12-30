import type { Language as AppLanguage } from './i18n/resolve-language';
import { z } from 'zod';
import { ApiError } from './lib/api-error';
import { buildUploadForm } from './lib/upload-form';
import {
  CarSchema,
  type Car,
  type CreateCarInput,
  EventSchema,
  type Event,
  type CreateEventInput,
  ProofWithUrlSchema,
  ProofSchema,
  ProofPresignResponseSchema,
  type ProofWithUrl,
  type ProofPresignResponse,
  type AttachmentContentType,
  ExtractEventsResponseSchema,
  type ExtractEventsResponse,
  ImportJobSchema,
  type ImportJob,
  ReminderSchema,
  type Reminder,
  type CreateReminderInput,
  type CompleteReminderInput,
  AiSettingsSchema,
  AiTestResultSchema,
  type AiSettings,
  type AiTestResult,
  type UpdateAiSettingsInput,
  type TestAiSettingsInput,
  PublicCarSchema,
  type PublicCar,
  type SetSharingInput,
  ChatSessionSchema,
  ChatSessionSummarySchema,
  PostMessageResponseSchema,
  ChatRunResponseSchema,
  StartedChatRunResponseSchema,
  type ChatRun,
  ChatAttachmentPresignResponseSchema,
  TranscribeResponseSchema,
  type ChatSession,
  type ChatSessionSummary,
  type PostMessageResponse,
  type AttachmentRef,
  type ScanDocContentType,
  type CarExport,
  type PushSubscription,
  EmailSubscriptionStatusSchema,
  type EmailSubscriptionStatus,
  ImportPresignResponseSchema,
  ScanPresignResponseSchema,
  type PresignedUpload,
} from '@carlog/contracts';

const CarListSchema = z.array(CarSchema);
const EventListSchema = z.array(EventSchema);
const ProofListSchema = z.array(ProofWithUrlSchema);
const API_URL = import.meta.env.VITE_API_URL as string;

// Bind the generic to the schema's OUTPUT type (post-parse). Schemas that use
// `.default()` (e.g. Event.currency/works) have a looser INPUT type where those
// fields are optional; `.parse()` returns the output where they are present, so
// callers get the correct required-field types.
async function request<S extends z.ZodTypeAny>(
  token: string, path: string, schema: S, init?: RequestInit,
): Promise<z.output<S>> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
  if (res.status === 204) return undefined as z.output<S>;
  return schema.parse(await res.json()) as z.output<S>;
}

export const listCars = (token: string): Promise<Car[]> => request(token, '/cars', CarListSchema);
export const createCar = (token: string, input: CreateCarInput): Promise<Car> =>
  request(token, '/cars', CarSchema, { method: 'POST', body: JSON.stringify(input) });

export const getCar = (token: string, id: string): Promise<Car> =>
  request(token, `/cars/${id}`, CarSchema);

export const updateCar = (token: string, id: string, input: CreateCarInput): Promise<Car> =>
  request(token, `/cars/${id}`, CarSchema, { method: 'PUT', body: JSON.stringify(input) });

export const deleteCar = (token: string, id: string): Promise<void> =>
  request(token, `/cars/${id}`, CarSchema, { method: 'DELETE' }).then(() => undefined);

export const setCarSharing = (token: string, carId: string, input: SetSharingInput): Promise<Car> =>
  request(token, `/cars/${carId}/sharing`, CarSchema, { method: 'PUT', body: JSON.stringify(input) });

export async function getPublicCar(carId: string): Promise<PublicCar> {
  const res = await fetch(`${API_URL}/public/cars/${encodeURIComponent(carId)}`);
  if (res.status === 404) throw new Error('NOT_SHARED');
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
  return PublicCarSchema.parse(await res.json());
}

// Presigned POST: multipart form, no explicit Content-Type (the browser sets the boundary).
export async function uploadToS3(upload: PresignedUpload, file: File): Promise<void> {
  const res = await fetch(upload.url, { method: 'POST', body: buildUploadForm(upload, file) });
  if (!res.ok) throw new Error(`S3 upload ${res.status}`);
}

export const getEvents = (token: string, carId: string): Promise<Event[]> =>
  request(token, `/cars/${carId}/events`, EventListSchema);
export const createEvent = (token: string, carId: string, input: CreateEventInput): Promise<Event> =>
  request(token, `/cars/${carId}/events`, EventSchema, { method: 'POST', body: JSON.stringify(input) });
export const updateEvent = (token: string, carId: string, eventId: string, input: CreateEventInput): Promise<Event> =>
  request(token, `/cars/${carId}/events/${eventId}`, EventSchema, { method: 'PUT', body: JSON.stringify(input) });
export const deleteEvent = (token: string, carId: string, eventId: string): Promise<void> =>
  request(token, `/cars/${carId}/events/${eventId}`, EventSchema, { method: 'DELETE' }).then(() => undefined);

const proofBase = (carId: string, eventId: string) => `/cars/${carId}/events/${eventId}/proofs`;
export const presignProof = (token: string, carId: string, eventId: string, input: { contentType: AttachmentContentType; size: number; filename?: string }): Promise<ProofPresignResponse> =>
  request(token, `${proofBase(carId, eventId)}/presign`, ProofPresignResponseSchema, { method: 'POST', body: JSON.stringify(input) });
export const confirmProof = (token: string, carId: string, eventId: string, input: { proofId: string; contentType: AttachmentContentType; size: number; filename?: string }) =>
  request(token, proofBase(carId, eventId), ProofSchema, { method: 'POST', body: JSON.stringify(input) });
export const listProofs = (token: string, carId: string, eventId: string): Promise<ProofWithUrl[]> =>
  request(token, proofBase(carId, eventId), ProofListSchema);
export const deleteProof = (token: string, carId: string, eventId: string, proofId: string): Promise<void> =>
  request(token, `${proofBase(carId, eventId)}/${proofId}`, ProofSchema, { method: 'DELETE' }).then(() => undefined);

export async function uploadProof(token: string, carId: string, eventId: string, file: File): Promise<void> {
  const input = { contentType: file.type as AttachmentContentType, size: file.size, filename: file.name };
  const { upload, proofId } = await presignProof(token, carId, eventId, input);
  await uploadToS3(upload, file);
  await confirmProof(token, carId, eventId, { ...input, proofId });
}

export const importCar = (token: string, file: CarExport): Promise<Car> =>
  request(token, '/import/car', CarSchema, { method: 'POST', body: JSON.stringify(file) });

export const extractEvents = (token: string, carId: string, text: string): Promise<ExtractEventsResponse> =>
  request(token, '/import/extract', ExtractEventsResponseSchema, { method: 'POST', body: JSON.stringify({ carId, text }) });

const CreateJobResponseSchema = z.object({ jobId: z.string().uuid() });

export const presignImportTxt = (token: string, size: number): Promise<z.infer<typeof ImportPresignResponseSchema>> =>
  request(token, '/import/presign', ImportPresignResponseSchema, { method: 'POST', body: JSON.stringify({ size }) });

export const createImportJob = (token: string, input: { carId: string; text?: string; s3Key?: string }): Promise<{ jobId: string }> =>
  request(token, '/import/jobs', CreateJobResponseSchema, { method: 'POST', body: JSON.stringify(input) });

export const getImportJob = (token: string, carId: string, jobId: string): Promise<ImportJob> =>
  request(token, `/import/jobs/${jobId}?carId=${encodeURIComponent(carId)}`, ImportJobSchema);

// Dismiss a finished import job so reopening bulk import starts clean instead of re-adopting
// the same completed job (and re-seeding already-committed events). Idempotent server-side.
export const deleteImportJob = (token: string, carId: string, jobId: string): Promise<void> =>
  request(token, `/import/jobs/${jobId}?carId=${encodeURIComponent(carId)}`, ImportJobSchema, { method: 'DELETE' })
    .then(() => undefined);

export const latestImportJob = async (token: string, carId: string): Promise<ImportJob | null> => {
  try {
    return await request(token, `/import/jobs?carId=${encodeURIComponent(carId)}`, ImportJobSchema);
  } catch (e) {
    if ((e as Error).message.includes('404')) return null;
    throw e;
  }
};

export const presignScan = (token: string, contentType: string, size: number): Promise<z.infer<typeof ScanPresignResponseSchema>> =>
  request(token, '/import/scan/presign', ScanPresignResponseSchema, { method: 'POST', body: JSON.stringify({ contentType, size }) });
export const extractFromScan = (token: string, carId: string, s3Key: string, contentType: string): Promise<ExtractEventsResponse> =>
  request(token, '/import/scan', ExtractEventsResponseSchema, { method: 'POST', body: JSON.stringify({ carId, s3Key, contentType }) });
export const confirmProofFromScan = (token: string, carId: string, eventId: string, s3Key: string, contentType: string, size: number) =>
  request(token, `/cars/${carId}/events/${eventId}/proofs/from-scan`, ProofSchema, { method: 'POST', body: JSON.stringify({ s3Key, contentType, size }) });

const ChatSessionListSchema = z.array(ChatSessionSummarySchema);
const chatBase = (carId: string) => `/cars/${carId}/chat`;

export const listChatSessions = (token: string, carId: string): Promise<ChatSessionSummary[]> =>
  request(token, `${chatBase(carId)}/sessions`, ChatSessionListSchema);

export const createChatSession = (token: string, carId: string): Promise<ChatSession> =>
  request(token, `${chatBase(carId)}/sessions`, ChatSessionSchema, { method: 'POST' });

export const getChatSession = (token: string, carId: string, sid: string): Promise<ChatSession> =>
  request(token, `${chatBase(carId)}/sessions/${sid}`, ChatSessionSchema);

export const renameChatSession = (token: string, carId: string, sid: string, title: string): Promise<ChatSession> =>
  request(token, `${chatBase(carId)}/sessions/${sid}`, ChatSessionSchema, { method: 'PUT', body: JSON.stringify({ title }) });

export const deleteChatSession = (token: string, carId: string, sid: string): Promise<void> =>
  request(token, `${chatBase(carId)}/sessions/${sid}`, ChatSessionSchema, { method: 'DELETE' }).then(() => undefined);

export const postChatMessage = (
  token: string, carId: string, sid: string, input: { content: string; attachments: AttachmentRef[]; requestId: string },
): Promise<PostMessageResponse> =>
  request(token, `${chatBase(carId)}/sessions/${sid}/messages`, PostMessageResponseSchema, { method: 'POST', body: JSON.stringify(input) });

// The answer in the making; it is written in the background whether or not this page is open.
const runPath = (carId: string, sid: string) => `${chatBase(carId)}/sessions/${sid}/run`;

export const getChatRun = (token: string, carId: string, sid: string): Promise<ChatRun | null> =>
  request(token, runPath(carId, sid), ChatRunResponseSchema).then((r) => r.run);

export const stopChatRun = (token: string, carId: string, sid: string): Promise<void> =>
  request(token, `${runPath(carId, sid)}/stop`, z.void(), { method: 'POST' });

export const retryChatRun = (token: string, carId: string, sid: string): Promise<ChatRun> =>
  request(token, `${runPath(carId, sid)}/retry`, StartedChatRunResponseSchema, { method: 'POST' }).then((r) => r.run);

// Resolve a pending action (a proposed delete) the assistant attached to a message.
// The server performs the delete and flips the action status, returning the new session.
export const resolveChatAction = (
  token: string, carId: string, sid: string, aid: string, confirm: boolean,
): Promise<ChatSession> =>
  request(
    token,
    `${chatBase(carId)}/sessions/${sid}/actions/${aid}/${confirm ? 'confirm' : 'decline'}`,
    ChatSessionSchema,
    { method: 'POST' },
  );

// Sends a recorded clip (16kHz mono WAV) for server-side transcription. Audio is never
// stored — the API decodes, transcribes via Amazon Transcribe, and discards it.
export async function transcribeAudio(
  token: string, carId: string, wav: ArrayBuffer, language: 'uk-UA' | 'ru-RU' | 'en-US',
): Promise<string> {
  const bytes = new Uint8Array(wav);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  const res = await request(
    token, `${chatBase(carId)}/transcribe`, TranscribeResponseSchema,
    { method: 'POST', body: JSON.stringify({ audio: btoa(bin), language }) },
  );
  return res.text;
}

// Presign + upload one already-prepared (downscaled) file, returning its attachment ref.
export async function uploadChatAttachment(token: string, carId: string, file: File): Promise<AttachmentRef> {
  const contentType = file.type as ScanDocContentType;
  const { key, upload } = await request(
    token, `${chatBase(carId)}/attachments/presign`, ChatAttachmentPresignResponseSchema,
    { method: 'POST', body: JSON.stringify({ contentType, size: file.size }) },
  );
  await uploadToS3(upload, file);
  return { key, contentType, filename: file.name, size: file.size };
}

const ReminderListSchema = z.array(ReminderSchema);
const reminderBase = (carId: string) => `/cars/${carId}/reminders`;

export const getReminders = (token: string, carId: string): Promise<Reminder[]> =>
  request(token, reminderBase(carId), ReminderListSchema);
export const createReminder = (token: string, carId: string, input: CreateReminderInput): Promise<Reminder> =>
  request(token, reminderBase(carId), ReminderSchema, { method: 'POST', body: JSON.stringify(input) });
export const updateReminder = (token: string, carId: string, reminderId: string, input: CreateReminderInput): Promise<Reminder> =>
  request(token, `${reminderBase(carId)}/${reminderId}`, ReminderSchema, { method: 'PUT', body: JSON.stringify(input) });
export const deleteReminder = (token: string, carId: string, reminderId: string): Promise<void> =>
  request(token, `${reminderBase(carId)}/${reminderId}`, ReminderSchema, { method: 'DELETE' }).then(() => undefined);
// 200 → the rescheduled next occurrence; 204 (one-shot, deleted) → undefined.
export const completeReminder = (token: string, carId: string, reminderId: string, input: CompleteReminderInput): Promise<Reminder | undefined> =>
  request(token, `${reminderBase(carId)}/${reminderId}/complete`, ReminderSchema, { method: 'POST', body: JSON.stringify(input) });

// Raw browser PushSubscription fields (no lang — that's captured separately at
// subscribe time from the app's current i18n language, not part of the browser object).
type PushSubscriptionInput = Omit<PushSubscription, 'lang'>;

export const savePushSubscription = (token: string, sub: PushSubscriptionInput, lang: AppLanguage): Promise<void> =>
  request(token, '/push/subscription', z.undefined(), { method: 'POST', body: JSON.stringify({ ...sub, lang }) });

export const deletePushSubscription = (token: string, endpoint: string): Promise<void> =>
  request(token, '/push/subscription', z.undefined(), { method: 'DELETE', body: JSON.stringify({ endpoint }) });

export const getEmailSubscription = (token: string): Promise<EmailSubscriptionStatus> =>
  request(token, '/email/subscription', EmailSubscriptionStatusSchema);
export const saveEmailSubscription = (token: string, lang: AppLanguage): Promise<void> =>
  request(token, '/email/subscription', z.undefined(), { method: 'POST', body: JSON.stringify({ lang }) });
export const deleteEmailSubscription = (token: string): Promise<void> =>
  request(token, '/email/subscription', z.undefined(), { method: 'DELETE' });

// Self-service account deletion — the server purges everything, then the Cognito user.
export const deleteMe = (token: string): Promise<void> =>
  request(token, '/me', CarSchema, { method: 'DELETE' }).then(() => undefined);

// App-wide AI provider/model (admin only). The Claude API key is write-only: responses
// carry its last four characters, never the key.
export const getAiSettings = (token: string): Promise<AiSettings> =>
  request(token, '/admin/ai-settings', AiSettingsSchema);
export const updateAiSettings = (token: string, input: UpdateAiSettingsInput): Promise<AiSettings> =>
  request(token, '/admin/ai-settings', AiSettingsSchema, { method: 'PUT', body: JSON.stringify(input) });
export const testAiSettings = (token: string, input: TestAiSettingsInput): Promise<AiTestResult> =>
  request(token, '/admin/ai-settings/test', AiTestResultSchema, { method: 'POST', body: JSON.stringify(input) });
