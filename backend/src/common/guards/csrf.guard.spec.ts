import { describe, expect, it } from 'vitest';
import { hasMatchingCsrfTokens } from './csrf.guard.js';

describe('hasMatchingCsrfTokens', () => {
  it('accepts a matching double-submit token', () => {
    expect(hasMatchingCsrfTokens('csrf-value', 'csrf-value')).toBe(true);
  });

  it('rejects missing or mismatched tokens', () => {
    expect(hasMatchingCsrfTokens(undefined, 'csrf-value')).toBe(false);
    expect(hasMatchingCsrfTokens('csrf-value', undefined)).toBe(false);
    expect(hasMatchingCsrfTokens('cookie-token', 'header-token')).toBe(false);
  });
});
