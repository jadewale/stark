'use client';

import type { JerseyColor } from '@stark/shared';
import { CalendarIcon, ClockIcon, Loader2Icon, MailCheckIcon } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { StarkLogo } from '@/components/brand/stark-logo';
import { EmailField, Form, SubmitButton, useZodForm } from '@/components/form';
import { JerseySwatch } from '@/components/games/jersey-swatch';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { signIn, useSession } from '@/lib/auth-client';
import { resolveJerseyColor } from '@/lib/contracts';
import { safeNextPath } from '@/lib/navigation';

const emailSchema = z.object({
  email: z.email('Enter a valid email address'),
});

const PREVIEW_TEAMS: readonly { name: string; jerseyColor: JerseyColor; members: number; max: number }[] = [
  { name: 'Emerald XI', jerseyColor: 'green', members: 4, max: 5 },
  { name: 'Cobalt FC', jerseyColor: 'blue', members: 3, max: 5 },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.68-3.76H1.38v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.38 14.33a7.2 7.2 0 0 1 0-4.66V6.58H1.38a12 12 0 0 0 0 10.84l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.38 6.58l4 3.09A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

export function SignInView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'), '/games');
  const { data: session, isPending: sessionPending } = useSession();

  const [googlePending, setGooglePending] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const form = useZodForm(emailSchema, {
    defaultValues: { email: '' },
  });

  useEffect(() => {
    if (!sessionPending && session) {
      router.replace(nextPath);
    }
  }, [sessionPending, session, nextPath, router]);

  async function handleGoogleSignIn() {
    setGooglePending(true);
    try {
      const result = await signIn.social({
        provider: 'google',
        callbackURL: nextPath,
      });
      if (result?.error) {
        toast.error(result.error.message ?? 'Could not start Google sign-in.');
        setGooglePending(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start Google sign-in.');
      setGooglePending(false);
    }
  }

  async function handleEmailSignIn(values: z.output<typeof emailSchema>) {
    try {
      const result = await signIn.magicLink({
        email: values.email,
        callbackURL: nextPath,
      });
      if (result?.error) {
        toast.error(result.error.message ?? 'Could not send sign-in link.');
        return;
      }
      setSentEmail(values.email);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send sign-in link.');
    }
  }

  async function handleResend() {
    if (!sentEmail) return;
    setResending(true);
    try {
      const result = await signIn.magicLink({
        email: sentEmail,
        callbackURL: nextPath,
      });
      if (result?.error) {
        toast.error(result.error.message ?? 'Could not resend sign-in link.');
        return;
      }
      toast.success('Sign-in link resent', { description: `Sent a fresh link to ${sentEmail}.` });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resend sign-in link.');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="relative min-h-dvh bg-background lg:grid lg:grid-cols-2">
      {/* Corner theme toggle */}
      <div className="absolute top-4 right-4 z-20 sm:top-6 sm:right-6">
        <ThemeToggle />
      </div>

      {/* Left brand panel */}
      <section className="relative flex flex-col justify-between overflow-hidden border-b border-border/80 bg-card/45 px-6 pt-6 pb-8 sm:px-10 sm:py-10 lg:border-r lg:border-b-0 lg:px-14 lg:py-12">
        {/* Floodlit night-pitch glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-28 -left-24 size-96 rounded-full bg-primary/14 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -bottom-28 size-80 rounded-full bg-primary/10 blur-3xl"
        />

        <div className="relative z-10">
          <StarkLogo size="md" />
        </div>

        <div className="relative z-10 my-8 max-w-lg space-y-6 lg:my-0">
          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-[2.6rem] lg:leading-[1.1]">
              Floodlights on. Pick your side.
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground">
              Live squads for every upcoming match. Lock in your shirt before kick-off.
            </p>
          </div>

          {/* Upcoming game preview card */}
          <div className="rounded-xl border border-border/90 bg-card/90 p-5 shadow-sm backdrop-blur-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex size-2 rounded-full bg-primary" aria-hidden />
                  <span className="text-xs font-medium tracking-wide text-primary uppercase">Next match</span>
                </div>
                <p className="text-base font-semibold text-card-foreground">Thursday Floodlight 5s</p>
              </div>
              <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                5-a-side
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="size-3.5" aria-hidden />
                Thu, 25 Dec
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon className="size-3.5" aria-hidden />
                19:00 – 20:00
              </span>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {PREVIEW_TEAMS.map((team) => {
                const fillPct = Math.round((team.members / team.max) * 100);
                const jersey = resolveJerseyColor(team.jerseyColor);
                return (
                  <div
                    key={team.name}
                    className="rounded-lg border border-border/80 bg-background/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <JerseySwatch jerseyColor={team.jerseyColor} size="sm" decorative />
                        <span className="truncate text-sm font-medium text-foreground">{team.name}</span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                        {team.members} / {team.max}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${fillPct}%`, backgroundColor: jersey.hex }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <p className="relative z-10 hidden text-xs text-muted-foreground lg:block">
          One pitch, clean squads, instant spot confirmation.
        </p>
      </section>

      {/* Right auth card */}
      <main className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-12">
        <Card className="w-full max-w-md border-border/90 shadow-md">
          {sentEmail ? (
            <>
              <CardHeader className="text-center">
                <div className="mx-auto mb-2 inline-flex size-12 items-center justify-center rounded-full border border-primary/30 bg-primary/15 text-primary">
                  <MailCheckIcon className="size-6" aria-hidden />
                </div>
                <CardTitle className="text-xl">Check your inbox</CardTitle>
                <CardDescription>
                  We sent a one-time sign-in link to{' '}
                  <span className="font-medium text-foreground">{sentEmail}</span>.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-center text-sm text-muted-foreground">
                  Open the link in your email to continue to Stark. It expires in 5 minutes.
                </p>
                <div className="grid gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={resending}
                    onClick={handleResend}
                  >
                    {resending && <Loader2Icon className="animate-spin" aria-hidden />}
                    {resending ? 'Resending…' : 'Resend link'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setSentEmail(null);
                      form.reset({ email: sentEmail });
                    }}
                  >
                    Use a different email
                  </Button>
                </div>
                <p className="pt-1 text-center text-xs text-muted-foreground">
                  New here? The same steps create your account.
                </p>
              </CardContent>
            </>
          ) : (
            <>
              <CardHeader>
                <CardTitle className="text-xl">Sign in to Stark</CardTitle>
                <CardDescription>Join an upcoming squad in seconds.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full"
                  disabled={googlePending}
                  onClick={handleGoogleSignIn}
                >
                  {googlePending ? <Loader2Icon className="animate-spin" aria-hidden /> : <GoogleIcon />}
                  {googlePending ? 'Connecting to Google…' : 'Continue with Google'}
                </Button>

                <div className="relative flex items-center py-0.5">
                  <Separator className="flex-1" />
                  <span className="px-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">or</span>
                  <Separator className="flex-1" />
                </div>

                <Form {...form}>
                  <form onSubmit={form.handleSubmit(handleEmailSignIn)} noValidate className="grid gap-4">
                    <EmailField
                      control={form.control}
                      name="email"
                      label="Email"
                      placeholder="you@example.com"
                    />
                    <SubmitButton size="lg" className="w-full" pendingLabel="Sending link…">
                      Continue with email
                    </SubmitButton>
                  </form>
                </Form>

                <p className="text-center text-xs text-muted-foreground">
                  New here? The same steps create your account.
                </p>
              </CardContent>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}
