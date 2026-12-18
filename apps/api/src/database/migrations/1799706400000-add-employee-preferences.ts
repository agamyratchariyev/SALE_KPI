import type { MigrationInterface, QueryRunner } from 'typeorm';

// Per-employee interface choices (ADR-079): today only the columns of the item list, so they
// follow the person to every device. One row per employee.
export class AddEmployeePreferences1799706400000 implements MigrationInterface {
  name = 'AddEmployeePreferences1799706400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE [dbo].[employee_preferences] (
        [id] uniqueidentifier NOT NULL
          CONSTRAINT [DF_employee_preferences_id] DEFAULT NEWSEQUENTIALID(),
        [employee_id] uniqueidentifier NOT NULL,
        [item_columns] nvarchar(2000) NULL,
        [created_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_employee_preferences_created_at] DEFAULT SYSUTCDATETIME(),
        [created_by] uniqueidentifier NULL,
        [updated_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_employee_preferences_updated_at] DEFAULT SYSUTCDATETIME(),
        [updated_by] uniqueidentifier NULL,
        CONSTRAINT [PK_employee_preferences] PRIMARY KEY ([id]),
        CONSTRAINT [UX_employee_preferences_employee] UNIQUE ([employee_id]),
        CONSTRAINT [FK_employee_preferences_employee]
          FOREIGN KEY ([employee_id]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_employee_preferences_created_by]
          FOREIGN KEY ([created_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_employee_preferences_updated_by]
          FOREIGN KEY ([updated_by]) REFERENCES [dbo].[employees] ([id])
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE [dbo].[employee_preferences]');
  }
}
