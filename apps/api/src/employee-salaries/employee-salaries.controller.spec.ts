import 'reflect-metadata';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GUARDS_METADATA } from '@nestjs/common/constants.js';

import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { REQUIRED_PERMISSION_KEY, type RequiredPermission } from '../employee-accesses/require-permission.decorator.js';
import { EmployeeSalariesController } from './employee-salaries.controller.js';

type Handler = keyof EmployeeSalariesController;

function guardsOf(handler: Handler): unknown[] {
  // Nest keeps method guards on the handler function itself.
  const method = Object.getOwnPropertyDescriptor(EmployeeSalariesController.prototype, handler)
    ?.value as object | undefined;

  assert.ok(method, `${handler} is not a handler of the controller`);

  return (Reflect.getMetadata(GUARDS_METADATA, method) as unknown[] | undefined) ?? [];
}

void test('every salary endpoint needs a signed-in employee', () => {
  const classGuards = Reflect.getMetadata(GUARDS_METADATA, EmployeeSalariesController) as unknown[];

  assert.deepEqual(classGuards, [AccessTokenGuard]);
});

void test('salary changes and salaries of other employees need the employee_salaries permission (ADR-048, ADR-075)', () => {
  const guarded: Handler[] = ['list', 'inForce', 'create', 'update', 'remove'];

  for (const handler of guarded) {
    assert.ok(guardsOf(handler).includes(PermissionsGuard), `${handler} must check permissions`);
    const method: unknown = Object.getOwnPropertyDescriptor(EmployeeSalariesController.prototype, handler)?.value;
    const required = Reflect.getMetadata(REQUIRED_PERMISSION_KEY, method as object) as RequiredPermission | undefined;
    assert.equal(required?.module, 'employee_salaries', `${handler} must name its module`);
  }
});

void test('an employee reads only their own salary, without any permission', () => {
  assert.equal(guardsOf('mine').includes(PermissionsGuard), false);
});
