'use client';

import { AlertCircleIcon, CalendarX2Icon, Loader2Icon, RefreshCwIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { signOut, useSession } from '@/lib/auth-client';
import type { GameView, SocketPayloads, SOCKET_EVENTS, TeamView } from '@/lib/contracts';
import { ApiError, fetchGames, leaveGame, requestJoinTeam } from '@/lib/games-api';
import { buildSignInUrl } from '@/lib/navigation';
import { useRealtime } from '@/lib/use-realtime';
import { cn } from '@/lib/utils';
import { GameCard } from './game-card';
import { GamesHeader } from './games-header';

const JOIN_TIMEOUT_MS = 15_000;

interface PendingJoinEntry {
  gameId: string;
  teamId: string;
  teamName: string;
  gameName: string;
  timerId: number;
}

type BufferedJoinResult =
  | { type: 'succeeded' }
  | { type: 'failed'; message: string };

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
  const { data: session, isPending: sessionPending } = useSession();

  const [games, setGames] = useState<GameView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  // Maps gameId -> teamId currently waiting for a join result.
  const [pendingJoinsByGame, setPendingJoinsByGame] = useState<Record<string, string>>({});
  // Maps gameId -> true while leaving.
  const [leavingByGame, setLeavingByGame] = useState<Record<string, boolean>>({});

  // Request-id tracking for socket correlation and 15-second timeouts.
  const pendingByRequestRef = useRef<Map<string, PendingJoinEntry>>(new Map());
  // Buffers socket results that arrive before the 202 HTTP body finishes parsing.
  const bufferedResultsRef = useRef<Map<string, BufferedJoinResult>>(new Map());

  const redirectToSignIn = useCallback(() => {
    router.replace(buildSignInUrl('/games'));
  }, [router]);

  useEffect(() => {
    if (!sessionPending && !session) {
      redirectToSignIn();
    }
  }, [sessionPending, session, redirectToSignIn]);

  // Clear any pending join timers on unmount.
  useEffect(() => {
    const pendingMap = pendingByRequestRef.current;
    return () => {
      for (const entry of pendingMap.values()) {
        window.clearTimeout(entry.timerId);
      }
      pendingMap.clear();
    };
  }, []);

  const loadGames = useCallback(
    async (opts?: { silent?: boolean; signal?: AbortSignal }) => {
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const data = await fetchGames(opts?.signal);
        setGames(data);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 401) {
          redirectToSignIn();
          return;
        }
        setLoadError(err instanceof Error ? err.message : 'Could not load upcoming games.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [redirectToSignIn],
  );

  useEffect(() => {
    if (sessionPending || !session) return;
    const controller = new AbortController();
    void loadGames({ signal: controller.signal });
    return () => controller.abort();
  }, [sessionPending, session, loadGames]);

  const clearPendingGame = useCallback((gameId: string) => {
    setPendingJoinsByGame((prev) => {
      if (!(gameId in prev)) return prev;
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
  }, []);

  const settleJoinResult = useCallback(
    (requestId: string, result: BufferedJoinResult) => {
      const entry = pendingByRequestRef.current.get(requestId);
      if (!entry) {
        // Socket event arrived before the 202 response registered this requestId; buffer briefly.
        bufferedResultsRef.current.set(requestId, result);
        window.setTimeout(() => {
          bufferedResultsRef.current.delete(requestId);
        }, JOIN_TIMEOUT_MS);
        return;
      }

      window.clearTimeout(entry.timerId);
      pendingByRequestRef.current.delete(requestId);
      clearPendingGame(entry.gameId);

      if (result.type === 'succeeded') {
        toast.success(`Joined ${entry.teamName}`, {
          description: entry.gameName,
        });
      } else {
        toast.error(result.message || 'Could not join team');
      }

      void loadGames({ silent: true });
    },
    [clearPendingGame, loadGames],
  );

  const handleJoinSucceeded = useCallback(
    (payload: SocketPayloads[typeof SOCKET_EVENTS.joinSucceeded]) => {
      settleJoinResult(payload.requestId, { type: 'succeeded' });
    },
    [settleJoinResult],
  );

  const handleJoinFailed = useCallback(
    (payload: SocketPayloads[typeof SOCKET_EVENTS.joinFailed]) => {
      settleJoinResult(payload.requestId, {
        type: 'failed',
        message: payload.message,
      });
    },
    [settleJoinResult],
  );

  const { status: realtimeStatus } = useRealtime({
    enabled: Boolean(session),
    onJoinSucceeded: handleJoinSucceeded,
    onJoinFailed: handleJoinFailed,
  });

  async function handleJoin(game: GameView, team: TeamView) {
    setPendingJoinsByGame((prev) => ({ ...prev, [game.id]: team.id }));

    try {
      const result = await requestJoinTeam(game.id, team.id);

      if (result.status === 'joined') {
        clearPendingGame(game.id);
        toast.success(`Joined ${team.name}`, { description: game.name });
        void loadGames({ silent: true });
        return;
      }

      const { requestId } = result;
      const timerId = window.setTimeout(() => {
        const entry = pendingByRequestRef.current.get(requestId);
        if (!entry) return;
        pendingByRequestRef.current.delete(requestId);
        clearPendingGame(entry.gameId);
        toast.error('Join request timed out', {
          description: "We didn't get a confirmation in time. Refreshing games to check your spot.",
        });
        void loadGames({ silent: true });
      }, JOIN_TIMEOUT_MS);

      pendingByRequestRef.current.set(requestId, {
        gameId: game.id,
        teamId: team.id,
        teamName: team.name,
        gameName: game.name,
        timerId,
      });

      // If the socket event already arrived while parsing the 202 response, apply it now.
      const buffered = bufferedResultsRef.current.get(requestId);
      if (buffered) {
        bufferedResultsRef.current.delete(requestId);
        settleJoinResult(requestId, buffered);
      }
    } catch (err) {
      clearPendingGame(game.id);
      if (err instanceof ApiError && err.status === 401) {
        redirectToSignIn();
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not join that team.');
    }
  }

  async function handleLeave(game: GameView) {
    setLeavingByGame((prev) => ({ ...prev, [game.id]: true }));
    try {
      await leaveGame(game.id);
      toast.success('Left game', { description: `You left ${game.name}.` });
      void loadGames({ silent: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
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
              disabled={loading || refreshing}
              onClick={() => void loadGames({ silent: !loadError })}
            >
              <RefreshCwIcon className={cn('size-3.5', refreshing && 'animate-spin')} aria-hidden />
              Refresh
            </Button>
          </div>
        </div>

        {loading ? (
          <GamesSkeleton />
        ) : loadError ? (
          <Card className="border-destructive/35 py-10">
            <CardContent className="flex flex-col items-center gap-4 text-center">
              <div className="inline-flex size-11 items-center justify-center rounded-full bg-destructive/15 text-destructive">
                <AlertCircleIcon className="size-5" aria-hidden />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">Couldn&apos;t load upcoming games</h2>
                <p className="max-w-md text-sm text-muted-foreground">{loadError}</p>
              </div>
              <Button type="button" onClick={() => void loadGames()}>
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
              <Button type="button" variant="outline" onClick={() => void loadGames()}>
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
