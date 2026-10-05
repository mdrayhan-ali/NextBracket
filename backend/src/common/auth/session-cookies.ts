import type { Request, Response } from 'express';
import type { CookieOptions } from 'express';

export const ACCESS_TOKEN_COOKIE = 'nb_access';
export const REFRESH_TOKEN_COOKIE = 'nb_refresh';
export const CSRF_TOKEN_COOKIE = 'nb_csrf';

const baseCookieOptions: CookieOptions = {
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
};

function tokenMaxAge(token: string): number {
  const payloadPart = token.split('.')[1];
  if (!payloadPart) {
    throw new Error('Cannot set a session cookie for an invalid token');
  }
  const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString()) as {
    exp?: number;
  };
  if (!payload.exp || payload.exp * 1000 <= Date.now()) {
    throw new Error('Cannot set a session cookie for an expired token');
  }
  return payload.exp * 1000 - Date.now();
}

export function setAuthCookies(
  response: Response,
  accessToken: string,
  refreshToken: string,
): void {
  setAccessCookie(response, accessToken);
  response.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...baseCookieOptions,
    httpOnly: true,
    maxAge: tokenMaxAge(refreshToken),
  });
}

export function setAccessCookie(response: Response, accessToken: string): void {
  response.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...baseCookieOptions,
    httpOnly: true,
    maxAge: tokenMaxAge(accessToken),
  });
}

export function clearAuthCookies(response: Response): void {
  response.clearCookie(ACCESS_TOKEN_COOKIE, {
    ...baseCookieOptions,
    httpOnly: true,
  });
  response.clearCookie(REFRESH_TOKEN_COOKIE, {
    ...baseCookieOptions,
    httpOnly: true,
  });
  response.clearCookie(CSRF_TOKEN_COOKIE, baseCookieOptions);
}

export function setCsrfCookie(response: Response, token: string): void {
  response.cookie(CSRF_TOKEN_COOKIE, token, {
    ...baseCookieOptions,
    httpOnly: false,
  });
}

export function readCookie(request: Request, name: string): string | undefined {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return undefined;

  const prefix = `${name}=`;
  const value = cookieHeader
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);

  return value || undefined;
}
