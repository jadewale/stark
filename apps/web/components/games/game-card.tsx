'use client';

import { GAME_FORMATS, type GameView, type TeamView } from '@stark/shared';
import { CalendarDaysIcon, ClockIcon, Loader2Icon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { JerseySwatch } from './jersey-swatch';

export type PendingAction = { gameId: string } & ({ kind: 'join'; teamId: string } | { kind: 'leave' });

type Props = {
  game: GameView;
  /** The action in flight on this game, if any. */
  pending: PendingAction | null;
  /** Any action in flight on the page; buttons wait for it. */
  busy: boolean;
  onJoin: (team: TeamView) => void;
  onLeave: () => void;
};

const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export function GameCard({ game, pending, busy, onJoin, onLeave }: Props) {
  const startsAt = new Date(game.startsAt);
  const myTeam = game.teams.find((t) => t.id === game.myTeamId);

  return (
    <Card className={cn(myTeam && 'ring-2 ring-primary/50')}>
      <CardHeader>
        <CardTitle className="text-lg">{game.name}</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDaysIcon className="size-4" />
            {day.format(startsAt)}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <ClockIcon className="size-4" />
            {time.format(startsAt)}–{time.format(new Date(game.endsAt))}
          </span>
        </CardDescription>
        <CardAction>
          <Badge variant="secondary">{GAME_FORMATS[game.format].label}</Badge>
        </CardAction>
      </CardHeader>

      <CardContent>
        {game.teams.length === 0 ? (
          <p className="text-sm text-muted-foreground">Teams haven&apos;t been set up yet.</p>
        ) : (
          <ul className="divide-y">
            {game.teams.map((team) => (
              <TeamRow
                key={team.id}
                team={team}
                maxSquadSize={game.maxSquadSize}
                mine={team.id === game.myTeamId}
                onAnotherTeam={Boolean(myTeam) && team.id !== game.myTeamId}
                joining={pending?.kind === 'join' && pending.teamId === team.id}
                disabled={busy}
                onJoin={() => onJoin(team)}
              />
            ))}
          </ul>
        )}
      </CardContent>

      {myTeam && (
        <CardFooter className="justify-between gap-3 border-t">
          <span className="inline-flex items-center gap-2 text-sm">
            <JerseySwatch color={myTeam.jerseyColor} />
            <span>
              You&apos;re on <span className="font-medium">{myTeam.name}</span>
            </span>
          </span>
          <Button variant="outline" size="sm" onClick={onLeave} disabled={busy}>
            {pending?.kind === 'leave' && <Loader2Icon className="animate-spin" />}
            Leave
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

type TeamRowProps = {
  team: TeamView;
  maxSquadSize: number;
  mine: boolean;
  onAnotherTeam: boolean;
  joining: boolean;
  disabled: boolean;
  onJoin: () => void;
};

function TeamRow({ team, maxSquadSize, mine, onAnotherTeam, joining, disabled, onJoin }: TeamRowProps) {
  const full = team.memberCount >= maxSquadSize;
  const fill = Math.min(team.memberCount / maxSquadSize, 1);

  return (
    <li className="flex items-center gap-3 py-3">
      <JerseySwatch color={team.jerseyColor} className="size-5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{team.name}</span>
          <span className="text-sm text-muted-foreground tabular-nums" aria-label={`${team.memberCount} of ${maxSquadSize} players`}>
            {team.memberCount} / {maxSquadSize}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full', full ? 'bg-muted-foreground/60' : 'bg-primary')}
            style={{ width: `${fill * 100}%` }}
          />
        </div>
      </div>
      <div className="w-20 text-right">
        {mine ? (
          <Badge>Your team</Badge>
        ) : full ? (
          <Button size="sm" variant="secondary" disabled className="w-full">
            Full
          </Button>
        ) : (
          <Button
            size="sm"
            className="w-full"
            onClick={onJoin}
            disabled={disabled || onAnotherTeam}
            title={onAnotherTeam ? 'Leave your team first' : undefined}
          >
            {joining && <Loader2Icon className="animate-spin" />}
            Join
          </Button>
        )}
      </div>
    </li>
  );
}
