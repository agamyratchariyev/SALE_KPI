import {
  EMPLOYEE_ACCESS_MODULES,
  type EmployeeAccessAction,
  type EmployeeAccessModule,
  moduleAllows,
} from './employee-access-modules.js';

export type { EmployeeAccessAction };

/** One module's permissions as sent to the frontend in login and refresh responses (ADR-075). */
export interface ModulePermission {
  module: EmployeeAccessModule;
  create: boolean;
  read: boolean;
  update: boolean;
  delete: boolean;
}

export interface StoredAccessFlags {
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

/** Read is implied by any write permission, so a stored row never grants writes without read. */
export function toModulePermission(
  module: EmployeeAccessModule,
  flags: StoredAccessFlags,
): ModulePermission {
  const write = flags.canCreate || flags.canUpdate || flags.canDelete;

  return {
    module,
    create: flags.canCreate,
    read: flags.canRead || write,
    update: flags.canUpdate,
    delete: flags.canDelete,
  };
}

/**
 * Every action each module supports: what `full_access` employees hold. Read-only modules stay
 * read-only for everyone, since they have no write endpoint.
 */
export function fullAccessPermissions(): ModulePermission[] {
  return EMPLOYEE_ACCESS_MODULES.map((module) => ({
    module,
    create: moduleAllows(module, 'create'),
    read: moduleAllows(module, 'read'),
    update: moduleAllows(module, 'update'),
    delete: moduleAllows(module, 'delete'),
  }));
}

export function hasPermission(
  permissions: readonly ModulePermission[],
  module: EmployeeAccessModule,
  action: EmployeeAccessAction,
): boolean {
  const permission = permissions.find((entry) => entry.module === module);

  return permission !== undefined && permission[action];
}
