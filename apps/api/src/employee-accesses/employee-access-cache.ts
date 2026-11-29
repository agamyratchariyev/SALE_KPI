import type Redis from 'ioredis';

/** Storage of employee permission lists (ADR-076). Keys are per employee, never per token. */
export interface EmployeeAccessCache {
  get(employeeId: string): Promise<string | null>;
  set(employeeId: string, value: string): Promise<void>;
  delete(employeeId: string): Promise<void>;
}

const KEY_PREFIX = 'employee-access:';

/** SQL Server returns uniqueidentifiers in upper case; normalize so the key is stable. */
export function accessCacheKey(employeeId: string): string {
  return `${KEY_PREFIX}${employeeId.toLowerCase()}`;
}

export class RedisEmployeeAccessCache implements EmployeeAccessCache {
  constructor(private readonly client: Redis) {}

  get(employeeId: string): Promise<string | null> {
    return this.client.get(accessCacheKey(employeeId));
  }

  async set(employeeId: string, value: string): Promise<void> {
    await this.client.set(accessCacheKey(employeeId), value);
  }

  async delete(employeeId: string): Promise<void> {
    await this.client.del(accessCacheKey(employeeId));
  }
}

/** Used when REDIS_URL is not set: every read goes to the database. */
export class NoEmployeeAccessCache implements EmployeeAccessCache {
  get(): Promise<string | null> {
    return Promise.resolve(null);
  }

  async set(): Promise<void> {}

  async delete(): Promise<void> {}
}
