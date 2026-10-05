import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator.js';
import { PrismaService } from './prisma/prisma.service.js';
import { RedisService } from './common/redis/redis.service.js';

@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get('health/live')
  getLiveness() {
    return { status: 'ok' };
  }

  @Public()
  @Get('health')
  async getReadiness() {
    const checks = await Promise.allSettled([
      this.prisma.$queryRaw`SELECT 1`,
      this.redis.ping(),
    ]);
    const dependencies = {
      database: checks[0].status === 'fulfilled',
      redis: checks[1].status === 'fulfilled' && checks[1].value === 'PONG',
    };
    if (!dependencies.database || !dependencies.redis) {
      throw new ServiceUnavailableException({ status: 'unavailable', dependencies });
    }
    return { status: 'ok', dependencies };
  }
}
