import assert from 'node:assert/strict';

import { test } from 'node:test';

import 'reflect-metadata';
import { REQUIRED_PERMISSION_KEY, type RequiredPermission } from '../employee-accesses/require-permission.decorator.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { SocialAccountsController } from './social-accounts.controller.js';

type Handler = 'create' | 'update' | 'deactivate';

function requiredOf(handler: string): RequiredPermission | undefined {
  const method: unknown = Object.getOwnPropertyDescriptor(SocialAccountsController.prototype, handler)?.value;

  return Reflect.getMetadata(REQUIRED_PERMISSION_KEY, method as object) as RequiredPermission | undefined;
}

function guardsOf(handler: string): unknown[] {
  const method: unknown = Object.getOwnPropertyDescriptor(SocialAccountsController.prototype, handler)?.value;

  return (Reflect.getMetadata('__guards__', method as object) as unknown[] | undefined) ?? [];
}

void test('create, update and delete each need their own social_accounts permission', () => {
  const expected: [Handler, RequiredPermission['action']][] = [
    ['create', 'create'],
    ['update', 'update'],
    ['deactivate', 'delete'],
  ];

  for (const [handler, action] of expected) {
    assert.deepEqual(requiredOf(handler), { module: 'social_accounts', action });
    assert.ok(guardsOf(handler).includes(PermissionsGuard), `${handler} must check permissions`);
  }
});

void test('list and get have no permission check: the service applies the viewing scope', () => {
  assert.equal(requiredOf('list'), undefined);
  assert.equal(requiredOf('get'), undefined);
});
