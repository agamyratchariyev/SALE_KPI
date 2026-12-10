export type EmployeeAccessAction = 'create' | 'read' | 'update' | 'delete';

const ALL: readonly EmployeeAccessAction[] = ['create', 'read', 'update', 'delete'];

/**
 * Modules that employee_accesses can grant, with the actions each one supports (ADR-077).
 * Read-only modules have no write endpoint, so no create, update or delete flag is accepted for
 * them. `social_posts` takes update but not create or delete: its table comes later.
 * `item_images` grants one thing: update covers adding, replacing and deleting item photos
 * (ADR-079). Everyone signed in sees the photos, so the screen offers no view checkbox for it.
 * Mirrored by the CHECK constraints of migration 1799705900000 and 1799706000000.
 */
export const EMPLOYEE_ACCESS_MODULE_ACTIONS = {
  employees: ALL,
  employee_salaries: ALL,
  kpi: ALL,
  store_dashboard: ['read'],
  store_visitor_counts: ALL,
  social_accounts: ALL,
  social_posts: ['read', 'update'],
  social_dashboard: ['read'],
  audit_logs: ['read'],
  item_images: ['read', 'update'],
} satisfies Record<string, readonly EmployeeAccessAction[]>;

export type EmployeeAccessModule = keyof typeof EMPLOYEE_ACCESS_MODULE_ACTIONS;

export const EMPLOYEE_ACCESS_MODULES = Object.keys(
  EMPLOYEE_ACCESS_MODULE_ACTIONS,
) as EmployeeAccessModule[];

/** Whether a module has an endpoint for this action at all. */
export function moduleAllows(module: EmployeeAccessModule, action: EmployeeAccessAction): boolean {
  return (EMPLOYEE_ACCESS_MODULE_ACTIONS[module] as readonly EmployeeAccessAction[]).includes(action);
}
