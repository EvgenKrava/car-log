import { resourceMetadataUrl, resourceUrl, scopeFor, type McpConfig } from './config';
import { SCOPE_NAMES } from './scopes';

const JSON_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' };
const TEXT_HEADERS = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' };

export type HttpReply = { statusCode: number; headers: Record<string, string>; body: string };

const json = (payload: unknown): HttpReply => ({ statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify(payload) });

// Public discovery documents that let ChatGPT find the Only Tools sign-in on its own.
export function wellKnown(cfg: McpConfig, path: string): HttpReply | null {
  const scopes = SCOPE_NAMES.map((n) => scopeFor(cfg, n));
  switch (path) {
    case '/.well-known/oauth-protected-resource':
    case '/.well-known/oauth-protected-resource/mcp':
      return json({
        resource: resourceUrl(cfg),
        authorization_servers: [cfg.origin],
        scopes_supported: scopes,
        bearer_methods_supported: ['header'],
        resource_name: 'CarLog',
      });
    // Cognito has no OAuth authorization-server metadata of its own, so we publish it. The
    // sign-in and token endpoints are the shared Only Tools ones: same account as the app.
    // OIDC scopes are left out on purpose: the plugin needs no ID token.
    case '/.well-known/oauth-authorization-server':
      return json({
        issuer: cfg.origin,
        authorization_endpoint: `${cfg.authOrigin}/oauth2/authorize`,
        token_endpoint: `${cfg.authOrigin}/oauth2/token`,
        revocation_endpoint: `${cfg.authOrigin}/oauth2/revoke`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        scopes_supported: scopes,
      });
    case '/.well-known/openai-apps-challenge':
      return cfg.openAiChallenge
        ? { statusCode: 200, headers: TEXT_HEADERS, body: cfg.openAiChallenge }
        : { statusCode: 404, headers: TEXT_HEADERS, body: 'Not found' };
    default:
      return null;
  }
}

export type AuthProblem = 'invalid_token' | 'insufficient_scope';

/** WWW-Authenticate value that makes ChatGPT open the sign-in. */
export function challenge(cfg: McpConfig, problem?: AuthProblem, description?: string, scope?: string): string {
  const parts = [`resource_metadata="${resourceMetadataUrl(cfg)}"`];
  if (scope) parts.push(`scope="${scope}"`);
  if (problem) parts.push(`error="${problem}"`);
  if (description) parts.push(`error_description="${description}"`);
  return `Bearer ${parts.join(', ')}`;
}
