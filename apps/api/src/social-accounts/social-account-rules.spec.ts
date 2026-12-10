import assert from 'node:assert/strict';

import { test } from 'node:test';

import type { ModulePermission } from '../employee-accesses/employee-access-rules.js';
import {
  canSeeAllSocialAccounts,
  normalizeUsername,
  sameEmployee,
} from './social-account-rules.js';

function permission(overrides: Partial<ModulePermission>): ModulePermission {
  return {
    module: 'social_accounts',
    create: false,
    read: false,
    update: false,
    delete: false,
    ...overrides,
  };
}

void test('a holder of social_accounts read sees every account', () => {
  const viewer = { id: 'e1', fullAccess: false };

  assert.equal(canSeeAllSocialAccounts(viewer, [permission({ read: true })]), true);
});

void test('without read, an employee sees only their own accounts', () => {
  const viewer = { id: 'e1', fullAccess: false };

  assert.equal(canSeeAllSocialAccounts(viewer, []), false);
  assert.equal(canSeeAllSocialAccounts(viewer, [permission({ update: true, read: true })]), true);
});

void test('full access sees every account even without rows', () => {
  assert.equal(canSeeAllSocialAccounts({ id: 'e1', fullAccess: true }, []), true);
});

void test('employee ids compare regardless of GUID case', () => {
  assert.equal(
    sameEmployee('ABCDEF00-0000-4000-8000-000000000001', 'abcdef00-0000-4000-8000-000000000001'),
    true,
  );
  assert.equal(sameEmployee(null, 'abcdef00-0000-4000-8000-000000000001'), false);
});

void test('a username loses its leading @ and surrounding spaces, and empty means none', () => {
  assert.equal(normalizeUsername(' @lorem.shop '), 'lorem.shop');
  assert.equal(normalizeUsername('@@x'), 'x');
  assert.equal(normalizeUsername('   '), null);
  assert.equal(normalizeUsername(undefined), null);
  assert.equal(normalizeUsername(null), null);
});
