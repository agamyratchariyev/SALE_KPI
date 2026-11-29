import type { MigrationInterface, QueryRunner } from 'typeorm';

// Access modules are reduced and checked per module (ADR-075, ADR-077):
// - the four KPI areas (templates, periods, plans, results) become one `kpi` module; rights are
//   merged with MAX so no one loses one;
// - `files` is dropped (avatars are changed by the employee themselves);
// - `social_account_follower_snapshots` becomes the read-only `social_dashboard`;
// - `store_dashboard`, `social_dashboard` and `audit_logs` are read only;
// - `social_posts` (its table comes later) takes read and update, never create or delete.
// The CHECK constraints below keep those rules in the database as well as in the API.

const KPI_MODULES_BEFORE = ['kpi_templates', 'kpi_periods', 'kpi_assignments', 'kpi_results'];
const READ_ONLY = ['store_dashboard', 'social_dashboard', 'audit_logs'];

const MODULES_AFTER = [
  'employees',
  'employee_salaries',
  'kpi',
  'store_dashboard',
  'store_visitor_counts',
  'social_accounts',
  'social_posts',
  'social_dashboard',
  'audit_logs',
];
const MODULES_BEFORE = [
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

const quoted = (values: string[]) => values.map((value) => `'${value}'`).join(', ');

export class MergeKpiAccessModules1799705900000 implements MigrationInterface {
  name = 'MergeKpiAccessModules1799705900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO [dbo].[employee_accesses]
        ([employee_id], [module], [can_create], [can_read], [can_update], [can_delete])
      SELECT [employee_id], 'kpi',
        MAX(CAST([can_create] AS int)), MAX(CAST([can_read] AS int)),
        MAX(CAST([can_update] AS int)), MAX(CAST([can_delete] AS int))
      FROM [dbo].[employee_accesses]
      WHERE [module] IN (${quoted(KPI_MODULES_BEFORE)})
      GROUP BY [employee_id]
    `);

    // Snapshot rights carry over to the dashboard module, which is read only.
    await queryRunner.query(`
      INSERT INTO [dbo].[employee_accesses]
        ([employee_id], [module], [can_create], [can_read], [can_update], [can_delete])
      SELECT [employee_id], 'social_dashboard', 0, 1, 0, 0
      FROM [dbo].[employee_accesses]
      WHERE [module] = 'social_account_follower_snapshots' AND [can_read] = 1
    `);

    await queryRunner.query(`
      DELETE FROM [dbo].[employee_accesses]
      WHERE [module] IN (${quoted([...KPI_MODULES_BEFORE, 'social_account_follower_snapshots', 'files'])})
    `);

    // Read-only modules lose any write flag they held; the read flag stays.
    await queryRunner.query(`
      UPDATE [dbo].[employee_accesses]
      SET [can_create] = 0, [can_update] = 0, [can_delete] = 0
      WHERE [module] IN (${quoted(READ_ONLY)})
    `);

    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_accesses] DROP CONSTRAINT [CK_employee_accesses_module]
    `);
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_accesses] ADD CONSTRAINT [CK_employee_accesses_module]
        CHECK ([module] IN (${quoted(MODULES_AFTER)}))
    `);
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_accesses] ADD CONSTRAINT [CK_employee_accesses_module_actions]
        CHECK (
          ([module] NOT IN (${quoted(READ_ONLY)})
            OR ([can_create] = 0 AND [can_update] = 0 AND [can_delete] = 0))
          AND ([module] <> 'social_posts' OR ([can_create] = 0 AND [can_delete] = 0))
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_accesses] DROP CONSTRAINT [CK_employee_accesses_module_actions]
    `);
    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_accesses] DROP CONSTRAINT [CK_employee_accesses_module]
    `);

    // The dashboard and social_posts modules have no place before this migration.
    await queryRunner.query(`
      INSERT INTO [dbo].[employee_accesses]
        ([employee_id], [module], [can_create], [can_read], [can_update], [can_delete])
      SELECT [employee_id], 'social_account_follower_snapshots', 0, [can_read], 0, 0
      FROM [dbo].[employee_accesses]
      WHERE [module] = 'social_dashboard'
    `);
    await queryRunner.query(`
      DELETE FROM [dbo].[employee_accesses]
      WHERE [module] IN ('social_dashboard', 'social_posts')
    `);

    await queryRunner.query(`
      ALTER TABLE [dbo].[employee_accesses] ADD CONSTRAINT [CK_employee_accesses_module]
        CHECK ([module] IN (${quoted(MODULES_BEFORE)}))
    `);

    // The merged right is given back to each of the four areas it covered.
    for (const module of KPI_MODULES_BEFORE) {
      await queryRunner.query(`
        INSERT INTO [dbo].[employee_accesses]
          ([employee_id], [module], [can_create], [can_read], [can_update], [can_delete])
        SELECT [employee_id], '${module}', [can_create], [can_read], [can_update], [can_delete]
        FROM [dbo].[employee_accesses]
        WHERE [module] = 'kpi'
      `);
    }
    await queryRunner.query(`DELETE FROM [dbo].[employee_accesses] WHERE [module] = 'kpi'`);
  }
}
