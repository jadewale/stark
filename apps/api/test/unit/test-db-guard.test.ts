import { describe, expect, it } from 'vitest';
import { assertTestDatabase } from '../helpers/test-db-guard';

describe('assertTestDatabase', () => {
  it('accepts a database whose name ends in _test', () => {
    expect(() => assertTestDatabase('postgres://u:p@host/stark_test?sslmode=require')).not.toThrow();
  });

  it.each([
    ['the shared database', 'postgres://u:p@host/stark'],
    ['a name that only contains _test', 'postgres://u:p@host/stark_test_copy'],
    ['no URL', undefined],
    ['garbage', 'not a url'],
  ])('refuses %s', (_, url) => {
    expect(() => assertTestDatabase(url)).toThrow();
  });
});
