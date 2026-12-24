import type { ExecutionContext } from '@nestjs/common';

/** A minimal ExecutionContext for unit-testing guards: just the request headers. */
export function httpContext(headers: Record<string, string | undefined> = {}, req: Record<string, unknown> = {}) {
  const request = { headers, ...req };
  const ctx = { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
  return { ctx, request };
}
