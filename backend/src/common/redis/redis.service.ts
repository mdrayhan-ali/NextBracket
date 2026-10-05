import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client!: Redis;
  private readonly logger = new Logger(RedisService.name);

  constructor(private configService: ConfigService) {}

  onModuleInit() {
    this.connect();
  }

  onModuleDestroy() {
    if (this.client) {
      this.client.quit();
    }
  }

  connect() {
    const url = this.configService.get<string>('REDIS_URL') || 'redis://localhost:6379';
    this.client = new Redis(url);
    this.client.on('connect', () => {
      this.logger.log('Connected to Redis');
    });
    this.client.on('error', (err) => {
      this.logger.error('Redis error', err);
    });
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }

  async set(key: string, value: string, ttl?: number): Promise<string> {
    if (ttl) {
      return this.client.set(key, value, 'EX', ttl);
    }
    return this.client.set(key, value);
  }

  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  async incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  async incrWithTtl(key: string, ttlSeconds: number): Promise<number> {
    const result = await this.client.eval(
      "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return count",
      1,
      key,
      ttlSeconds,
    );
    return Number(result);
  }
}
