'use client';

import { GAME_FORMATS, JERSEY_COLORS, type GameView, type TeamView } from '@stark/shared';
import { CalendarIcon, CheckCircle2Icon, ClockIcon, Loader2Icon, UsersIcon } from 'lucide-react';
import Link from 'next/link';
import { PlayerAvatar } from '@/components/profile/player-avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { resolveJerseyColor, type JerseyColorPalette } from '@/lib/contracts';
import { cn } from '@/lib/utils';
import { AddToCalendarMenu } from './add-to-calendar-menu';
import { isWhiteJerseyHex, JerseySwatch } from './jersey-swatch';

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatTimeSlot(startsAt: string, endsAt: string): { dateLabel: string; timeLabel: string } {
  const start = new Date(startsAt);
  const end = new Date(endsAt);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { dateLabel: startsAt, timeLabel: '' };
  }

  const startDate = dateFormatter.format(start);
  const endDate = dateFormatter.format(end);
  const startTime = timeFormatter.format(start);
  const endTime = timeFormatter.format(end);

  if (startDate === endDate) {
    return { dateLabel: startDate, timeLabel: `${startTime} – ${endTime}` };
  }
  return { dateLabel: `${startDate} – ${endDate}`, timeLabel: `${startTime} – ${endTime}` };
}

export interface GameCardProps {
  game: GameView;
  pendingTeamId: string | null;
  leaving: boolean;
  jerseyPalette?: JerseyColorPalette;
  onJoin: (game: GameView, team: TeamView) => void;
  onLeave: (game: GameView) => void;
}

export function GameCard({
  game,
  pendingTeamId,
  leaving,
  jerseyPalette = JERSEY_COLORS,
  onJoin,
  onLeave,
}: GameCardProps) {
  const formatLabel = GAME_FORMATS[game.format]?.label ?? game.format;
  const { dateLabel, timeLabel } = formatTimeSlot(game.startsAt, game.endsAt);
  const isAlreadyPlaying = game.myTeamId !== null;
  const isAnyJoinPending = pendingTeamId !== null;

  return (
    <Card className="gap-5 border-border/90 py-5 shadow-sm transition-colors hover:border-border">
      <CardHeader className="gap-2.5 px-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg tracking-tight">{game.name}</CardTitle>
              {isAlreadyPlaying && (
                <span className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                  <CheckCircle2Icon className="size-3" aria-hidden />
                  You&apos;re in
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="size-3.5 shrink-0" aria-hidden />
                {dateLabel}
              </span>
              {timeLabel && (
                <span className="inline-flex items-center gap-1.5">
                  <ClockIcon className="size-3.5 shrink-0" aria-hidden />
                  <span className="tabular-nums">{timeLabel}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {isAlreadyPlaying && <AddToCalendarMenu game={game} />}
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
              {formatLabel}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-5 sm:px-6">
        <div className="grid gap-3 sm:grid-cols-2">
          {game.teams.map((team) => {
            const isMyTeam = game.myTeamId === team.id;
            const isJoiningThisTeam = pendingTeamId === team.id;
            const isFull = team.memberCount >= game.maxSquadSize;
            const spotsLeft = Math.max(0, game.maxSquadSize - team.memberCount);
            const fillPct = Math.min(100, Math.round((team.memberCount / Math.max(1, game.maxSquadSize)) * 100));
            const jersey = resolveJerseyColor(team.jerseyColor, jerseyPalette);
            const isWhite = isWhiteJerseyHex(jersey.hex);
            const members = team.members;

            return (
              <div
                key={team.id}
                className={cn(
                  'flex flex-col justify-between gap-3.5 rounded-lg border p-4 transition-colors',
                  isMyTeam
                    ? 'border-primary/45 bg-primary/[0.06]'
                    : 'border-border/80 bg-background/45',
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <JerseySwatch
                        jerseyColor={team.jerseyColor}
                        teamName={team.name}
                        palette={jerseyPalette}
                      />
                      <span className="truncate font-medium text-foreground">{team.name}</span>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums text-foreground">
                      <UsersIcon className="size-3.5 text-muted-foreground" aria-hidden />
                      {team.memberCount} / {game.maxSquadSize}
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        isWhite && 'ring-1 ring-inset ring-zinc-400/80 dark:ring-zinc-500/80',
                      )}
                      style={{
                        width: `${fillPct}%`,
                        backgroundColor: jersey.hex,
                      }}
                    />
                  </div>

                  {members.length > 0 && (
                    <ul
                      aria-label={`${team.name} players`}
                      className="flex flex-wrap gap-1.5 pt-0.5"
                    >
                      {members.map((member) => (
                        <li key={member.id}>
                          <Link
                            href={`/players/${encodeURIComponent(member.id)}`}
                            className="inline-flex max-w-44 items-center gap-1.5 rounded-full border border-border/75 bg-card/75 py-0.5 pr-2.5 pl-0.5 text-xs font-medium text-foreground transition-colors outline-none hover:border-primary/45 hover:bg-accent/70 focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <PlayerAvatar
                              name={member.name}
                              image={member.image}
                              size="xs"
                            />
                            <span className="truncate">{member.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {isMyTeam
                      ? 'Your squad'
                      : isFull
                        ? 'Squad full'
                        : `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`}
                  </span>

                  {isMyTeam ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={leaving || isAnyJoinPending}
                      aria-busy={leaving}
                      onClick={() => onLeave(game)}
                    >
                      {leaving && <Loader2Icon className="animate-spin" aria-hidden />}
                      {leaving ? 'Leaving…' : 'Leave'}
                    </Button>
                  ) : isJoiningThisTeam ? (
                    <Button type="button" size="sm" disabled aria-busy="true">
                      <Loader2Icon className="animate-spin" aria-hidden />
                      Joining…
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant={isFull ? 'secondary' : 'default'}
                      disabled={isFull || isAlreadyPlaying || isAnyJoinPending || leaving}
                      title={
                        isFull
                          ? 'This team is full'
                          : isAlreadyPlaying
                            ? 'Leave your current team in this game first'
                            : undefined
                      }
                      onClick={() => onJoin(game, team)}
                    >
                      {isFull ? 'Full' : 'Join'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
