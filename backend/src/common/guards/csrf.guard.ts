import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { CSRF_TOKEN_COOKIE, readCookie } from '../auth/session-cookies.js';

export function hasMatchingCsrfTokens(
  cookieToken: string | undefined,
  headerToken: string | undefined,
): boolean {
  return Boolean(
    cookieToken &&
    headerToken &&
    cookieToken.length === headerToken.length &&
    timingSafeEqual(Buffer.from(cookieToken, 'utf8'), Buffer.from(headerToken, 'utf8')),
  );
}

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;

    const cookieToken = readCookie(request, CSRF_TOKEN_COOKIE);
    const headerValue = request.headers['x-csrf-token'];
    const headerToken = Array.isArray(headerValue) ? headerValue[0] : headerValue;

    if (!hasMatchingCsrfTokens(cookieToken, headerToken)) {
      throw new ForbiddenException('A valid CSRF token is required');
    }

    return true;
  }
}
