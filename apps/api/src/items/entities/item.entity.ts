import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Read-only mapping of the `dbo.items` view (Tiger `LG_xxx_ITEMS` + total stock, migration
 * 1799706000000, ADR-079). Never written to; `synchronize: false` keeps it out of migrations.
 */
@Entity({ name: 'items', schema: 'dbo', synchronize: false })
export class ItemEntity {
  @PrimaryColumn({ name: 'logical_ref', type: 'int' })
  logicalRef: number;

  @Column({ name: 'code', type: 'nvarchar', length: 25 })
  code: string;

  @Column({ name: 'name', type: 'nvarchar', length: 51 })
  name: string;

  @Column({ name: 'name2', type: 'nvarchar', length: 51, nullable: true })
  name2: string | null;

  @Column({ name: 'group_code', type: 'nvarchar', length: 25, nullable: true })
  groupCode: string | null;

  @Column({ name: 'specode', type: 'nvarchar', length: 11, nullable: true })
  specode: string | null;

  @Column({ name: 'specode2', type: 'nvarchar', length: 11, nullable: true })
  specode2: string | null;

  @Column({ name: 'specode3', type: 'nvarchar', length: 11, nullable: true })
  specode3: string | null;

  @Column({ name: 'specode4', type: 'nvarchar', length: 11, nullable: true })
  specode4: string | null;

  @Column({ name: 'specode5', type: 'nvarchar', length: 11, nullable: true })
  specode5: string | null;

  @Column({ name: 'general_onhand', type: 'float' })
  generalOnhand: number;

  /** The TMT sales price valid today for every customer (migration 1799706600000). */
  @Column({ name: 'price', type: 'float', nullable: true })
  price: number | null;

  /** The card's brand (migration 1799706700000); both null without one. */
  @Column({ name: 'mark_ref', type: 'int', nullable: true })
  markRef: number | null;

  @Column({ name: 'mark_name', type: 'nvarchar', length: 51, nullable: true })
  markName: string | null;

  @Column({ name: 'is_active', type: 'bit' })
  isActive: boolean;
}
