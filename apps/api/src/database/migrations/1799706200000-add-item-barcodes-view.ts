import type { MigrationInterface, QueryRunner } from 'typeorm';

import { getTigerDatabaseConfig } from '../../config/environment.js';
import { TigerTables } from '../../tiger/tiger-tables.js';

// dbo.item_barcodes (ADR-079): every barcode of every item card, read only, from
// LG_xxx_UNITBARCODE. BARCODE is not cast, so Tiger's index on it stays usable.
// SQL is inlined on purpose: a migration is a snapshot (ADR-038).

function quoteIdentifier(value: string): string {
  if (!value || value.length > 128) {
    throw new Error('TIGER_DB_NAME must contain between 1 and 128 characters.');
  }

  return `[${value.replaceAll(']', ']]')}]`;
}

export class AddItemBarcodesView1799706200000 implements MigrationInterface {
  name = 'AddItemBarcodesView1799706200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = TigerTables.fromEnvironment();
    const database = quoteIdentifier(getTigerDatabaseConfig().database);

    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_unitbarcode]');
    await queryRunner.query(
      `CREATE SYNONYM [dbo].[tiger_unitbarcode] FOR ${database}.[dbo].${tables.firmTable('UNITBARCODE')}`,
    );
    await queryRunner.query(`
      CREATE OR ALTER VIEW [dbo].[item_barcodes]
      AS
      SELECT
        brc.[LOGICALREF] AS [barcode_ref],
        brc.[ITEMREF] AS [item_ref],
        brc.[BARCODE] AS [barcode]
      FROM [dbo].[tiger_unitbarcode] brc
      WHERE brc.[BARCODE] <> ''
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP VIEW IF EXISTS [dbo].[item_barcodes]');
    await queryRunner.query('DROP SYNONYM IF EXISTS [dbo].[tiger_unitbarcode]');
  }
}
