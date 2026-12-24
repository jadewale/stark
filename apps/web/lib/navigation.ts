/**
 * Sanitizes a `?next=` redirect target so external URLs or protocol-relative paths
 * cannot be used as open redirects.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/games'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return fallback;
  }
  return raw;
}

export function buildSignInUrl(nextPath?: string): string {
  const safe = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : null;
  if (!safe || safe === '/') return '/sign-in';
  return `/sign-in?next=${encodeURIComponent(safe)}`;
}
