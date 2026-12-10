import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  fullAccessPermissions,
  hasPermission,
  type ModulePermission,
  toModulePermission,
} from './employee-access-rules.js';
import {
  EMPLOYEE_ACCESS_MODULE_ACTIONS,
  EMPLOYEE_ACCESS_MODULES,
  type EmployeeAccessModule,
  moduleAllows,
} from './employee-access-modules.js';

void test('any write permission implies read', () => {
  const update = toModulePermission('employees', {
    canCreate: false,
    canRead: false,
    canUpdate: true,
    canDelete: false,
  });

  assert.equal(update.read, true);
  assert.equal(update.update, true);
  assert.equal(update.create, false);
});

void test('read-only stays read-only', () => {
  const read = toModulePermission('kpi', {
    canCreate: false,
    canRead: true,
    canUpdate: false,
    canDelete: false,
  });

  assert.deepEqual(
    [read.create, read.read, read.update, read.delete],
    [false, true, false, false],
  );
});

void test('full access grants every action each module supports', () => {
  const all = fullAccessPermissions();

  assert.equal(all.length, EMPLOYEE_ACCESS_MODULES.length);
  assert.ok(all.every((entry) => entry.read));
  assert.ok(all.filter((entry) => entry.create).every((entry) => entry.module !== 'audit_logs'));
  assert.equal(findModule(all, 'store_dashboard').create, false);
  assert.equal(findModule(all, 'store_dashboard').update, false);
  assert.equal(findModule(all, 'social_posts').create, false);
  assert.equal(findModule(all, 'social_posts').delete, false);
  assert.equal(findModule(all, 'social_posts').update, true);
  assert.equal(findModule(all, 'social_accounts').delete, true);
});

void test('read-only modules support nothing but read', () => {
  for (const module of ['store_dashboard', 'social_dashboard', 'audit_logs'] as const) {
    assert.deepEqual(EMPLOYEE_ACCESS_MODULE_ACTIONS[module], ['read']);
  }
  assert.equal(moduleAllows('social_posts', 'update'), true);
  assert.equal(moduleAllows('social_posts', 'create'), false);
  assert.equal(moduleAllows('social_posts', 'delete'), false);
});

function findModule(all: ModulePermission[], module: EmployeeAccessModule): ModulePermission {
  const found = all.find((entry) => entry.module === module);
  assert.ok(found, `${module} is missing`);
  return found;
}

void test('hasPermission is false for modules without a row', () => {
  const permissions = [toModulePermission('audit_logs', {
    canCreate: true,
    canRead: false,
    canUpdate: false,
    canDelete: false,
  })];

  assert.equal(hasPermission(permissions, 'audit_logs', 'create'), true);
  assert.equal(hasPermission(permissions, 'audit_logs', 'read'), true);
  assert.equal(hasPermission(permissions, 'audit_logs', 'delete'), false);
  assert.equal(hasPermission(permissions, 'employees', 'read'), false);
});

void test('item photos are a single right that covers every change', () => {
  assert.deepEqual(EMPLOYEE_ACCESS_MODULE_ACTIONS.item_images, ['read', 'update']);
});
