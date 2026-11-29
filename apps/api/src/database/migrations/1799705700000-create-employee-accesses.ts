import type { MigrationInterface, QueryRunner } from 'typeorm';

// Module permissions per employee (ADR-075): create, read, update and delete per module. Giving
// create, update or delete also gives read, enforced here by a CHECK. `full_access` employees
// keep every permission without rows. Record trail columns are part of the table (ADR-036).
//
// The visitor count flag `employees.can_enter_visitor_counts` is copied here as C+U+R on
// `store_visitor_counts` (entering a day again replaces the count, which is an update). The
// flag column itself is dropped by a later migration, after the API stops reading it.

const MODULES = [
  'employees',
  'employee_salaries',
  'kpi_templates',
  'kpi_periods',
  'kpi_assignments',
  'kpi_results',
  'store_dashboard',
  'store_visitor_counts',
  'social_accounts',
  'social_account_follower_snapshots',
  'audit_logs',
  'files',
];

export class CreateEmployeeAccesses1799705700000 implements MigrationInterface {
  name = 'CreateEmployeeAccesses1799705700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const moduleList = MODULES.map((module) => `'${module}'`).join(', ');

    await queryRunner.query(`
      CREATE TABLE [dbo].[employee_accesses] (
        [id] uniqueidentifier NOT NULL
          CONSTRAINT [DF_employee_accesses_id] DEFAULT NEWSEQUENTIALID(),
        [employee_id] uniqueidentifier NOT NULL,
        [module] nvarchar(64) NOT NULL,
        [can_create] bit NOT NULL CONSTRAINT [DF_employee_accesses_can_create] DEFAULT 0,
        [can_read] bit NOT NULL CONSTRAINT [DF_employee_accesses_can_read] DEFAULT 0,
        [can_update] bit NOT NULL CONSTRAINT [DF_employee_accesses_can_update] DEFAULT 0,
        [can_delete] bit NOT NULL CONSTRAINT [DF_employee_accesses_can_delete] DEFAULT 0,
        [created_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_employee_accesses_created_at] DEFAULT SYSUTCDATETIME(),
        [created_by] uniqueidentifier NULL,
        [updated_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_employee_accesses_updated_at] DEFAULT SYSUTCDATETIME(),
        [updated_by] uniqueidentifier NULL,
        CONSTRAINT [PK_employee_accesses] PRIMARY KEY ([id]),
        CONSTRAINT [FK_employee_accesses_employee]
          FOREIGN KEY ([employee_id]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_employee_accesses_created_by]
          FOREIGN KEY ([created_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_employee_accesses_updated_by]
          FOREIGN KEY ([updated_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [CK_employee_accesses_module] CHECK ([module] IN (${moduleList})),
        CONSTRAINT [CK_employee_accesses_read_implied]
          CHECK ([can_read] = 1 OR ([can_create] = 0 AND [can_update] = 0 AND [can_delete] = 0))
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX [UX_employee_accesses_employee_module]
      ON [dbo].[employee_accesses] ([employee_id], [module])
    `);

    // Copy the visitor flag: holders may enter, replace and read counts of every store.
    await queryRunner.query(`
      INSERT INTO [dbo].[employee_accesses]
        ([employee_id], [module], [can_create], [can_read], [can_update], [can_delete])
      SELECT [id], 'store_visitor_counts', 1, 1, 1, 0
      FROM [dbo].[employees]
      WHERE [can_enter_visitor_counts] = 1
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE [dbo].[employee_accesses]`);
  }
}
