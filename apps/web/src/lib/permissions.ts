import { useAuthStore } from '../store/auth-store';
import type { EmployeeAccessModule, ModulePermission, PermissionAction } from '../types/api';

const ALL_ACTIONS: PermissionAction[] = ['create', 'read', 'update', 'delete'];

/**
 * Actions each module supports (ADR-077). Mirrors `EMPLOYEE_ACCESS_MODULE_ACTIONS` in the API:
 * the accesses screen shows only these checkboxes, and the API refuses the others.
 */
export const MODULE_ACTIONS: Record<EmployeeAccessModule, PermissionAction[]> = {
  employees: ALL_ACTIONS,
  employee_salaries: ALL_ACTIONS,
  kpi: ALL_ACTIONS,
  store_dashboard: ['read'],
  store_visitor_counts: ALL_ACTIONS,
  social_accounts: ALL_ACTIONS,
  social_posts: ['read', 'update'],
  social_dashboard: ['read'],
  audit_logs: ['read'],
  // One right: add, replace and delete item photos. Everyone sees the photos (ADR-079).
  item_images: ['update'],
  // Held by everyone until it is unticked.
  item_prices: ['read'],
};

/**
 * Whether the permission list allows an action on a module (ADR-075). The API sends every
 * module for `full_access` employees, so this check needs no special case for them.
 */
export function hasPermission(
  permissions: readonly ModulePermission[],
  module: EmployeeAccessModule,
  action: PermissionAction,
): boolean {
  return permissions.find((entry) => entry.module === module)?.[action] ?? false;
}

/** Hides or shows UI for the signed-in employee. The server checks the same rule on every request. */
export function useCan(module: EmployeeAccessModule, action: PermissionAction): boolean {
  return useAuthStore((state) => hasPermission(state.permissions, module, action));
}
