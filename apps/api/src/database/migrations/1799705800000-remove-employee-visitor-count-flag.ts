import type { MigrationInterface, QueryRunner } from 'typeorm';

// The visitor count permission moved to employee_accesses (ADR-075). Employees no longer carry
// the flag: the permission is granted by a full access user in the employee's accesses. Any
// flag still set is copied first, so nobody loses the right by this migration.

export class RemoveEmployeeVisitorCountFlag1799705800000 implements MigrationInterface {
  name = 'RemoveEmployeeVisitorCountFlag1799705800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO [dbo].[employee_accesses]
        ([employee_id], [module], [can_create], [can_read], [can_update], [can_delete])
      SELECT e.[id], 'store_visitor_counts', 1, 1, 1, 0
      FROM [dbo].[employees] e
      WHERE e.[can_enter_visitor_counts] = 1
        AND NOT EXISTS (
          SELECT 1 FROM [dbo].[employee_accesses] a
          WHERE a.[employee_id] = e.[id] AND a.[module] = 'store_visitor_counts'
        )
    `);

    await queryRunner.query(`
      ALTER TABLE [dbo].[employees] DROP CONSTRAINT [DF_employees_can_enter_visitor_counts]
    `);
    await queryRunner.query(`
      ALTER TABLE [dbo].[employees] DROP COLUMN [can_enter_visitor_counts]
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE [dbo].[employees] ADD
        [can_enter_visitor_counts] bit NOT NULL
          CONSTRAINT [DF_employees_can_enter_visitor_counts] DEFAULT 0
    `);
    await queryRunner.query(`
      UPDATE e
      SET e.[can_enter_visitor_counts] = 1
      FROM [dbo].[employees] e
      INNER JOIN [dbo].[employee_accesses] a
        ON a.[employee_id] = e.[id] AND a.[module] = 'store_visitor_counts' AND a.[can_create] = 1
    `);
  }
}
