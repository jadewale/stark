'use client';

import { Loader2Icon, LogOutIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { StarkLogo } from '@/components/brand/stark-logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';

export interface HeaderUser {
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name ?? '').trim() || (email ?? '').trim();
  if (!source) return 'P';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function GamesHeader({
  user,
  onSignOut,
  signingOut,
}: {
  user: HeaderUser;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const displayName = user.name?.trim() || user.email?.trim() || 'Player';
  const showImage = Boolean(user.image) && !avatarFailed;

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/games"
          className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <StarkLogo size="sm" />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 rounded-full border border-border/80 bg-card/80 py-1 pr-3 pl-1">
            {showImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- external Google/OAuth avatar URL
              <img
                src={user.image!}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="size-7 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden
                className="inline-flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary"
              >
                {getInitials(user.name, user.email)}
              </span>
            )}
            <span className="hidden max-w-40 truncate text-sm font-medium text-foreground sm:inline">
              {displayName}
            </span>
          </div>

          <ThemeToggle />

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={signingOut}
            onClick={onSignOut}
          >
            {signingOut ? <Loader2Icon className="animate-spin" aria-hidden /> : <LogOutIcon aria-hidden />}
            <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            <span className="sr-only sm:hidden">Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
