import type { ScopeName } from './scopes';

// Everything the ChatGPT plugin's server needs to know about where it lives and who signs
// its users in. Built from environment variables set by Terraform (see handler.ts).
export type McpConfig = {
  /** Public origin of the app, e.g. https://carlog.onlytools.click (no trailing slash). */
  origin: string;
  /** Issuer of the shared Only Tools pool: the `iss` of every access token. */
  tokenIssuer: string;
  /** Origin of the shared sign-in page, e.g. https://auth.onlytools.click. */
  authOrigin: string;
  /** App client ids that may call the MCP server. */
  clientIds: string[];
  /** Token OpenAI gives us to prove we own the domain; empty until the plugin is submitted. */
  openAiChallenge: string;
};

// The RFC 8707 resource. ChatGPT sends it on sign-in, Cognito copies it into the token's
// `aud`, and token-verifier.ts refuses a token made for anything else. It is also the
// identifier of the Cognito resource server in only-tools-core, so keep the two in sync.
export const resourceUrl = (cfg: McpConfig): string => `${cfg.origin}/mcp`;

export const resourceMetadataUrl = (cfg: McpConfig): string =>
  `${cfg.origin}/.well-known/oauth-protected-resource/mcp`;

/** Cognito names a custom scope `<resource server identifier>/<scope name>`. */
export const scopeFor = (cfg: McpConfig, name: ScopeName): string => `${resourceUrl(cfg)}/${name}`;
