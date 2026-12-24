'use client';

import type { GameView } from '@stark/shared';
import { CalendarPlusIcon, DownloadIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { buildIcsCalendar, googleCalendarUrl, icsFileName } from '@/lib/calendar';

function gamesPageUrl(): string {
  return new URL('/games', window.location.origin).toString();
}

function downloadIcs(game: GameView, ics: string) {
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = icsFileName(game);
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

export function AddToCalendarMenu({ game }: { game: GameView }) {
  if (game.myTeamId === null) return null;

  function openGoogleCalendar() {
    window.open(googleCalendarUrl({ game, gamesUrl: gamesPageUrl() }), '_blank', 'noopener,noreferrer');
  }

  function downloadCalendarFile() {
    downloadIcs(game, buildIcsCalendar({ game, gamesUrl: gamesPageUrl() }));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <CalendarPlusIcon aria-hidden />
          Add to calendar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={openGoogleCalendar}>Google Calendar</DropdownMenuItem>
        <DropdownMenuItem onSelect={downloadCalendarFile}>
          <DownloadIcon aria-hidden />
          Download .ics
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
