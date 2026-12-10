import type { MigrationInterface, QueryRunner } from 'typeorm';

import { getTigerDatabaseConfig } from '../../config/environment.js';
import { TigerTables } from '../../tiger/tiger-tables.js';

// The item catalogue (ADR-079):
// - dbo.items: every Tiger item card with its total stock (GNTOTST, INVENNO = -1), read only;
// - dbo.item_warehouse_stocks: the same stock split over every warehouse of the firm;
// - dbo.item_images: our own table, the photos of a card (item_ref = ITEMS.LOGICALREF);
// - the `item_images` access module, which grants one thing: changing item photos.
// Stock totals belong to one Logo period, so both views read TIGER_PERIOD_NR; after opening a
// new period they are recreated with a migration. dbo.tiger_items exists since 1799704000000.
// SQL is inlined on purpose: a migration is a snapshot (ADR-038).

const MODULES_BEFORE = [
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
const MODULES_AFTER = [...MODULES_BEFORE, 'item_images'];

const ACTION_RULES_BEFORE = `
  ([module] NOT IN ('store_dashboard', 'social_dashboard', 'audit_logs')
    OR ([can_create] = 0 AND [can_update] = 0 AND [can_delete] = 0))
  AND ([module] <> 'social_posts' OR ([can_create] = 0 AND [can_delete] = 0))`;
// item_images has a single right (update) that covers adding, replacing and deleting photos.
const ACTION_RULES_AFTER = `${ACTION_RULES_BEFORE}
  AND ([module] <> 'item_images' OR ([can_create] = 0 AND [can_delete] = 0))`;

const quoted = (values: string[]) => values.map((value) => `'${value}'`).join(', ');

function quoteIdentifier(value: string): string {
  if (!value || value.length > 128) {
    throw new Error('TIGER_DB_NAME must contain between 1 and 128 characters.');
  }

  return `[${value.replaceAll(']', ']]')}]`;
}

async function replaceAccessConstraints(
  queryRunner: QueryRunner,
  modules: string[],
  actionRules: string,
): Promise<void> {
  await queryRunner.query(`
    ALTER TABLE [dbo].[employee_accesses] DROP CONSTRAINT [CK_employee_accesses_module_actions]
  `);
  await queryRunner.query(`
    ALTER TABLE [dbo].[employee_accesses] DROP CONSTRAINT [CK_employee_accesses_module]
  `);
  await queryRunner.query(`
    ALTER TABLE [dbo].[employee_accesses] ADD CONSTRAINT [CK_employee_accesses_module]
      CHECK ([module] IN (${quoted(modules)}))
  `);
  await queryRunner.query(`
    ALTER TABLE [dbo].[employee_accesses] ADD CONSTRAINT [CK_employee_accesses_module_actions]
      CHECK (${actionRules})
  `);
}

export class AddItemsAndItemImages1799706000000 implements MigrationInterface {
  name = 'AddItemsAndItemImages1799706000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = TigerTables.fromEnvironment();
    const database = quoteIdentifier(getTigerDatabaseConfig().database);

    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_gntotst]');
    await queryRunner.query(
      `CREATE SYNONYM [dbo].[tiger_gntotst] FOR ${database}.[dbo].${tables.periodTable('GNTOTST')}`,
    );
    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_warehouses]');
    await queryRunner.query(
      `CREATE SYNONYM [dbo].[tiger_warehouses] FOR ${database}.[dbo].[L_CAPIWHOUSE]`,
    );

    // Tiger text is varchar (Turkish_CI_AS); nvarchar here lets searches use their collation.
    await queryRunner.query(`
      CREATE OR ALTER VIEW [dbo].[items]
      AS
      SELECT
        itm.[LOGICALREF] AS [logical_ref],
        CAST(itm.[CODE] AS nvarchar(25)) AS [code],
        CAST(itm.[NAME] AS nvarchar(51)) AS [name],
        CAST(itm.[NAME2] AS nvarchar(51)) AS [name2],
        CAST(itm.[STGRPCODE] AS nvarchar(25)) AS [group_code],
        CAST(itm.[SPECODE] AS nvarchar(11)) AS [specode],
        CAST(itm.[SPECODE2] AS nvarchar(11)) AS [specode2],
        CAST(itm.[SPECODE3] AS nvarchar(11)) AS [specode3],
        CAST(itm.[SPECODE4] AS nvarchar(11)) AS [specode4],
        CAST(itm.[SPECODE5] AS nvarchar(11)) AS [specode5],
        ISNULL(gnt.[ONHAND], 0) AS [general_onhand],
        CAST(CASE WHEN itm.[ACTIVE] = 0 THEN 1 ELSE 0 END AS bit) AS [is_active]
      FROM [dbo].[tiger_items] itm
      LEFT JOIN [dbo].[tiger_gntotst] gnt
        ON gnt.[STOCKREF] = itm.[LOGICALREF] AND gnt.[INVENNO] = -1
    `);

    // Every warehouse is listed for every card, with 0 where Tiger holds no total row.
    await queryRunner.query(`
      CREATE OR ALTER VIEW [dbo].[item_warehouse_stocks]
      AS
      SELECT
        itm.[LOGICALREF] AS [item_ref],
        wh.[NR] AS [warehouse_nr],
        CAST(RTRIM(wh.[NAME]) AS nvarchar(51)) AS [warehouse_name],
        ISNULL(gnt.[ONHAND], 0) AS [onhand]
      FROM [dbo].[tiger_items] itm
      CROSS JOIN [dbo].[tiger_warehouses] wh
      LEFT JOIN [dbo].[tiger_gntotst] gnt
        ON gnt.[STOCKREF] = itm.[LOGICALREF] AND gnt.[INVENNO] = wh.[NR]
      WHERE wh.[FIRMNR] = ${tables.firm}
    `);

    await queryRunner.query(`
      CREATE TABLE [dbo].[item_images] (
        [id] uniqueidentifier NOT NULL
          CONSTRAINT [DF_item_images_id] DEFAULT NEWSEQUENTIALID(),
        [item_ref] int NOT NULL,
        [file_id] uniqueidentifier NOT NULL,
        [type] nvarchar(16) NOT NULL,
        [is_main] bit NOT NULL
          CONSTRAINT [DF_item_images_is_main] DEFAULT 0,
        [created_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_item_images_created_at] DEFAULT SYSUTCDATETIME(),
        [created_by] uniqueidentifier NULL,
        [updated_at] datetime2(3) NOT NULL
          CONSTRAINT [DF_item_images_updated_at] DEFAULT SYSUTCDATETIME(),
        [updated_by] uniqueidentifier NULL,
        CONSTRAINT [PK_item_images] PRIMARY KEY ([id]),
        CONSTRAINT [FK_item_images_file]
          FOREIGN KEY ([file_id]) REFERENCES [dbo].[files] ([id]),
        CONSTRAINT [FK_item_images_created_by]
          FOREIGN KEY ([created_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [FK_item_images_updated_by]
          FOREIGN KEY ([updated_by]) REFERENCES [dbo].[employees] ([id]),
        CONSTRAINT [CK_item_images_type]
          CHECK ([type] IN ('NORMAL', 'ON_MODEL', 'DETAIL'))
      )
    `);
    await queryRunner.query(`
      CREATE INDEX [IX_item_images_item_ref] ON [dbo].[item_images] ([item_ref])
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX [UX_item_images_main]
      ON [dbo].[item_images] ([item_ref])
      WHERE [is_main] = 1
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX [UX_item_images_file] ON [dbo].[item_images] ([file_id])
    `);

    await replaceAccessConstraints(queryRunner, MODULES_AFTER, ACTION_RULES_AFTER);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM [dbo].[employee_accesses] WHERE [module] = 'item_images'`);
    await replaceAccessConstraints(queryRunner, MODULES_BEFORE, ACTION_RULES_BEFORE);

    // Their file records become orphans; the bytes under <storage>/item_images stay on disk.
    await queryRunner.query(`
      UPDATE [dbo].[files]
      SET [source_table] = NULL, [source_field] = NULL, [source_table_id] = NULL
      WHERE [source_table] = 'item_images'
    `);
    await queryRunner.query(`DROP TABLE [dbo].[item_images]`);
    await queryRunner.query('DROP VIEW IF EXISTS [dbo].[item_warehouse_stocks]');
    await queryRunner.query('DROP VIEW IF EXISTS [dbo].[items]');
    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_warehouses]');
    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_gntotst]');
  }
}
