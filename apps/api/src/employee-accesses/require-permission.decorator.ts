import { SetMetadata } from '@nestjs/common';

import type { EmployeeAccessAction } from './employee-access-rules.js';
import type { EmployeeAccessModule } from './employee-access-modules.js';

export const REQUIRED_PERMISSION_KEY = 'requiredPermission';

export interface RequiredPermission {
  module: EmployeeAccessModule;
  action: EmployeeAccessAction;
}

/** Declares the module permission a route needs. Use with PermissionsGuard after AccessTokenGuard. */
export const RequirePermission = (module: EmployeeAccessModule, action: EmployeeAccessAction) =>
  SetMetadata(REQUIRED_PERMISSION_KEY, { module, action } satisfies RequiredPermission);
