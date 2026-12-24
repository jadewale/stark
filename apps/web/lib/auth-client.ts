'use client';

import { createAuthClient } from 'better-auth/react';
import { magicLinkClient } from 'better-auth/client/plugins';
import { installDevMockFetch, isMockApiEnabled } from './mock-api';

if (isMockApiEnabled && typeof window !== 'undefined') {
  installDevMockFetch();
}

// Same-origin: Next proxies /api/* to the API, so no baseURL and the session cookie stays first-party.
export const authClient = createAuthClient({ basePath: '/api/auth', plugins: [magicLinkClient()] });

export const { useSession, signIn, signOut } = authClient;
