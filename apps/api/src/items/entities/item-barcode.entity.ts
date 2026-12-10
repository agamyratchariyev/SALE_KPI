import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Read-only mapping of the `dbo.item_barcodes` view (Tiger `LG_xxx_UNITBARCODE`, migration
 * 1799706200000, ADR-079). A card may have several barcodes and a few barcodes sit on two
 * cards. Never written to.
 */
@Entity({ name: 'item_barcodes', schema: 'dbo', synchronize: false })
export class ItemBarcodeEntity {
  @PrimaryColumn({ name: 'barcode_ref', type: 'int' })
  barcodeRef: number;

  @Column({ name: 'item_ref', type: 'int' })
  itemRef: number;

  @Column({ name: 'barcode', type: 'varchar', length: 25 })
  barcode: string;
}
