import { ATTRIBUTE_KEYS } from '@stark/shared';
import { describe, expect, it } from 'vitest';
import { buildProfile } from '../../src/players/profile';

const player = { id: 'p1', name: 'Sam', image: null };
const stat = (attributeKey: string, average: number, count = 1) => ({ attributeKey, average, count, mine: null });

describe('buildProfile', () => {
  it('lists every attribute in registry order, unrated ones with a null average and zero count', () => {
    const profile = buildProfile(player, 'p1', []);
    expect(profile.categories.flatMap((c) => c.attributes.map((a) => a.key))).toEqual(ATTRIBUTE_KEYS);
    expect(profile.overall).toBeNull();
    expect(profile.categories.every((c) => c.average === null)).toBe(true);
    expect(profile.categories[0].attributes[0]).toEqual({
      key: 'pace.acceleration',
      label: 'Acceleration',
      average: null,
      count: 0,
      myRating: null,
    });
  });

  it("averages a category over its rated attributes' averages, not over raw ratings", () => {
    // Acceleration: 2 ratings averaging 5. Sprint speed: 4 ratings averaging 2. Mean of averages is 3.5.
    const profile = buildProfile(player, 'p1', [stat('pace.acceleration', 5, 2), stat('pace.sprint_speed', 2, 4)]);
    const pace = profile.categories.find((c) => c.key === 'pace')!;
    expect(pace.average).toBe(3.5);
    expect(pace.attributes.map((a) => [a.average, a.count])).toEqual([
      [5, 2],
      [2, 4],
    ]);
  });

  it('computes overall over every rated attribute, skipping unrated ones and categories', () => {
    const profile = buildProfile(player, 'p1', [stat('pace.acceleration', 5), stat('pace.sprint_speed', 4), stat('defending.tackling', 3)]);
    expect(profile.overall).toBe(4);
    expect(profile.categories.find((c) => c.key === 'pace')!.average).toBe(4.5);
    expect(profile.categories.find((c) => c.key === 'defending')!.average).toBe(3);
    expect(profile.categories.find((c) => c.key === 'shooting')!.average).toBeNull();
  });

  it('rounds averages to 2 decimals', () => {
    const profile = buildProfile(player, 'p1', [stat('pace.acceleration', 11 / 3, 3)]);
    expect(profile.categories[0].attributes[0].average).toBe(3.67);
    expect(profile.overall).toBe(3.67);
  });

  it("marks the viewer's own profile and carries their rating", () => {
    const mine = { id: 'r1', stars: 4 as const, note: 'quick' };
    const profile = buildProfile(player, 'other', [{ ...stat('pace.acceleration', 4), mine }]);
    expect(profile.isMe).toBe(false);
    expect(buildProfile(player, 'p1', []).isMe).toBe(true);
    expect(profile.categories[0].attributes[0].myRating).toEqual(mine);
  });

  it('ignores stored keys that are no longer in the registry', () => {
    const profile = buildProfile(player, 'p1', [stat('pace.retired_attribute', 1)]);
    expect(profile.overall).toBeNull();
  });
});
