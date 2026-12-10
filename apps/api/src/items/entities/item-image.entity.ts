import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

import { AuditedEntity } from '../../audit/audited-entity.js';
import type { ItemImageType } from '../item-rules.js';

/** One photo of a Tiger item card (ADR-079). `itemRef` is `ITEMS.LOGICALREF`, a reference only. */
@Entity({ name: 'item_images', schema: 'dbo' })
@Index('IX_item_images_item_ref', ['itemRef'])
@Index('UX_item_images_main', ['itemRef'], { unique: true, where: '[is_main] = 1' })
@Index('UX_item_images_file', ['fileId'], { unique: true })
export class ItemImageEntity extends AuditedEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'item_ref', type: 'int' })
  itemRef: number;

  @Column({ name: 'file_id', type: 'uniqueidentifier' })
  fileId: string;

  @Column({ name: 'type', type: 'nvarchar', length: 16 })
  type: ItemImageType;

  @Column({ name: 'is_main', type: 'bit', default: false })
  isMain: boolean;
}
