// The new-games digest body, in the welcome email's style: inline-styled tables for every mail client.
import { GAME_FORMATS } from '@stark/shared';
import { escapeHtml as escape } from '../email/html';
import type { DigestGame } from './digest.repository';

export type NewGamesEmail = {
  firstName: string;
  games: DigestGame[];
  gamesUrl: string;
  unsubscribeUrl: string;
  timeZone: string;
};

export function newGamesEmailSubject(count: number) {
  return count === 1 ? 'A new game on Stark' : `${count} new games on Stark`;
}

/** "Thu 14 Jan, 19:00–20:00 UTC", or both dates when the game crosses midnight. */
export function formatSlot(startsAt: Date, endsAt: Date, timeZone: string) {
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone });
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  const zone = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short', timeZone })
    .formatToParts(startsAt)
    .find((p) => p.type === 'timeZoneName')?.value;
  const end = day.format(endsAt) === day.format(startsAt) ? time.format(endsAt) : `${day.format(endsAt)}, ${time.format(endsAt)}`;
  return `${day.format(startsAt)}, ${time.format(startsAt)}–${end} ${zone ?? timeZone}`;
}

function spots(left: number) {
  if (left === 0) return 'full';
  return left === 1 ? '1 spot left' : `${left} spots left`;
}

function gameBlock(game: DigestGame, timeZone: string) {
  const teams = game.teams
    .map((t) => {
      const left = Math.max(0, game.maxSquadSize - t.memberCount);
      return `<tr><td style="font-size:14px;line-height:22px;color:#374151;">${escape(t.name)} <span style="color:#6b7280;">(${escape(t.jerseyColor)})</span> · ${spots(left)}</td></tr>`;
    })
    .join('');
  return `<tr>
              <td style="padding:16px 0;border-top:1px solid #e5e7eb;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr><td style="font-size:17px;font-weight:700;padding-bottom:4px;">${escape(game.name)}</td></tr>
                  <tr><td style="font-size:14px;line-height:22px;color:#374151;padding-bottom:8px;">${GAME_FORMATS[game.format].label} · ${escape(formatSlot(game.startsAt, game.endsAt, timeZone))}</td></tr>
                  ${teams}
                </table>
              </td>
            </tr>`;
}

export function newGamesEmailHtml({ firstName, games, gamesUrl, unsubscribeUrl, timeZone }: NewGamesEmail) {
  const one = games.length === 1;
  const heading = one ? 'a new game is up' : 'new games are up';
  const intro = one ? 'A new game was just added. Grab a spot before it fills up.' : `${games.length} new games were just added. Grab a spot before they fill up.`;
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px;">
            <tr><td style="font-size:22px;font-weight:700;padding-bottom:16px;">Hi ${escape(firstName)}, ${heading}</td></tr>
            <tr><td style="font-size:16px;line-height:24px;padding-bottom:8px;">${intro}</td></tr>
            ${games.map((g) => gameBlock(g, timeZone)).join('\n            ')}
            <tr>
              <td style="padding-top:16px;">
                <a href="${escape(gamesUrl)}" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;font-weight:600;font-size:16px;padding:12px 24px;border-radius:8px;">See games</a>
              </td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
            <tr><td style="font-size:12px;line-height:18px;color:#6b7280;padding:16px 32px;text-align:center;">You get this because new-game emails are on. <a href="${escape(unsubscribeUrl)}" style="color:#6b7280;">Unsubscribe</a></td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
