import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SignInView } from '@/components/auth/sign-in-view';

export const metadata: Metadata = {
  title: 'Sign in',
};

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
          Loading…
        </div>
      }
    >
      <SignInView />
    </Suspense>
  );
}
