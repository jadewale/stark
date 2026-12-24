'use client';

import { Loader2Icon, LogOutIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { StarkLogo } from '@/components/brand/stark-logo';
import { PlayerAvatar } from '@/components/profile/player-avatar';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface HeaderUser {
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

const NAV_LINKS = [
  { href: '/games', label: 'Games' },
  { href: '/profile', label: 'Profile' },
] as const;

export function GamesHeader({
  user,
  onSignOut,
  signingOut,
}: {
  user: HeaderUser;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const pathname = usePathname();
  const displayName = user.name?.trim() || user.email?.trim() || 'Player';

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link
            href="/games"
            className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <StarkLogo size="sm" />
          </Link>

          <nav aria-label="Main navigation" className="flex items-center gap-1">
            {NAV_LINKS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href === '/games' && pathname?.startsWith('/games/'));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    active
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/profile"
            aria-label={`Your profile (${displayName})`}
            className="flex items-center gap-2.5 rounded-full border border-border/80 bg-card/80 py-1 pr-1 pl-1 transition-colors outline-none hover:border-border hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:pr-3"
          >
            <PlayerAvatar
              name={user.name}
              email={user.email}
              image={user.image}
              size="sm"
            />
            <span className="hidden max-w-40 truncate text-sm font-medium text-foreground sm:inline">
              {displayName}
            </span>
          </Link>

          <ThemeToggle />

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={signingOut}
            onClick={onSignOut}
          >
            {signingOut ? (
              <Loader2Icon className="animate-spin" aria-hidden />
            ) : (
              <LogOutIcon aria-hidden />
            )}
            <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            <span className="sr-only sm:hidden">Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
