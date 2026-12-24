'use client';

import { Loader2Icon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { StarkLogo } from '@/components/brand/stark-logo';
import { useSession } from '@/lib/auth-client';

export default function HomePage() {
  const router = useRouter();
  const { data: session, isPending } = useSession();

  useEffect(() => {
    if (isPending) return;
    router.replace(session ? '/games' : '/sign-in');
  }, [isPending, session, router]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6">
      <StarkLogo size="lg" />
      <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" aria-hidden />
        <span>Loading your pitch…</span>
      </div>
    </main>
  );
}
