import type { AuthInfo } from '@modelcontextprotocol/server';

/** Who is calling the MCP server. Decides which tools exist for the request. */
export type McpPrincipal = { role: 'admin' } | { role: 'player'; userId: string };

/** The SDK passes auth through as AuthInfo; the principal rides in `extra`. */
export function toAuthInfo(principal: McpPrincipal): AuthInfo {
  return { token: '', clientId: principal.role, scopes: [principal.role], extra: { principal } };
}

export function principalOf(auth: AuthInfo | undefined): McpPrincipal {
  const principal = auth?.extra?.principal as McpPrincipal | undefined;
  if (!principal) throw new Error('MCP request reached the server without a principal');
  return principal;
}
