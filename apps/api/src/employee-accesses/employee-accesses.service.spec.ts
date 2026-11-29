import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DataSource } from 'typeorm';

import type { AuditService } from '../audit/audit.service.js';
import { accessCacheKey, type EmployeeAccessCache } from './employee-access-cache.js';
import { EmployeeAccessesService } from './employee-accesses.service.js';

const EMPLOYEE_ID = 'ABCDEF00-0000-4000-8000-000000000001';

function memoryCache(): EmployeeAccessCache & { values: Map<string, string> } {
  const values = new Map<string, string>();

  return {
    values,
    get(id) {
      return Promise.resolve(values.get(accessCacheKey(id)) ?? null);
    },
    set(id, value) {
      values.set(accessCacheKey(id), value);
      return Promise.resolve();
    },
    delete(id) {
      values.delete(accessCacheKey(id));
      return Promise.resolve();
    },
  };
}

function service(cache: EmployeeAccessCache, rows: { module: string; canCreate: boolean }[]) {
  let reads = 0;
  const repository = {
    find() {
      reads += 1;
      return Promise.resolve(rows.map((row) => ({
        module: row.module,
        canCreate: row.canCreate,
        canRead: false,
        canUpdate: false,
        canDelete: false,
      })));
    },
  };
  const accesses = new EmployeeAccessesService(
    repository as never,
    {} as DataSource,
    {} as AuditService,
    cache,
  );

  return { accesses, reads: () => reads };
}

const rows = [{ module: 'employees', canCreate: true }];

void test('a request reads the cache first and loads the database only on a miss', async () => {
  const cache = memoryCache();
  const { accesses, reads } = service(cache, rows);
  const employee = { id: EMPLOYEE_ID, fullAccess: false };

  const first = await accesses.permissionsFor(employee);
  const second = await accesses.permissionsFor(employee);

  assert.equal(reads(), 1);
  assert.deepEqual(first, second);
  assert.equal(first[0]?.read, true);
  assert.equal(cache.values.has(accessCacheKey(EMPLOYEE_ID)), true);
});

void test('refresh always loads from the database and writes the cache again', async () => {
  const cache = memoryCache();
  const { accesses, reads } = service(cache, rows);
  const employee = { id: EMPLOYEE_ID, fullAccess: false };

  await accesses.permissionsFor(employee);
  await accesses.refreshPermissions(employee);

  assert.equal(reads(), 2);
});

void test('invalidate removes the entry so the next request reads the database', async () => {
  const cache = memoryCache();
  const { accesses, reads } = service(cache, rows);
  const employee = { id: EMPLOYEE_ID, fullAccess: false };

  await accesses.permissionsFor(employee);
  await accesses.invalidate(EMPLOYEE_ID);
  await accesses.permissionsFor(employee);

  assert.equal(reads(), 2);
});

void test('full access holds every permission without touching the cache or database', async () => {
  const cache = memoryCache();
  const { accesses, reads } = service(cache, rows);

  const permissions = await accesses.permissionsFor({ id: EMPLOYEE_ID, fullAccess: true });

  assert.equal(reads(), 0);
  assert.equal(cache.values.size, 0);
  assert.ok(permissions.every((entry) => entry.read));
  assert.ok(permissions.filter((entry) => entry.create).length > 0);
});

void test('a failing cache falls back to the database', async () => {
  const broken: EmployeeAccessCache = {
    get: () => Promise.reject(new Error('connection refused')),
    set: () => Promise.reject(new Error('connection refused')),
    delete: () => Promise.reject(new Error('connection refused')),
  };
  const { accesses, reads } = service(broken, rows);

  const permissions = await accesses.permissionsFor({ id: EMPLOYEE_ID, fullAccess: false });

  assert.equal(reads(), 1);
  assert.equal(permissions[0]?.module, 'employees');
});

void test('cache keys are lower case so upper-case SQL ids hit the same entry', () => {
  assert.equal(accessCacheKey(EMPLOYEE_ID), accessCacheKey(EMPLOYEE_ID.toLowerCase()));
});
