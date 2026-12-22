import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { ApiResult } from '../errors';
import type { ApiEvent } from '../router';
import type { McpConfig } from './config';
import { challenge, wellKnown, type HttpReply } from './metadata';
import { InvalidTokenError, type McpUser, type TokenVerifier } from './token-verifier';
import { createMcpServer } from './tools';

export type McpRequest = {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
  body: string | undefined;
};

export type McpDeps = {
  cfg: McpConfig;
  verify: TokenVerifier;
  call: (event: ApiEvent) => Promise<ApiResult>;
  today: () => string;
};

export const isMcpPath = (path: string): boolean => path === '/mcp' || path.startsWith('/.well-known/');

const reply = (statusCode: number, payload: unknown, headers: Record<string, string> = {}): HttpReply => ({
  statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }, body: JSON.stringify(payload),
});

// The ChatGPT plugin's endpoint: MCP over streamable HTTP, without sessions or streaming,
// which is what a Lambda can serve.
export async function handleMcp(deps: McpDeps, req: McpRequest): Promise<HttpReply> {
  if (req.path !== '/mcp') return wellKnown(deps.cfg, req.path) ?? reply(404, { error: 'NotFound' });

  let user: McpUser;
  try {
    user = await deps.verify(req.headers.authorization);
  } catch (err) {
    if (!(err instanceof InvalidTokenError)) {
      console.error('mcp token check failed', err);
      return reply(503, { error: 'SignInUnavailable' });
    }
    const problem = req.headers.authorization ? 'invalid_token' : undefined;
    return reply(401, { error: 'Unauthorized', message: err.message },
      { 'WWW-Authenticate': challenge(deps.cfg, problem, problem && err.message) });
  }
  if (req.method !== 'POST') return reply(405, { error: 'MethodNotAllowed' }, { Allow: 'POST' });

  const server = createMcpServer({ cfg: deps.cfg, user, call: deps.call, today: deps.today });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, v);
    const res = await transport.handleRequest(
      new Request(`${deps.cfg.origin}/mcp`, { method: 'POST', headers, body: req.body ?? '' }),
    );
    return {
      statusCode: res.status,
      headers: { ...Object.fromEntries(res.headers), 'cache-control': 'no-store' },
      body: await res.text(),
    };
  } finally {
    await server.close();
  }
}
