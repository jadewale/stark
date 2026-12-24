'use client';

import { LogOutIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { StarkMark } from '@/components/brand/stark-mark';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { signOut, useSession } from '@/lib/auth-client';

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

export function AppHeader() {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const user = session?.user;

  async function handleSignOut() {
    const { error } = await signOut();
    if (error) toast.error('Could not sign out. Try again.');
    else router.replace('/sign-in');
  }

  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4 sm:px-6">
        <StarkMark />
        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          {isPending ? (
            <Skeleton className="h-8 w-32" />
          ) : user ? (
            <div className="flex items-center gap-2">
              <Avatar className="size-8">
                {user.image && <AvatarImage src={user.image} alt="" />}
                <AvatarFallback>{initials(user.name || user.email)}</AvatarFallback>
              </Avatar>
              <span className="hidden max-w-40 truncate text-sm font-medium sm:inline">{user.name || user.email}</span>
            </div>
          ) : null}
          <Button variant="ghost" size="sm" onClick={handleSignOut}>
            <LogOutIcon />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
