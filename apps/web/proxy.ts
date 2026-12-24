import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

// Optimistic check: a session cookie exists. The API still validates the session on every call,
// and pages send people back here on a 401.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const signIn = new URL('/sign-in', request.url);
  signIn.searchParams.set('next', pathname + search);
  return NextResponse.redirect(signIn);
}

// Every page except sign-in and the dev showcase. API routes, Next internals and files with an extension pass through.
export const config = {
  matcher: ['/((?!sign-in|dev/|api/|_next/|.*\\.[^/]+$).*)'],
};
