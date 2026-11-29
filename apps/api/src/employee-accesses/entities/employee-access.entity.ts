import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

import { AuditedEntity } from '../../audit/audited-entity.js';
import type { EmployeeAccessModule } from '../employee-access-modules.js';

/**
 * Create, read, update and delete permissions of one employee on one module (migration
 * 1799705700000, ADR-075). Read is implied by any write permission.
 */
@Entity({ name: 'employee_accesses', schema: 'dbo' })
@Index('UX_employee_accesses_employee_module', ['employeeId', 'module'], { unique: true })
export class EmployeeAccessEntity extends AuditedEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'employee_id', type: 'uniqueidentifier' })
  employeeId: string;

  @Column({ name: 'module', type: 'nvarchar', length: 64 })
  module: EmployeeAccessModule;

  @Column({ name: 'can_create', type: 'bit', default: false })
  canCreate: boolean;

  @Column({ name: 'can_read', type: 'bit', default: false })
  canRead: boolean;

  @Column({ name: 'can_update', type: 'bit', default: false })
  canUpdate: boolean;

  @Column({ name: 'can_delete', type: 'bit', default: false })
  canDelete: boolean;
}
