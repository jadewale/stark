import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ParseAttributeKeyPipe } from '../../src/players/attribute-key.pipe';

describe('ParseAttributeKeyPipe', () => {
  const pipe = new ParseAttributeKeyPipe();
  it('passes registry keys and rejects anything else with 400', () => {
    expect(pipe.transform('passing.ground_pass')).toBe('passing.ground_pass');
    expect(() => pipe.transform('passing')).toThrow(BadRequestException);
    expect(() => pipe.transform('pace.teleport')).toThrow(BadRequestException);
  });
});
