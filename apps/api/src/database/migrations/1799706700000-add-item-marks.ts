import type { MigrationInterface, QueryRunner } from 'typeorm';

import { getTigerDatabaseConfig } from '../../config/environment.js';
import { TigerTables } from '../../tiger/tiger-tables.js';

// Brands of item cards (ADR-079): dbo.item_marks lists Logo's brands (LG_xxx_MARK) and
// dbo.items gets the card's brand (ITEMS.MARKREF), NULL without one.
// SQL is inlined on purpose: a migration is a snapshot (ADR-038).

function quoteIdentifier(value: string): string {
  if (!value || value.length > 128) {
    throw new Error('TIGER_DB_NAME must contain between 1 and 128 characters.');
  }

  return `[${value.replaceAll(']', ']]')}]`;
}

export class AddItemMarks1799706700000 implements MigrationInterface {
  name = 'AddItemMarks1799706700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = TigerTables.fromEnvironment();
    const database = quoteIdentifier(getTigerDatabaseConfig().database);

    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_mark]');
    await queryRunner.query(
      `CREATE SYNONYM [dbo].[tiger_mark] FOR ${database}.[dbo].${tables.firmTable('MARK')}`,
    );
    await queryRunner.query(`
      CREATE OR ALTER VIEW [dbo].[item_marks]
      AS
      SELECT
        mrk.[LOGICALREF] AS [logical_ref],
        CAST(mrk.[CODE] AS nvarchar(25)) AS [code],
        CAST(ISNULL(NULLIF(mrk.[DESCR], ''), mrk.[CODE]) AS nvarchar(51)) AS [name]
      FROM [dbo].[tiger_mark] mrk
    `);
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
        prc.[PRICE] AS [price],
        mrk.[logical_ref] AS [mark_ref],
        mrk.[name] AS [mark_name]
      FROM [dbo].[tiger_items] itm
      LEFT JOIN [dbo].[tiger_gntotst] gnt
        ON gnt.[STOCKREF] = itm.[LOGICALREF] AND gnt.[INVENNO] = -1
      LEFT JOIN [dbo].[item_marks] mrk
        ON mrk.[logical_ref] = itm.[MARKREF]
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
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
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
    await queryRunner.query('DROP VIEW IF EXISTS [dbo].[item_marks]');
    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_mark]');
  }
}
