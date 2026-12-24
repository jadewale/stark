import { describe, expect, it } from 'vitest';
import { ATTRIBUTE_CATEGORIES, ATTRIBUTE_KEYS, isAttributeKey, RATING_NOTE_MAX_LENGTH, STAR_MAX, STAR_MIN, STAR_RATINGS } from '../src';

describe('ATTRIBUTE_CATEGORIES', () => {
  it('has the six categories in order with the 22 listed attributes', () => {
    expect(ATTRIBUTE_CATEGORIES.map((c) => [c.key, c.attributes.length])).toEqual([
      ['pace', 2],
      ['shooting', 5],
      ['passing', 4],
      ['dribbling', 4],
      ['defending', 4],
      ['physicality', 3],
    ]);
    expect(ATTRIBUTE_KEYS).toHaveLength(22);
  });

  it('uses unique snake_case keys prefixed by their category', () => {
    expect(new Set(ATTRIBUTE_KEYS).size).toBe(ATTRIBUTE_KEYS.length);
    for (const category of ATTRIBUTE_CATEGORIES) {
      for (const attribute of category.attributes) {
        expect(attribute.key).toMatch(new RegExp(`^${category.key}\\.[a-z]+(_[a-z]+)*$`));
      }
    }
  });

  it('recognises only real attribute keys', () => {
    expect(isAttributeKey('pace.acceleration')).toBe(true);
    expect(isAttributeKey('pace')).toBe(false);
    expect(isAttributeKey('pace.teleport')).toBe(false);
  });
});

describe('star and note limits', () => {
  it('rates 1 to 5 stars with notes up to 280 characters', () => {
    expect([STAR_MIN, STAR_MAX]).toEqual([1, 5]);
    expect(STAR_RATINGS).toEqual([1, 2, 3, 4, 5]);
    expect(RATING_NOTE_MAX_LENGTH).toBe(280);
  });
});
