import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { parseGroups } from '../admin-guard';
import { resourceUrl, scopeFor, type McpConfig } from './config';
import { SCOPE_NAMES, type ScopeName } from './scopes';

export type McpUser = {
  ownerId: string;
  username: string | null;
  groups: string[];
  scopes: ReadonlySet<ScopeName>;
};

export class InvalidTokenError extends Error {
  constructor(message: string) { super(message); this.name = 'InvalidTokenError'; }
}

export type TokenVerifier = (authorization: string | undefined) => Promise<McpUser>;

// API Gateway's authorizer guards the REST routes, but its 401 cannot point ChatGPT at the
// sign-in, so /mcp checks the token here. The audience check is what keeps tokens apart: one
// issued to the web app has no `aud` and is refused here, one issued to ChatGPT names /mcp
// and is refused by the REST API.
export function createTokenVerifier(cfg: McpConfig, keys?: JWTVerifyGetKey): TokenVerifier {
  const jwks = keys ?? createRemoteJWKSet(new URL(`${cfg.tokenIssuer}/.well-known/jwks.json`));
  return async (authorization) => {
    const token = /^Bearer (\S+)$/i.exec(authorization ?? '')?.[1];
    if (!token) throw new InvalidTokenError('Sign in to CarLog');
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: cfg.tokenIssuer,
        audience: resourceUrl(cfg),
        algorithms: ['RS256'],
        requiredClaims: ['sub', 'exp'],
      });
      if (payload.token_use !== 'access') throw new InvalidTokenError('Not an access token');
      if (typeof payload.client_id !== 'string' || !cfg.clientIds.includes(payload.client_id)) {
        throw new InvalidTokenError('Unknown client');
      }
      if (!payload.sub) throw new InvalidTokenError('No subject');
      const granted = new Set(typeof payload.scope === 'string' ? payload.scope.split(' ') : []);
      return {
        ownerId: payload.sub,
        username: typeof payload.username === 'string' ? payload.username : null,
        groups: parseGroups(payload['cognito:groups']),
        scopes: new Set(SCOPE_NAMES.filter((n) => granted.has(scopeFor(cfg, n)))),
      };
    } catch (err) {
      if (err instanceof InvalidTokenError) throw err;
      // An unreachable key set is our outage, not a bad token: let it surface as a 5xx, so
      // the user is not asked to sign in again for nothing.
      if (err instanceof errors.JWKSTimeout) throw err;
      if (err instanceof errors.JOSEError && err.code !== 'ERR_JOSE_GENERIC') {
        throw new InvalidTokenError('The token is invalid or has expired');
      }
      throw err;
    }
  };
}
