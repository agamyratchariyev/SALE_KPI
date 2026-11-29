import { apiFetch } from '../lib/api-client';
import type { EmployeeAccessModule, ModulePermission } from '../types/api';

export interface EmployeeAccessesResponse {
  accesses: ModulePermission[];
}

export interface ModuleAccessInput {
  module: EmployeeAccessModule;
  create: boolean;
  read: boolean;
  update: boolean;
  delete: boolean;
}

export function fetchEmployeeAccesses(employeeId: string): Promise<EmployeeAccessesResponse> {
  return apiFetch<EmployeeAccessesResponse>(`/employees/${employeeId}/accesses`);
}

export function replaceEmployeeAccesses(
  employeeId: string,
  accesses: ModuleAccessInput[],
): Promise<EmployeeAccessesResponse> {
  return apiFetch<EmployeeAccessesResponse>(`/employees/${employeeId}/accesses`, {
    method: 'PUT',
    body: { accesses },
  });
}
