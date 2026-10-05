import { describe, expect, it } from 'vitest';
import { requireJwtSecret } from './jwt-secret.js';

describe('requireJwtSecret', () => {
  it('accepts a sufficiently long configured secret', () => {
    expect(requireJwtSecret('a'.repeat(32))).toBe('a'.repeat(32));
  });

  it('rejects missing or short secrets', () => {
    expect(() => requireJwtSecret(undefined)).toThrow(/at least 32 characters/);
    expect(() => requireJwtSecret('too-short')).toThrow(/at least 32 characters/);
  });
});
