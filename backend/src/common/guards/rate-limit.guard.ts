import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { RedisService } from '../redis/redis.service.js';

const WINDOW_SECONDS = 60;
const DEFAULT_LIMIT = 300;
const CODE_EXECUTION_LIMIT = 5;

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly redisService: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.path === '/health' || request.path === '/health/live') return true;
    const ip = request.ip || request.socket.remoteAddress || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    const isCodeExecution = request.method === 'POST' && request.path === '/v1/code-execution/run';
    const limit = isCodeExecution ? CODE_EXECUTION_LIMIT : DEFAULT_LIMIT;
    const routeKey = isCodeExecution ? 'code-execution' : 'api';
    const count = await this.redisService.incrWithTtl(
      `rate:${routeKey}:${ipHash}`,
      WINDOW_SECONDS,
    );

    if (count > limit) {
      throw new HttpException(
        'Too many requests. Please try again shortly.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
