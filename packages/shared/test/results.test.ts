import { describe, expect, it } from 'vitest';
import { outcomesFor } from '../src';

describe('outcomesFor', () => {
  it('gives the highest score the win', () => {
    expect(outcomesFor([3, 1])).toEqual(['win', 'loss']);
    expect(outcomesFor([0, 2, 1])).toEqual(['loss', 'win', 'loss']);
  });

  it('draws teams that share the highest score', () => {
    expect(outcomesFor([2, 2])).toEqual(['draw', 'draw']);
    expect(outcomesFor([1, 4, 4])).toEqual(['loss', 'draw', 'draw']);
  });
});
