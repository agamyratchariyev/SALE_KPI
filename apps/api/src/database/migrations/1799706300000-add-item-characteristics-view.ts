import type { MigrationInterface, QueryRunner } from 'typeorm';

import { getTigerDatabaseConfig } from '../../config/environment.js';
import { TigerTables } from '../../tiger/tiger-tables.js';

// dbo.item_characteristics (ADR-079): the Logo characteristics ("özellik") assigned to item
// cards, read only. Only assignments exist here, so only characteristics and values that some
// card carries can ever be offered as a filter. SQL is inlined on purpose (ADR-038).

const SOURCES = [
  ['tiger_charasgn', 'CHARASGN'],
  ['tiger_charcode', 'CHARCODE'],
  ['tiger_charval', 'CHARVAL'],
] as const;

function quoteIdentifier(value: string): string {
  if (!value || value.length > 128) {
    throw new Error('TIGER_DB_NAME must contain between 1 and 128 characters.');
  }

  return `[${value.replaceAll(']', ']]')}]`;
}

export class AddItemCharacteristicsView1799706300000 implements MigrationInterface {
  name = 'AddItemCharacteristicsView1799706300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = TigerTables.fromEnvironment();
    const database = quoteIdentifier(getTigerDatabaseConfig().database);

    for (const [synonym, suffix] of SOURCES) {
      await queryRunner.query(`DROP SYNONYM IF EXISTS [dbo].[${synonym}]`);
      await queryRunner.query(
        `CREATE SYNONYM [dbo].[${synonym}] FOR ${database}.[dbo].${tables.firmTable(suffix)}`,
      );
    }

    await queryRunner.query(`
      CREATE OR ALTER VIEW [dbo].[item_characteristics]
      AS
      SELECT
        asg.[ITEMREF] AS [item_ref],
        chr.[LOGICALREF] AS [characteristic_ref],
        CAST(chr.[CODE] AS nvarchar(25)) AS [characteristic_code],
        CAST(chr.[NAME] AS nvarchar(51)) AS [characteristic_name],
        val.[LOGICALREF] AS [value_ref],
        val.[VALNO] AS [value_no],
        CAST(val.[CODE] AS nvarchar(25)) AS [value_code],
        CAST(val.[NAME] AS nvarchar(51)) AS [value_name]
      FROM [dbo].[tiger_charasgn] asg
      INNER JOIN [dbo].[tiger_charcode] chr ON chr.[LOGICALREF] = asg.[CHARCODEREF]
      INNER JOIN [dbo].[tiger_charval] val
        ON val.[LOGICALREF] = asg.[CHARVALREF] AND val.[CHARCODEREF] = asg.[CHARCODEREF]
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP VIEW IF EXISTS [dbo].[item_characteristics]');

    for (const [synonym] of SOURCES) {
      await queryRunner.query(`DROP SYNONYM IF EXISTS [dbo].[${synonym}]`);
    }
  }
}
