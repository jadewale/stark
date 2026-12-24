import type { GameView } from '@stark/shared';
import { describe, expect, it } from 'vitest';
import {
  buildIcsCalendar,
  calendarDescription,
  calendarSummary,
  escapeIcsText,
  foldIcsLine,
  formatUtcCalendarStamp,
  googleCalendarUrl,
} from '@/lib/calendar';

const GAMES_URL = 'https://stark.example/games';
const NOW = new Date('2026-12-24T06:30:00.000Z');

function unfoldIcs(ics: string): string {
  return ics.replace(/\r\n[ \t]/g, '');
}

function sampleGame(overrides: Partial<GameView> = {}): GameView {
  return {
    id: 'game-evening-clash',
    name: 'Evening Pitch Clash',
    format: 'five_a_side',
    maxSquadSize: 5,
    startsAt: '2026-12-25T19:00:00.000Z',
    endsAt: '2026-12-25T20:00:00.000Z',
    myTeamId: 'team-crimson',
    teams: [
      { id: 'team-gold', name: 'Gold Rovers', jerseyColor: 'yellow', memberCount: 5, members: [] },
      { id: 'team-crimson', name: 'Crimson Athletic', jerseyColor: 'red', memberCount: 4, members: [] },
    ],
    ...overrides,
  };
}

describe('googleCalendarUrl', () => {
  it('encodes the template params and formats dates as UTC YYYYMMDDTHHMMSSZ', () => {
    const url = googleCalendarUrl({
      game: sampleGame({
        name: 'Friday 5s, rain or shine',
        startsAt: '2026-12-25T19:30:05.000+00:00',
        endsAt: '2026-12-25T20:30:05.000Z',
      }),
      gamesUrl: GAMES_URL,
      location: 'Pitch 1, North Gate',
    });

    expect(url.startsWith('https://calendar.google.com/calendar/render?')).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get('action')).toBe('TEMPLATE');
    expect(params.get('text')).toBe('Stark: Friday 5s, rain or shine (5-a-side)');
    expect(params.get('dates')).toBe('20261225T193005Z/20261225T203005Z');
    expect(params.get('details')).toBe(
      'Team: Crimson Athletic\nJersey: Red\nhttps://stark.example/games',
    );
    expect(params.get('location')).toBe('Pitch 1, North Gate');
    expect(url).toContain(encodeURIComponent('Stark: Friday 5s, rain or shine (5-a-side)'));
    expect(url).toContain(encodeURIComponent('Pitch 1, North Gate'));
    expect(url).toContain('%0A');
  });

  it('formats non-UTC ISO timestamps in UTC', () => {
    expect(formatUtcCalendarStamp('2026-06-01T15:04:05+02:00')).toBe('20260601T130405Z');
    expect(calendarSummary(sampleGame({ format: 'eleven_a_side' }))).toBe(
      'Stark: Evening Pitch Clash (11-a-side)',
    );
  });
});

describe('buildIcsCalendar', () => {
  it('writes an RFC 5545 calendar with a stable UID, UTC stamps and CRLF endings', () => {
    const ics = buildIcsCalendar({ game: sampleGame(), gamesUrl: GAMES_URL, now: NOW });

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
    expect(ics.replace(/\r\n/g, '')).not.toContain('\r');

    expect(ics).toContain('UID:game-game-evening-clash@stark\r\n');
    expect(ics).toContain('DTSTAMP:20261224T063000Z\r\n');
    expect(ics).toContain('DTSTART:20261225T190000Z\r\n');
    expect(ics).toContain('DTEND:20261225T200000Z\r\n');
    expect(ics).toContain('SUMMARY:Stark: Evening Pitch Clash (5-a-side)\r\n');
    expect(unfoldIcs(ics)).toContain(
      'DESCRIPTION:Team: Crimson Athletic\\nJersey: Red\\nhttps://stark.example/games\r\n',
    );
    expect(ics).toContain('LOCATION:Stark pitch\r\n');
    expect(ics).toMatch(/\r\nUID:game-game-evening-clash@stark\r\n/);
    expect(buildIcsCalendar({ game: sampleGame(), gamesUrl: GAMES_URL, now: NOW })).toBe(ics);
  });

  it('escapes commas, semicolons, backslashes and newlines in TEXT values', () => {
    expect(escapeIcsText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
    expect(calendarDescription(sampleGame({
      teams: [
        { id: 'team-crimson', name: 'Reds; FC, United', jerseyColor: 'red', memberCount: 3, members: [] },
      ],
    }), GAMES_URL)).toBe('Team: Reds; FC, United\nJersey: Red\nhttps://stark.example/games');

    const ics = buildIcsCalendar({
      game: sampleGame({
        name: 'Clash; rain, shine\\night',
        teams: [
          { id: 'team-crimson', name: 'Reds; FC, United', jerseyColor: 'red', memberCount: 3, members: [] },
        ],
      }),
      gamesUrl: GAMES_URL,
      location: 'Hall A; west, door',
      now: NOW,
    });

    expect(ics).toContain('SUMMARY:Stark: Clash\\; rain\\, shine\\\\night (5-a-side)\r\n');
    expect(unfoldIcs(ics)).toContain(
      'DESCRIPTION:Team: Reds\\; FC\\, United\\nJersey: Red\\nhttps://stark.example/games\r\n',
    );
    expect(ics).toContain('LOCATION:Hall A\\; west\\, door\r\n');
  });

  it('folds lines at 75 octets without splitting UTF-8 characters', () => {
    const unfolded = `SUMMARY:${'é'.repeat(40)}`;
    const folded = foldIcsLine(unfolded);
    expect(new TextEncoder().encode(unfolded).length).toBeGreaterThan(75);

    const physical = folded.split('\r\n');
    expect(physical.length).toBeGreaterThan(1);
    for (const [index, line] of physical.entries()) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
      if (index > 0) expect(line.startsWith(' ')).toBe(true);
      expect(line.includes('\uFFFD')).toBe(false);
    }

    const ics = buildIcsCalendar({
      game: sampleGame({ name: `${'Night '.repeat(20)}Kickoff` }),
      gamesUrl: GAMES_URL,
      now: NOW,
    });
    const icsLines = ics.split('\r\n').filter(Boolean);
    const summaryStart = icsLines.findIndex((line) => line.startsWith('SUMMARY:'));
    expect(summaryStart).toBeGreaterThanOrEqual(0);
    expect(icsLines[summaryStart + 1]?.startsWith(' ')).toBe(true);
    for (const line of icsLines) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});
