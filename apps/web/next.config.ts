import path from 'node:path';
import type { NextConfig } from 'next';

// Baked in at build time. The browser only talks to the web origin; /api/* is proxied to the API,
// so the session cookie stays first-party.
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

const config: NextConfig = {
  output: 'standalone',
  // Trace files from the monorepo root so workspace packages end up in the standalone build.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default config;
