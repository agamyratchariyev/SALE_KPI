import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Read-only mapping of the `dbo.item_warehouse_stocks` view (ADR-079). */
@Entity({ name: 'item_warehouse_stocks', schema: 'dbo', synchronize: false })
export class ItemWarehouseStockEntity {
  @PrimaryColumn({ name: 'item_ref', type: 'int' })
  itemRef: number;

  @PrimaryColumn({ name: 'warehouse_nr', type: 'smallint' })
  warehouseNr: number;

  @Column({ name: 'warehouse_name', type: 'nvarchar', length: 51 })
  warehouseName: string;

  @Column({ name: 'onhand', type: 'float' })
  onhand: number;
}
