import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from 'jose';
import { InMemoryCarRepository } from '../in-memory-car-repository';
import { InMemoryEventRepository } from '../in-memory-event-repository';
import { InMemoryReminderRepository } from '../in-memory-reminder-repository';
import { route, type RouteDeps } from '../router';
import { resourceUrl, scopeFor, type McpConfig } from './config';
import { handleMcp, type McpDeps } from './http';
import { createTokenVerifier } from './token-verifier';

const cfg: McpConfig = {
  origin: 'https://carlog.example', tokenIssuer: 'https://pool.example/p1', authOrigin: 'https://auth.example',
  clientIds: ['chatgpt'], openAiChallenge: '',
};
const READ = scopeFor(cfg, 'read');
const WRITE = scopeFor(cfg, 'write');

let privateKey: CryptoKey;
let otherKey: CryptoKey;
let keys: JWTVerifyGetKey;
let deps: McpDeps;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' }] });
});

beforeEach(() => {
  // Only what the tools reach through the router; anything else would fail loudly.
  const routeDeps = {
    cars: new InMemoryCarRepository(), events: new InMemoryEventRepository(), reminders: new InMemoryReminderRepository(),
  } as unknown as RouteDeps;
  deps = { cfg, verify: createTokenVerifier(cfg, keys), call: (e) => route(routeDeps, e), today: () => '2026-12-22' };
});

type TokenOptions = { sub?: string; claims?: Record<string, unknown>; aud?: string | null; iss?: string; exp?: string; key?: CryptoKey };
const token = async (o: TokenOptions = {}): Promise<string> => {
  const jwt = new SignJWT({
    token_use: 'access', client_id: 'chatgpt', username: 'name', scope: `${READ} ${WRITE}`,
    'cognito:groups': ['carlog-user'], ...o.claims,
  }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject(o.sub ?? 'u1').setIssuer(o.iss ?? cfg.tokenIssuer)
    .setIssuedAt().setExpirationTime(o.exp ?? '1h');
  if (o.aud !== null) jwt.setAudience(o.aud ?? resourceUrl(cfg));
  return jwt.sign(o.key ?? privateKey);
};

const post = (authorization?: string) => handleMcp(deps, {
  method: 'POST', path: '/mcp', headers: { authorization, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
});

// A real MCP client whose network is the handler itself.
async function connect(o: TokenOptions = {}): Promise<Client> {
  const jwt = await token(o);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(resourceUrl(cfg)), {
    requestInit: { headers: { Authorization: `Bearer ${jwt}` } },
    fetch: async (url, init) => {
      const res = await handleMcp(deps, {
        method: init?.method ?? 'GET', path: new URL(String(url)).pathname,
        headers: Object.fromEntries(new Headers(init?.headers)), body: init?.body as string | undefined,
      });
      return new Response(res.statusCode === 202 ? null : res.body, { status: res.statusCode, headers: res.headers });
    },
  }));
  return client;
}
type Out = { isError?: boolean; structuredContent: any; content: { text: string }[]; _meta?: Record<string, unknown> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const use = async (c: Client, name: string, args: Record<string, unknown> = {}): Promise<Out> =>
  (await c.callTool({ name, arguments: args })) as unknown as Out;

const golf = { make: 'VW', model: 'Golf', year: 2016, mileage: 120000, fuelType: 'petrol' };
const addGolf = async (c: Client): Promise<string> => (await use(c, 'add_car', golf)).structuredContent.car.id;

describe('sign-in discovery', () => {
  const get = async (path: string) => {
    const res = await handleMcp(deps, { method: 'GET', path, headers: {}, body: undefined });
    return { ...res, json: () => JSON.parse(res.body) };
  };

  it('points ChatGPT at the shared Only Tools sign-in', async () => {
    const resource = (await get('/.well-known/oauth-protected-resource')).json();
    const server = (await get('/.well-known/oauth-authorization-server')).json();
    expect(resource.resource).toBe('https://carlog.example/mcp');
    expect(resource.authorization_servers).toEqual([server.issuer]);
    expect(server.authorization_endpoint).toBe('https://auth.example/oauth2/authorize');
    expect(server.code_challenge_methods_supported).toEqual(['S256']);
  });

  it('serves the OpenAI domain token as bare text, and 404s until there is one', async () => {
    expect((await get('/.well-known/openai-apps-challenge')).statusCode).toBe(404);
    deps = { ...deps, cfg: { ...cfg, openAiChallenge: 'abc123' } };
    expect((await get('/.well-known/openai-apps-challenge')).body).toBe('abc123');
  });
});

describe('token check', () => {
  it('asks for sign-in when there is no token', async () => {
    const res = await post();
    expect(res.statusCode).toBe(401);
    expect(res.headers['WWW-Authenticate']).toBe(
      'Bearer resource_metadata="https://carlog.example/.well-known/oauth-protected-resource/mcp"');
  });

  it.each<[string, TokenOptions]>([
    ['a web app token, which has no audience', { aud: null }],
    ['a token for another resource', { aud: 'https://evil.example/mcp' }],
    ['another client', { claims: { client_id: 'web' } }],
    ['an ID token', { claims: { token_use: 'id' } }],
    ['another issuer', { iss: 'https://pool.example/p2' }],
    ['an expired token', { exp: '-1m' }],
    ['a forged signature', {}],
  ])('refuses %s', async (label, o) => {
    const jwt = await token(label === 'a forged signature' ? { key: otherKey } : o);
    const res = await post(`Bearer ${jwt}`);
    expect(res.statusCode).toBe(401);
    expect(res.headers['WWW-Authenticate']).toContain('error="invalid_token"');
  });

  it('accepts a good token', async () => {
    expect((await post(`Bearer ${await token()}`)).statusCode).toBe(200);
  });

  it('answers 503, not a new sign-in, when the pool keys cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    deps = { ...deps, verify: createTokenVerifier(cfg, async () => { throw new TypeError('fetch failed'); }) };
    expect((await post(`Bearer ${await token()}`)).statusCode).toBe(503);
  });
});

