'use client';

import { installDevMockFetch, isMockApiEnabled } from '@/lib/mock-api';

/**
 * Installs the dev-only browser fetch mock before child components run effects
 * (such as Better Auth's `useSession`). Inert in production or without
 * `NEXT_PUBLIC_MOCK_API=1`.
 */
export function DevMockGate() {
  if (isMockApiEnabled && typeof window !== 'undefined') {
    installDevMockFetch();
  }
  return null;
}
