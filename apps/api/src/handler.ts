import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { LambdaClient, InvokeCommand } from '@aws-sdk/client-lambda';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { SSMClient } from '@aws-sdk/client-ssm';
import type {
  APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2, Context,
} from 'aws-lambda';
import { createAiRuns, DynamoRunStore, isAiJob, type AiJob } from '@onlytools/ai-chat/server';
import { IMPORT_FILE_MAX, MAX_SCAN_SIZE } from '@carlog/contracts';
import { DynamoCarRepository } from './dynamo-car-repository';
import { DynamoEventRepository } from './dynamo-event-repository';
import { DynamoProofRepository } from './dynamo-proof-repository';
import { DynamoReminderRepository } from './dynamo-reminder-repository';
import { DynamoImportJobRepository } from './import-job-repository';
import { DynamoChatSessionRepository } from './dynamo-chat-session-repository';
import { DynamoPushSubscriptionRepository } from './push-subscription-repository';
import { DynamoEmailSubscriptionRepository } from './email-subscription-repository';
import { SesEmailSender } from './email-sender';
import { DynamoUsageQuota } from './dynamo-usage-quota';
import { ssmPlanLimits } from './plan-limits-source';
import { DynamoUserDataRepository } from './dynamo-user-data-repository';
import { S3PhotoStorage } from './s3-photo-storage';
import { DynamoAiSettingsStore } from './ai-settings-store';
import { SsmAnthropicKeyStore } from './anthropic-key-store';
import { createClaudeProvider } from './llm-factory';
import { LlmResolver, SwitchableLlmProvider } from './switchable-llm-provider';
import type { AiSettingsDeps } from './ai-settings-service';
import { AwsTranscribeProvider } from './transcribe-provider';
import { CognitoIdentity } from './cognito-identity';
import { runImportJob, type ImportWorkPayload } from './import-worker';
import { runNotifyJob, type NotifyWorkPayload } from './notify-worker';
import { WebPushSender } from './push-sender';
import { announceAnswer } from './answer-push';
import { answerChat } from './chat-worker';
import { route, type ApiEvent, type RouteDeps } from './router';
import { MalformedBodyError, withErrorHandling } from './errors';
import { parseGroups } from './admin-guard';
import { LegacyClaim } from './legacy-claim';
import type { McpConfig } from './mcp/config';
import { handleMcp, isMcpPath, type McpDeps } from './mcp/http';
import { createTokenVerifier } from './mcp/token-verifier';

const tableName = process.env.TABLE_NAME ?? '';
const photosBucket = process.env.PHOTOS_BUCKET ?? '';
const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});
const s3 = new S3Client({});
const lambda = new LambdaClient({});
// The admin picks the AI provider and model at runtime (admin AI settings page); every
// AI call goes through the resolver, which re-reads that choice at most once a minute.
const aiSettingsStore = new DynamoAiSettingsStore(tableName, client);
const anthropicKeys = new SsmAnthropicKeyStore(
  new SSMClient({}),
  process.env.ANTHROPIC_KEY_PARAM ?? '/carlog/anthropic-api-key',
);
const llmResolver = new LlmResolver({ settings: aiSettingsStore, keys: anthropicKeys, factory: createClaudeProvider });
const llm = new SwitchableLlmProvider(llmResolver);
const aiSettings: AiSettingsDeps = {
  settings: aiSettingsStore, keys: anthropicKeys, factory: createClaudeProvider,
  resolver: llmResolver, now: () => new Date(),
};
const cars = new DynamoCarRepository(tableName, client);
const importJobs = new DynamoImportJobRepository(tableName, client);
const events = new DynamoEventRepository(tableName, client);
const identity = new CognitoIdentity(
  new CognitoIdentityProviderClient({}),
  process.env.USER_POOL_ID ?? '',
);
const reminders = new DynamoReminderRepository(tableName, client);
const pushSubs = new DynamoPushSubscriptionRepository(tableName, client);
const emailSubs = new DynamoEmailSubscriptionRepository(tableName, client);
// Empty until SES is approved for production (infra/main/variables.tf, reminder_email_from).
const emailFrom = process.env.REMINDER_EMAIL_FROM ?? '';
const verifiedEmail = (username: string) => identity.verifiedEmail(username);
const quota = new DynamoUsageQuota(tableName, client);
const userData = new DynamoUserDataRepository(tableName, client);
const pushSender = new WebPushSender();
const legacy = new LegacyClaim(tableName, client, s3, photosBucket, identity);

// Background work runs as a detached async invocation of this same function.
const invokeSelf = async (payload: ImportWorkPayload | AiJob): Promise<void> => {
  await lambda.send(new InvokeCommand({
    FunctionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
    InvocationType: 'Event',
    Payload: Buffer.from(JSON.stringify(payload)),
  }));
};

// Reads the uploaded txt; null when missing or oversized (worker maps both to a failed job).
const loadS3Text = async (key: string): Promise<string | null> => {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: photosBucket, Key: key }));
    const len = res.ContentLength;
    if (len === undefined || len > IMPORT_FILE_MAX) return null;
    return (await res.Body?.transformToString('utf-8')) ?? null;
  } catch {
    return null;
  }
};

const loadScanBase64 = async (key: string): Promise<string | null> => {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: photosBucket, Key: key }));
    const len = res.ContentLength;
    if (len === undefined || len > MAX_SCAN_SIZE) return null;
    const bytes = await res.Body?.transformToByteArray();
    return bytes ? Buffer.from(bytes).toString('base64') : null;
  } catch {
    return null;
  }
};