describe('tools', () => {
  it('declares what OpenAI review asks for on every tool', async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools).toHaveLength(10);
    for (const t of tools) {
      expect(t.outputSchema, t.name).toBeDefined();
      expect(t.annotations, t.name).toMatchObject({
        readOnlyHint: expect.any(Boolean), destructiveHint: expect.any(Boolean), openWorldHint: false,
      });
      expect(t._meta?.securitySchemes, t.name).toEqual([{ type: 'oauth2', scopes: [t.annotations?.readOnlyHint ? READ : WRITE] }]);
    }
  });

  it('keeps a car history: save, correct, search and total', async () => {
    const c = await connect();
    const carId = await addGolf(c);
    const oil = (await use(c, 'add_service_record', {
      carId, date: '2026-10-01', mileage: 125000, cost: 2500, category: 'oil_change',
      works: [{ description: 'Oil change', parts: [{ name: 'Filter', brand: 'Mann', quantity: 1 }] }],
    })).structuredContent.record;
    await use(c, 'add_service_record', { carId, date: '2026-11-01', mileage: 126000, cost: 100, currency: 'USD', category: 'tires' });

    const fixed = await use(c, 'update_service_record', { carId, recordId: oil.id, cost: 2700 });
    expect(fixed.structuredContent.record).toMatchObject({ cost: 2700, mileageKm: 125000, works: [{ description: 'Oil change' }] });

    expect((await use(c, 'list_cars')).structuredContent.cars[0]).toMatchObject({ name: 'VW Golf', mileageKm: 126000 });
    const found = await use(c, 'get_service_history', { carId, text: 'mann' });
    expect(found.structuredContent).toMatchObject({ matched: 1, records: [{ id: oil.id }] });
    const page = await use(c, 'get_service_history', { carId, limit: 1 });
    expect(page.structuredContent).toMatchObject({ matched: 2, records: [{ date: '2026-11-01' }] });

    expect((await use(c, 'get_spending', { carId })).structuredContent).toEqual({
      records: 2, totals: [{ currency: 'UAH', total: 2700 }, { currency: 'USD', total: 100 }],
      byCategory: [
        { category: 'oil_change', records: 1, totals: [{ currency: 'UAH', total: 2700 }] },
        { category: 'tires', records: 1, totals: [{ currency: 'USD', total: 100 }] },
      ],
    });
  });

  it('changes only the car fields it is given', async () => {
    const c = await connect();
    const carId = await addGolf(c);
    const res = await use(c, 'update_car', { carId, mileage: 121000 });
    expect(res.structuredContent.car).toMatchObject({ make: 'VW', year: 2016, mileageKm: 121000 });
  });

  it('moves a repeating reminder on and removes a one-off one', async () => {
    const c = await connect();
    const carId = await addGolf(c);
    const add = async (extra: object) => (await use(c, 'add_reminder', { carId, title: 'Oil', category: 'oil_change', dueDate: '2026-12-01', ...extra })).structuredContent.reminder;
    const repeating = await add({ repeatMonths: 12 });
    const once = await add({});
    expect(repeating.status).toBe('overdue');
    const done = { carId, date: '2026-12-22', mileage: 121000 };
    expect((await use(c, 'complete_reminder', { ...done, reminderId: repeating.id })).structuredContent.next)
      .toMatchObject({ dueDate: '2027-12-22', status: 'ok' });
    expect((await use(c, 'complete_reminder', { ...done, reminderId: once.id })).structuredContent).toEqual({ next: null });
    expect((await use(c, 'list_reminders', { carId })).structuredContent.reminders).toHaveLength(1);
  });

  it('never shows one owner the cars of another, or an owner id', async () => {
    const mine = await connect();
    const carId = await addGolf(mine);
    const other = await connect({ sub: 'u2' });
    expect((await use(other, 'list_cars')).structuredContent.cars).toEqual([]);
    expect((await use(other, 'get_service_history', { carId })).isError).toBe(true);
    expect((await use(other, 'update_car', { carId, mileage: 1 })).isError).toBe(true);
    expect(JSON.stringify(await use(mine, 'list_cars'))).not.toContain('u1');
  });

  it('applies the free plan car limit and says how to lift it', async () => {
    const c = await connect();
    await addGolf(c); await addGolf(c);
    const third = await use(c, 'add_car', golf);
    expect(third.isError).toBe(true);
    expect(third.content[0]?.text).toContain('allows 2 cars');
  });

  it('refuses an account without the CarLog role', async () => {
    const res = await use(await connect({ claims: { 'cognito:groups': [] } }), 'list_cars');
    expect(res.content[0]?.text).toContain('no access to CarLog');
  });

  it('refuses to write with a read-only token and offers to reconnect', async () => {
    const res = await use(await connect({ claims: { scope: READ } }), 'add_car', golf);
    expect(res.isError).toBe(true);
    expect(String(res._meta?.['mcp/www_authenticate'])).toContain('error="insufficient_scope"');
  });
});
