/** Where to go after sign-in. Only same-origin paths, so ?next= can't send people off-site. */
export function safeNext(next: string | null | undefined, fallback = '/games'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
