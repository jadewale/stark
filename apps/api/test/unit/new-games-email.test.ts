import { describe, expect, it } from 'vitest';
import { formatSlot, newGamesEmailHtml, newGamesEmailSubject } from '../../src/notifications/new-games-email.html';

const game = {
  id: 'g1',
  name: 'Thursday <5s>',
  format: 'five_a_side' as const,
  startsAt: new Date('2027-01-14T19:00:00.000Z'),
  endsAt: new Date('2027-01-14T20:00:00.000Z'),
  maxSquadSize: 7,
  teams: [
    { name: 'Reds', jerseyColor: 'red', memberCount: 6 },
    { name: 'Blues', jerseyColor: 'blue', memberCount: 7 },
  ],
};

const html = newGamesEmailHtml({
  firstName: 'Ada',
  games: [game, { ...game, id: 'g2', name: 'Sunday 11s', format: 'eleven_a_side', maxSquadSize: 16 }],
  gamesUrl: 'https://app.example.test/games',
  unsubscribeUrl: 'https://app.example.test/api/notifications/unsubscribe?token=a.b&x=1',
  timeZone: 'UTC',
});

describe('new-games email', () => {
  it('lists each game with its format, slot, and teams with free spots', () => {
    expect(html).toContain('Hi Ada, new games are up');
    expect(html).toContain('2 new games were just added');
    expect(html).toContain('5-a-side · Thu 14 Jan, 19:00–20:00 UTC');
    expect(html).toContain('11-a-side');
    expect(html).toContain('Reds <span style="color:#6b7280;">(red)</span> · 1 spot left');
    expect(html).toContain('Blues <span style="color:#6b7280;">(blue)</span> · full');
    expect(html).toContain('Blues <span style="color:#6b7280;">(blue)</span> · 9 spots left');
  });

  it('links to the games page and to unsubscribe', () => {
    expect(html).toContain('href="https://app.example.test/games"');
    expect(html).toContain('href="https://app.example.test/api/notifications/unsubscribe?token=a.b&amp;x=1"');
    expect(html).toContain('Unsubscribe');
  });

  it('escapes game names', () => {
    expect(html).toContain('Thursday &lt;5s&gt;');
    expect(html).not.toContain('<5s>');
  });

  it('matches the welcome email\'s card and button styles', () => {
    expect(html).toContain('max-width:480px;background:#ffffff;border-radius:12px;padding:32px;');
    expect(html).toContain('background:#16a34a;color:#ffffff');
  });

  it('speaks of one game in the singular', () => {
    const single = newGamesEmailHtml({ firstName: 'Ada', games: [game], gamesUrl: 'u', unsubscribeUrl: 'v', timeZone: 'UTC' });
    expect(single).toContain('Hi Ada, a new game is up');
    expect(single).toContain('A new game was just added.');
  });

  it('says how many games in the subject', () => {
    expect(newGamesEmailSubject(1)).toBe('A new game on Stark');
    expect(newGamesEmailSubject(3)).toBe('3 new games on Stark');
  });
});

describe('formatSlot', () => {
  it('prints times in the given zone', () => {
    expect(formatSlot(game.startsAt, game.endsAt, 'Europe/London')).toBe('Thu 14 Jan, 19:00–20:00 GMT');
    const summer = [new Date('2027-07-14T18:00:00.000Z'), new Date('2027-07-14T19:00:00.000Z')] as const;
    expect(formatSlot(...summer, 'Europe/London')).toBe('Wed 14 Jul, 19:00–20:00 BST');
  });

  it('names both days when a game crosses midnight', () => {
    expect(formatSlot(new Date('2027-01-14T23:00:00.000Z'), new Date('2027-01-15T00:30:00.000Z'), 'UTC')).toBe(
      'Thu 14 Jan, 23:00–Fri 15 Jan, 00:30 UTC',
    );
  });
});
