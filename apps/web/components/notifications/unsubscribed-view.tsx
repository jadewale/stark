import Link from 'next/link';
import { StarkLogo } from '@/components/brand/stark-logo';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Where the unsubscribe link in a new-games email lands. `invalid` when the API rejected the link. */
export function UnsubscribedView({ invalid }: { invalid: boolean }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6">
      <StarkLogo size="lg" />
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle>{invalid ? 'This link didn’t work' : 'You’re unsubscribed'}</CardTitle>
          <CardDescription>
            {invalid
              ? 'The unsubscribe link is broken or out of date. Open it again from your latest Stark email.'
              : 'You won’t get emails about new games any more.'}
          </CardDescription>
        </CardHeader>
      </Card>
      <Button asChild variant="outline">
        <Link href="/games">Back to games</Link>
      </Button>
    </main>
  );
}
