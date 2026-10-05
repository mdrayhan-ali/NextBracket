import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  readCookie,
  setAuthCookies,
} from './session-cookies.js';

function tokenWithExpiry(secondsFromNow: number): string {
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + secondsFromNow }),
  ).toString('base64url');
  return `header.${payload}.signature`;
}

describe('session cookies', () => {
  it('sets the access and refresh tokens as HttpOnly same-site cookies', () => {
    const response = { cookie: vi.fn() } as unknown as Response;
    setAuthCookies(response, tokenWithExpiry(900), tokenWithExpiry(3600));

    expect(response.cookie).toHaveBeenCalledTimes(2);
    expect(response.cookie).toHaveBeenNthCalledWith(
      1,
      ACCESS_TOKEN_COOKIE,
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
    expect(response.cookie).toHaveBeenNthCalledWith(
      2,
      REFRESH_TOKEN_COOKIE,
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
  });

  it('reads a named cookie without confusing similarly prefixed names', () => {
    const request = {
      headers: { cookie: `${CSRF_TOKEN_COOKIE}_old=wrong; ${CSRF_TOKEN_COOKIE}=right` },
    } as Request;

    expect(readCookie(request, CSRF_TOKEN_COOKIE)).toBe('right');
    expect(readCookie({ headers: {} } as Request, CSRF_TOKEN_COOKIE)).toBeUndefined();
  });
});
