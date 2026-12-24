import { describe, expect, it } from 'vitest';
import { FORMATIONS, formationSlots, GAME_FORMATS, isWeekStart, previousWeekStart, weekRange, weekStartOf } from '../src';

describe('weeks', () => {
  it('starts weeks on Monday UTC', () => {
    expect(weekStartOf(new Date('2026-12-24T23:59:00Z'))).toBe('2026-12-21'); // Thursday
    expect(weekStartOf(new Date('2026-12-21T00:00:00Z'))).toBe('2026-12-21'); // Monday midnight
    expect(weekStartOf(new Date('2026-12-27T23:59:59Z'))).toBe('2026-12-21'); // Sunday
  });

  it('picks the previous full week on Monday morning', () => {
    expect(previousWeekStart(new Date('2026-12-28T09:00:00Z'))).toBe('2026-12-21');
    expect(previousWeekStart(new Date('2027-01-04T09:00:00Z'))).toBe('2026-12-28');
  });

  it('covers Monday to the next Monday', () => {
    expect(weekRange('2026-12-21')).toEqual({ start: new Date('2026-12-21T00:00:00Z'), end: new Date('2026-12-28T00:00:00Z') });
  });

  it('accepts only Mondays as week starts', () => {
    expect(isWeekStart('2026-12-21')).toBe(true);
    expect(isWeekStart('2026-12-22')).toBe(false);
    expect(isWeekStart('2026-13-01')).toBe(false);
    expect(isWeekStart('21/12/2026')).toBe(false);
  });
});

describe('FORMATIONS', () => {
  it('fills exactly one side of each format, with one goalkeeper', () => {
    for (const [format, formations] of Object.entries(FORMATIONS)) {
      for (const f of formations) {
        const slots = formationSlots(f);
        expect(slots.GK).toBe(1);
        expect(slots.GK + slots.DEF + slots.MID + slots.FWD).toBe(GAME_FORMATS[format as keyof typeof GAME_FORMATS].playersPerSide);
      }
    }
  });
});
