import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Thin Redis wrapper providing:
 *  - a shared connection for app-level caching (prizes_list)
 *  - connection options reused by BullMQ queues/workers
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;
  readonly connectionOptions: {
    host: string;
    port: number;
    password?: string;
    maxRetriesPerRequest: number | null;
  };
  private readonly prefix: string;

  constructor(config: ConfigService) {
    this.prefix = config.get<string>('CACHE_PREFIX') || 'luckydraw-cache-';
    const password = config.get<string>('REDIS_PASSWORD');
    this.connectionOptions = {
      host: config.get<string>('REDIS_HOST') || '127.0.0.1',
      port: parseInt(config.get<string>('REDIS_PORT') || '6379', 10),
      password: password && password !== 'null' && password !== '' ? password : undefined,
      // BullMQ requires this to be null.
      maxRetriesPerRequest: null,
    };
    this.client = new Redis(this.connectionOptions);
  }

  private cacheKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  /** Cache::remember equivalent. TTL in seconds. */
  async remember<T>(key: string, ttlSeconds: number, resolver: () => Promise<T>): Promise<T> {
    const cacheKey = this.cacheKey(key);
    const cached = await this.client.get(cacheKey);
    if (cached !== null) {
      return JSON.parse(cached) as T;
    }
    const fresh = await resolver();
    await this.client.set(cacheKey, JSON.stringify(fresh), 'EX', ttlSeconds);
    return fresh;
  }

  /** Cache::forget equivalent. */
  async forget(key: string): Promise<void> {
    await this.client.del(this.cacheKey(key));
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }
}
