import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExecutionContext } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';

describe('RateLimitGuard', () => {
  const redis = { incrWithTtl: vi.fn() };
  const guard = new RateLimitGuard(redis as unknown as RedisService);

  beforeEach(() => {
    vi.clearAllMocks();
    redis.incrWithTtl.mockResolvedValue(1);
  });

  function contextFor(method: string, path: string): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          method,
          path,
          ip: '127.0.0.1',
          socket: { remoteAddress: '127.0.0.1' },
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('applies a stricter one-minute limit to code execution', async () => {
    await guard.canActivate(contextFor('POST', '/v1/code-execution/run'));

    expect(redis.incrWithTtl).toHaveBeenCalledWith(
      expect.stringMatching(/^rate:code-execution:/),
      60,
    );
  });

  it('rejects requests beyond the configured endpoint limit', async () => {
    redis.incrWithTtl.mockResolvedValue(6);

    await expect(guard.canActivate(contextFor('POST', '/v1/code-execution/run')))
      .rejects.toMatchObject({ status: 429 });
  });
});
