'use client';

import type { GameView } from '@stark/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { GameCard, type PendingAction } from '@/components/games/game-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, gamesApi } from '@/lib/games-api';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; games: GameView[] };

export function GamesList() {
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [pending, setPending] = useState<PendingAction | null>(null);

  const handleError = useCallback(
    (err: unknown) => {
      // The session cookie can outlive the session; the proxy only checks that it exists.
      if (err instanceof ApiError && err.status === 401) router.replace('/sign-in?next=/games');
      return err instanceof Error ? err.message : 'Something went wrong. Try again.';
    },
    [router],
  );

  const refresh = useCallback(async () => {
    try {
      setLoad({ status: 'ready', games: await gamesApi.list() });
    } catch (err) {
      setLoad({ status: 'error', message: handleError(err) });
    }
  }, [handleError]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function run(action: PendingAction, call: () => Promise<void>, success: string) {
    setPending(action);
    try {
      await call();
      toast.success(success);
    } catch (err) {
      toast.error(handleError(err));
    }
    await refresh(); // either way: counts may have moved
    setPending(null);
  }

  if (load.status === 'loading') {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (load.status === 'error') {
    return (
      <div className="rounded-xl border p-8 text-center">
        <p className="mb-4 text-muted-foreground">{load.message}</p>
        <Button variant="outline" onClick={() => { setLoad({ status: 'loading' }); refresh(); }}>
          Try again
        </Button>
      </div>
    );
  }

  if (load.games.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center">
        <p className="font-medium">No upcoming games yet</p>
        <p className="text-sm text-muted-foreground">New games show up here as soon as they&apos;re scheduled.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {load.games.map((game) => (
        <GameCard
          key={game.id}
          game={game}
          pending={pending?.gameId === game.id ? pending : null}
          busy={pending !== null}
          onJoin={(team) =>
            run({ gameId: game.id, kind: 'join', teamId: team.id }, () => gamesApi.join(game.id, team.id), `You're on ${team.name}`)
          }
          onLeave={() => run({ gameId: game.id, kind: 'leave' }, () => gamesApi.leave(game.id), `You left ${game.name}`)}
        />
      ))}
    </div>
  );
}
