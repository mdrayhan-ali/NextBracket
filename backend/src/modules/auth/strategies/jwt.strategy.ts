import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  ACCESS_TOKEN_COOKIE,
  readCookie,
} from '../../../common/auth/session-cookies.js';
import { requireJwtSecret } from '../../../common/auth/jwt-secret.js';
import type { Request } from 'express';

function extractAccessToken(request: Request): string | null {
  return (
    readCookie(request, ACCESS_TOKEN_COOKIE) ??
    ExtractJwt.fromAuthHeaderAsBearerToken()(request)
  );
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    const secret = requireJwtSecret(configService.get<string>('JWT_SECRET'));
    super({
      jwtFromRequest: extractAccessToken,
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: { sub: string; type?: string; ver?: number }) {
    if (payload.type !== 'access') {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || payload.ver !== user.tokenVersion) {
      throw new UnauthorizedException();
    }
    return user;
  }
}
