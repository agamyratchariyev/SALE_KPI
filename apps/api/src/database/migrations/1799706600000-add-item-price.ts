import type { MigrationInterface, QueryRunner } from 'typeorm';

import { getTigerDatabaseConfig } from '../../config/environment.js';
import { TigerTables } from '../../tiger/tiger-tables.js';

// The sales price on an item card (ADR-079): dbo.items gets `price`, the one TMT sales price
// (PRCLIST PTYPE 2, CURRENCY 158) that is valid today for every customer, NULL without one.
// Who sees it is the `item_prices` access module, which everyone holds unless it is taken away.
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
  'item_images',
];
const MODULES_AFTER = [...MODULES_BEFORE, 'item_prices'];

const ACTION_RULES_BEFORE = `
  ([module] NOT IN ('store_dashboard', 'social_dashboard', 'audit_logs')
    OR ([can_create] = 0 AND [can_update] = 0 AND [can_delete] = 0))
  AND ([module] <> 'social_posts' OR ([can_create] = 0 AND [can_delete] = 0))
  AND ([module] <> 'item_images' OR ([can_create] = 0 AND [can_delete] = 0))`;
const ACTION_RULES_AFTER = `${ACTION_RULES_BEFORE}
  AND ([module] <> 'item_prices' OR ([can_create] = 0 AND [can_update] = 0 AND [can_delete] = 0))`;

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

export class AddItemPrice1799706600000 implements MigrationInterface {
  name = 'AddItemPrice1799706600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = TigerTables.fromEnvironment();
    const database = quoteIdentifier(getTigerDatabaseConfig().database);

    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_prclist]');
    await queryRunner.query(
      `CREATE SYNONYM [dbo].[tiger_prclist] FOR ${database}.[dbo].${tables.firmTable('PRCLIST')}`,
    );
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
        CAST(CASE WHEN itm.[ACTIVE] = 0 THEN 1 ELSE 0 END AS bit) AS [is_active],
        prc.[PRICE] AS [price]
      FROM [dbo].[tiger_items] itm
      LEFT JOIN [dbo].[tiger_gntotst] gnt
        ON gnt.[STOCKREF] = itm.[LOGICALREF] AND gnt.[INVENNO] = -1
      OUTER APPLY (
        SELECT TOP 1 p.[PRICE]
        FROM [dbo].[tiger_prclist] p
        WHERE p.[CARDREF] = itm.[LOGICALREF]
          AND p.[PTYPE] = 2 AND p.[CURRENCY] = 158 AND p.[ACTIVE] = 0
          AND p.[CLIENTCODE] = '' AND p.[CLSPECODE] = '' AND p.[GRPCODE] = ''
          AND p.[BEGDATE] <= CAST(GETDATE() AS date) AND p.[ENDDATE] >= CAST(GETDATE() AS date)
        -- The lowest priority number wins: it is the one sales slips are priced with.
        ORDER BY p.[PRIORITY], p.[BEGDATE] DESC, p.[LOGICALREF] DESC
      ) prc
    `);

    await replaceAccessConstraints(queryRunner, MODULES_AFTER, ACTION_RULES_AFTER);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM [dbo].[employee_accesses] WHERE [module] = 'item_prices'`);
    await replaceAccessConstraints(queryRunner, MODULES_BEFORE, ACTION_RULES_BEFORE);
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
    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_prclist]');
  }
}
