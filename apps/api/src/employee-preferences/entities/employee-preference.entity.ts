import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

import { AuditedEntity } from '../../audit/audited-entity.js';

@Entity({ name: 'employee_preferences', schema: 'dbo' })
export class EmployeePreferenceEntity extends AuditedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uniqueidentifier' })
  employeeId: string;

  /** JSON object: table id -> column ids, in the order that table shows them. */
  @Column({ name: 'table_columns', type: 'nvarchar', length: 'max', nullable: true })
  tableColumns: string | null;
}
