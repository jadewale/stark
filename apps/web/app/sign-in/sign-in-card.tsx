'use client';

import { MailCheckIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { EmailField, Form, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { signIn, useSession } from '@/lib/auth-client';

const schema = z.object({ email: z.email('Enter a valid email') });

type Props = {
  /** Same-origin path to land on after sign-in. */
  next: string;
  /** Set when a magic link bounced back here (expired or already used). */
  linkFailed: boolean;
};

export function SignInCard({ next, linkFailed }: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googlePending, setGooglePending] = useState(false);
  const form = useZodForm(schema, { defaultValues: { email: '' } });

  useEffect(() => {
    if (session) router.replace(next);
  }, [session, next, router]);

  const errorCallbackURL = `/sign-in?${new URLSearchParams({ next, error: '1' })}`;

  async function continueWithGoogle() {
    setGooglePending(true);
    setGoogleError(null);
    const { error } = await signIn.social({ provider: 'google', callbackURL: next, errorCallbackURL });
    // On success the browser is already navigating to Google.
    if (error) {
      setGoogleError(error.message ?? 'Google sign-in is unavailable. Try email instead.');
      setGooglePending(false);
    }
  }

  async function sendLink({ email }: z.output<typeof schema>) {
    const { error } = await signIn.magicLink({ email, callbackURL: next, errorCallbackURL });
    if (error) form.setError('email', { message: error.message ?? 'We could not send the link. Try again.' });
    else setSentTo(email);
  }

  if (sentTo) {
    return (
      <Card className="w-full max-w-sm" role="status">
        <CardHeader className="items-center text-center">
          <span className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <MailCheckIcon className="size-6" />
          </span>
          <CardTitle className="text-xl">Check your inbox</CardTitle>
          <CardDescription>
            We sent a sign-in link to <span className="font-medium text-foreground">{sentTo}</span>. It expires in 5
            minutes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="w-full" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-xl">Sign in to Stark</CardTitle>
        <CardDescription>Join a game in a couple of taps.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {linkFailed && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
            That sign-in didn&apos;t work. The link may have expired or been used already. Try again below.
          </p>
        )}
        <div className="grid gap-2">
          <Button variant="outline" size="lg" onClick={continueWithGoogle} disabled={googlePending}>
            <GoogleIcon />
            Continue with Google
          </Button>
          {googleError && <p className="text-sm text-destructive">{googleError}</p>}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground uppercase">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(sendLink)} noValidate className="grid gap-4">
            <EmailField control={form.control} name="email" label="Email" />
            <SubmitButton size="lg" pendingLabel="Sending link…">
              Continue with email
            </SubmitButton>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
    </svg>
  );
}
