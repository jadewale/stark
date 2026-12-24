'use client';

import { JERSEY_COLORS, type GameView, type TeamView } from '@stark/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircleIcon, CalendarX2Icon, Loader2Icon, RefreshCwIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { isApiError } from '@/lib/api';
import { signOut, useSession } from '@/lib/auth-client';
import { toJerseyColorPalette } from '@/lib/contracts';
import { buildSignInUrl } from '@/lib/navigation';
import { queryKeys, useGames, useJerseyColors, useJoinTeam, useLeaveGame } from '@/lib/queries';
import { useRealtime } from '@/lib/use-realtime';
import { cn } from '@/lib/utils';
import { GameCard } from './game-card';
import { GamesHeader } from './games-header';

function GamesSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Loading games">
      {[0, 1, 2].map((idx) => (
        <Card key={idx} className="gap-5 py-5">
          <div className="space-y-3 px-6">
            <div className="flex items-center justify-between gap-4">
              <div className="h-5 w-48 animate-pulse rounded bg-muted" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="h-4 w-56 animate-pulse rounded bg-muted/70" />
          </div>
          <div className="grid gap-3 px-6 sm:grid-cols-2">
            {[0, 1].map((t) => (
              <div key={t} className="h-28 animate-pulse rounded-lg border border-border/60 bg-muted/40" />
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function GamesPageClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = useSession();

  const [signingOut, setSigningOut] = useState(false);
  const [leavingByGame, setLeavingByGame] = useState<Record<string, boolean>>({});

  const redirectToSignIn = useCallback(() => {
    router.replace(buildSignInUrl('/games'));
  }, [router]);

  useEffect(() => {
    if (!sessionPending && !session) {
      redirectToSignIn();
    }
  }, [sessionPending, session, redirectToSignIn]);

  const gamesQuery = useGames({ enabled: Boolean(session) });
  const jerseyColorsQuery = useJerseyColors({ enabled: Boolean(session) });
  const jerseyPalette = useMemo(
    () => (jerseyColorsQuery.data ? toJerseyColorPalette(jerseyColorsQuery.data) : JERSEY_COLORS),
    [jerseyColorsQuery.data],
  );
  const joinTeamMutation = useJoinTeam();
  const leaveGameMutation = useLeaveGame();

  const {
    status: realtimeStatus,
    pendingJoinsByGame,
    startPendingJoin,
    registerJoinRequest,
    clearPendingJoin,
  } = useRealtime({ enabled: Boolean(session) });

  useEffect(() => {
    if (isApiError(gamesQuery.error) && gamesQuery.error.status === 401) {
      redirectToSignIn();
    }
  }, [gamesQuery.error, redirectToSignIn]);

  async function handleJoin(game: GameView, team: TeamView) {
    startPendingJoin(game.id, team.id);

    try {
      const result = await joinTeamMutation.mutateAsync({
        gameId: game.id,
        teamId: team.id,
      });

      // Fallback when tested against a synchronous 204 API without the async queue.
      if (!result || !result.requestId) {
        clearPendingJoin(game.id);
        toast.success(`Joined ${team.name}`, { description: game.name });
        await queryClient.invalidateQueries({ queryKey: queryKeys.games });
        return;
      }

      registerJoinRequest(result.requestId, {
        gameId: game.id,
        teamId: team.id,
        teamName: team.name,
        gameName: game.name,
      });
    } catch (err) {
      clearPendingJoin(game.id);
      if (isApiError(err) && err.status === 401) {
        redirectToSignIn();
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not join that team.');
    }
  }

  async function handleLeave(game: GameView) {
    setLeavingByGame((prev) => ({ ...prev, [game.id]: true }));
    try {
      await leaveGameMutation.mutateAsync(game.id);
      toast.success('Left game', { description: `You left ${game.name}.` });
    } catch (err) {
      if (isApiError(err) && err.status === 401) {
        redirectToSignIn();
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not leave this game.');
    } finally {
      setLeavingByGame((prev) => {
        const next = { ...prev };
        delete next[game.id];
        return next;
      });
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      queryClient.clear();
      router.replace('/sign-in');
    } catch {
      toast.error('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  if (sessionPending || !session) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-6">
        <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" aria-hidden />
          <span>{sessionPending ? 'Checking your session…' : 'Redirecting to sign in…'}</span>
        </div>
      </div>
    );
  }

  const games = gamesQuery.data ?? [];

  return (
    <div className="min-h-dvh bg-background">
      <GamesHeader user={session.user} onSignOut={handleSignOut} signingOut={signingOut} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Upcoming games
            </h1>
            <p className="text-sm text-muted-foreground">
              Pick a side with an open spot. Confirmations arrive live.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                aria-hidden
                className={cn(
                  'size-2 rounded-full',
                  realtimeStatus === 'connected'
                    ? 'bg-primary'
                    : realtimeStatus === 'connecting'
                      ? 'animate-pulse bg-amber-400'
                      : 'bg-muted-foreground/50',
                )}
              />
              {realtimeStatus === 'connected'
                ? 'Live'
                : realtimeStatus === 'connecting'
                  ? 'Connecting…'
                  : 'Offline'}
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={gamesQuery.isPending || gamesQuery.isFetching}
              onClick={() => void gamesQuery.refetch()}
            >
              <RefreshCwIcon
                className={cn('size-3.5', gamesQuery.isFetching && !gamesQuery.isPending && 'animate-spin')}
                aria-hidden
              />
              Refresh
            </Button>
          </div>
        </div>

        {gamesQuery.isPending ? (
          <GamesSkeleton />
        ) : gamesQuery.isError ? (
          <Card className="border-destructive/35 py-10">
            <CardContent className="flex flex-col items-center gap-4 text-center">
              <div className="inline-flex size-11 items-center justify-center rounded-full bg-destructive/15 text-destructive">
                <AlertCircleIcon className="size-5" aria-hidden />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">Couldn&apos;t load upcoming games</h2>
                <p className="max-w-md text-sm text-muted-foreground">
                  {gamesQuery.error.message || 'Could not load upcoming games.'}
                </p>
              </div>
              <Button type="button" onClick={() => void gamesQuery.refetch()}>
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : games.length === 0 ? (
          <Card className="py-12">
            <CardContent className="flex flex-col items-center gap-4 text-center">
              <div className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground">
                <CalendarX2Icon className="size-5" aria-hidden />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">No upcoming games yet</h2>
                <p className="max-w-md text-sm text-muted-foreground">
                  New matches will show up here as soon as the pitch schedule is posted.
                </p>
              </div>
              <Button type="button" variant="outline" onClick={() => void gamesQuery.refetch()}>
                Check again
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {games.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                pendingTeamId={pendingJoinsByGame[game.id] ?? null}
                leaving={Boolean(leavingByGame[game.id])}
                jerseyPalette={jerseyPalette}
                onJoin={handleJoin}
                onLeave={handleLeave}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
