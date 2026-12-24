import { GAME_FORMATS, JERSEY_COLORS, type GameView, type JerseyColor } from '@stark/shared';

const GOOGLE_CALENDAR_RENDER = 'https://calendar.google.com/calendar/render';
const DEFAULT_LOCATION = 'Stark pitch';
const ICS_PRODID = '-//Stark//Games//EN';
const textEncoder = new TextEncoder();

export interface CalendarEventInput {
  game: GameView;
  /** Absolute URL of `/games`, included in the event details. */
  gamesUrl: string;
  location?: string;
  /** Stamp used for DTSTAMP. Defaults to now. */
  now?: Date;
}

/** Formats an ISO timestamp as UTC `YYYYMMDDTHHMMSSZ`. */
export function formatUtcCalendarStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid calendar date: ${iso}`);
  }
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

export function calendarSummary(game: GameView): string {
  const formatLabel = GAME_FORMATS[game.format]?.label ?? game.format;
  return `Stark: ${game.name} (${formatLabel})`;
}

function jerseyLabel(key: string): string {
  if (Object.prototype.hasOwnProperty.call(JERSEY_COLORS, key)) {
    return JERSEY_COLORS[key as JerseyColor].label;
  }
  return key;
}

export function calendarDescription(game: GameView, gamesUrl: string): string {
  const team = game.teams.find((entry) => entry.id === game.myTeamId);
  if (!team) {
    return gamesUrl;
  }
  return [`Team: ${team.name}`, `Jersey: ${jerseyLabel(team.jerseyColor)}`, gamesUrl].join('\n');
}

function encodeQuery(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
}

/** Google Calendar template URL. Dates are UTC from `startsAt` / `endsAt`. */
export function googleCalendarUrl({ game, gamesUrl, location = DEFAULT_LOCATION }: CalendarEventInput): string {
  const query = encodeQuery({
    action: 'TEMPLATE',
    text: calendarSummary(game),
    dates: `${formatUtcCalendarStamp(game.startsAt)}/${formatUtcCalendarStamp(game.endsAt)}`,
    details: calendarDescription(game, gamesUrl),
    location,
  });
  return `${GOOGLE_CALENDAR_RENDER}?${query}`;
}

/** Escapes `\`, `;`, `,` and newlines for an RFC 5545 TEXT value. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Folds a content line at 75 octets, per RFC 5545 §3.1. Continuation lines start with a space. */
export function foldIcsLine(line: string): string {
  const bytes = textEncoder.encode(line);
  if (bytes.length <= 75) return line;

  const decoder = new TextDecoder();
  const parts: string[] = [];
  let offset = 0;
  let first = true;

  while (offset < bytes.length) {
    const limit = first ? 75 : 74;
    let end = Math.min(offset + limit, bytes.length);
    while (end > offset && end < bytes.length && (bytes[end]! & 0b1100_0000) === 0b1000_0000) {
      end -= 1;
    }
    if (end === offset) {
      end = Math.min(offset + limit, bytes.length);
    }
    const chunk = decoder.decode(bytes.subarray(offset, end));
    parts.push(first ? chunk : ` ${chunk}`);
    offset = end;
    first = false;
  }

  return parts.join('\r\n');
}

function icsProperty(name: string, value: string, escape = true): string {
  return foldIcsLine(`${name}:${escape ? escapeIcsText(value) : value}`);
}

export function icsFileName(game: GameView): string {
  const slug = game.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `stark-${slug || game.id}.ics`;
}

/** RFC 5545 VCALENDAR with one VEVENT. Lines end with CRLF. */
export function buildIcsCalendar({
  game,
  gamesUrl,
  location = DEFAULT_LOCATION,
  now = new Date(),
}: CalendarEventInput): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${ICS_PRODID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    icsProperty('UID', `game-${game.id}@stark`, false),
    icsProperty('DTSTAMP', formatUtcCalendarStamp(now.toISOString()), false),
    icsProperty('DTSTART', formatUtcCalendarStamp(game.startsAt), false),
    icsProperty('DTEND', formatUtcCalendarStamp(game.endsAt), false),
    icsProperty('SUMMARY', calendarSummary(game)),
    icsProperty('DESCRIPTION', calendarDescription(game, gamesUrl)),
    icsProperty('LOCATION', location),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}
