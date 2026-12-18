import type { MigrationInterface, QueryRunner } from 'typeorm';

// Column choices are kept for every table, not only the item list: one JSON map per employee.
// What was saved for the item list moves over.
export class GeneralizeTableColumns1799706500000 implements MigrationInterface {
  name = 'GeneralizeTableColumns1799706500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_preferences] ADD [table_columns] nvarchar(max) NULL
    `);
    await queryRunner.query(`
      UPDATE [dbo].[employee_preferences]
      SET [table_columns] = CONCAT('{"items":', [item_columns], '}')
      WHERE [item_columns] IS NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_preferences] DROP COLUMN [item_columns]
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_preferences] ADD [item_columns] nvarchar(2000) NULL
    `);
    await queryRunner.query(`
      UPDATE [dbo].[employee_preferences]
      SET [item_columns] = JSON_QUERY([table_columns], '$.items')
    `);
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_preferences] DROP COLUMN [table_columns]
    `);
  }
}
