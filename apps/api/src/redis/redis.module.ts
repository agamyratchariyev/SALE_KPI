import { Global, Inject, Logger, Module, type OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

import { getRedisUrl } from '../config/environment.js';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/**
 * Shared Redis connection (ADR-076). `null` when REDIS_URL is not set: consumers then fall back
 * to the database, so authorization never depends on the cache being there.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (): Redis | null => {
        const url = getRedisUrl();

        if (!url) {
          return null;
        }

        const client = new Redis(url, {
          // Fail fast: a slow Redis must not slow every request; the database is the fallback.
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
        });
        client.on('error', (error: Error) => {
          new Logger('Redis').warn(`Redis error: ${error.message}`);
        });

        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis | null) {}

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit();
  }
}