// Read on every request, not cached: a deploy replaces the hashed asset names inside it.
const loadAppShell = async (): Promise<string | null> => {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: process.env.WEB_BUCKET ?? '', Key: 'app.html' }));
    return (await res.Body?.transformToString('utf-8')) ?? null;
  } catch (err) {
    console.error('app shell read failed', err);
    return null;
  }
};

const sessions = new DynamoChatSessionRepository(tableName, client);
const newId = () => crypto.randomUUID();
const runs = createAiRuns({
  store: new DynamoRunStore({
    client, table: tableName, key: ({ owner, channel }) => ({ PK: `USER#${owner}`, SK: `AIRUN#${channel}` }),
  }),
  dispatch: invokeSelf,
  onUnseen: (run) => announceAnswer({ subs: pushSubs, sender: pushSender }, run),
});
const answer = answerChat({ cars, events, reminders, sessions, llm, loadS3Base64: loadScanBase64, newId });

const deps: RouteDeps = {
  cars,
  storage: new S3PhotoStorage(photosBucket, s3),
  events,
  proofs: new DynamoProofRepository(tableName, client),
  reminders,
  llm,
  sessions,
  runs,
  transcriber: new AwsTranscribeProvider(),
  importJobs,
  enqueueImport: invokeSelf,
  loadScanBase64,
  loadAppShell,
  webOrigin: process.env.WEB_ORIGIN ?? '',
  newId,
  identity,
  pushSubs,
  emailSubs,
  emailEnabled: emailFrom !== '',
  verifiedEmail,
  quota,
  userData,
  aiSettings,
  claimLegacy: (sub, username) => legacy.claim(sub, username),
  planLimits: ssmPlanLimits(new SSMClient({}), process.env.PLAN_LIMITS_PARAM ?? '/onlytools/plans/limits'),
};

// The ChatGPT plugin (MCP server) runs in this same function and calls the same router.
const mcpConfig: McpConfig = {
  origin: process.env.WEB_ORIGIN ?? '',
  tokenIssuer: process.env.TOKEN_ISSUER ?? '',
  authOrigin: process.env.AUTH_ORIGIN ?? '',
  clientIds: (process.env.MCP_CLIENT_IDS ?? '').split(',').filter(Boolean),
  openAiChallenge: process.env.OPENAI_APPS_CHALLENGE ?? '',
};
let mcpDeps: McpDeps | undefined;
const getMcpDeps = (): McpDeps => (mcpDeps ??= {
  cfg: mcpConfig,
  verify: createTokenVerifier(mcpConfig),
  call: (e) => route(deps, e),
  today: () => new Date().toISOString().slice(0, 10),
});

// JSON.parse used to run outside withErrorHandling, so a bad body crashed the invocation
// (API Gateway answered with a generic 500). Defer the failure into the guarded call.
const parseBody = (raw: string | undefined): unknown => {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return new MalformedBodyError(); }
};

const isImportPayload = (e: unknown): e is ImportWorkPayload =>
  typeof e === 'object' && e !== null && (e as { jobType?: unknown }).jobType === 'import';

const isNotifyPayload = (e: unknown): e is NotifyWorkPayload =>
  typeof e === 'object' && e !== null && (e as { jobType?: unknown }).jobType === 'notify';

export async function handler(
  event: APIGatewayProxyEventV2WithJWTAuthorizer | ImportWorkPayload | NotifyWorkPayload | AiJob,
  context: Context,
): Promise<APIGatewayProxyResultV2 | void> {
  // Detached worker invocation (async self-invoke) — no API Gateway envelope.
  if (isImportPayload(event)) {
    await runImportJob(
      { jobs: importJobs, cars, events, llm, loadS3Text, remainingMs: () => context.getRemainingTimeInMillis() },
      event,
    );
    return;
  }

  // Detached chat answer: written here whether or not the page that asked is still open.
  if (isAiJob(event)) {
    await runs.work(event, answer);
    return;
  }

  // Detached cron invocation (EventBridge daily rule, self-invoke pattern) — no API
  // Gateway envelope either.
  if (isNotifyPayload(event)) {
    await runNotifyJob(
      {
        subs: pushSubs, cars, reminders, sender: pushSender, remainingMs: () => context.getRemainingTimeInMillis(),
        email: emailFrom
          ? { emailSubs, emailSender: new SesEmailSender(emailFrom), verifiedEmail, webOrigin: process.env.WEB_ORIGIN ?? '' }
          : undefined,
      },
      event,
    );
    return;
  }

  const { method, path } = event.requestContext.http;
  if (isMcpPath(path)) {
    const body = event.isBase64Encoded && event.body ? Buffer.from(event.body, 'base64').toString('utf-8') : event.body;
    return handleMcp(getMcpDeps(), { method, path, headers: event.headers, body });
  }

  const apiEvent: ApiEvent = {
    method,
    path,
    ownerId: event.requestContext.authorizer?.jwt?.claims?.sub as string | undefined ?? null,
    username: event.requestContext.authorizer?.jwt?.claims?.username as string | undefined ?? null,
    groups: parseGroups(event.requestContext.authorizer?.jwt?.claims?.['cognito:groups']),
    pathParams: event.pathParameters ? (event.pathParameters as Record<string, string>) : {},
    queryParams: event.queryStringParameters ? (event.queryStringParameters as Record<string, string>) : {},
    body: parseBody(event.body),
  };
  const result = apiEvent.body instanceof MalformedBodyError
    ? await withErrorHandling(async () => { throw apiEvent.body; })
    : await route(deps, apiEvent);
  return { statusCode: result.statusCode, headers: result.headers, body: result.body };
}
