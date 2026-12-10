import type { EntityManager } from 'typeorm';

import type { AuditService } from '../audit/audit.service.js';
import { ItemImageEntity } from './entities/item-image.entity.js';

/**
 * Deletes one photo row if it still points at the file. When it was the main photo, the oldest
 * remaining photo of the card takes its place, so a card with photos always has a main one.
 */
export async function deleteItemImageRow(
  manager: EntityManager,
  audit: AuditService,
  id: string,
  fileId: string,
): Promise<void> {
  const repository = manager.getRepository(ItemImageEntity);
  const image = await repository.findOne({ where: { id, fileId } });

  if (!image) {
    return;
  }

  await audit.delete(manager, ItemImageEntity, { id: image.id });

  if (!image.isMain) {
    return;
  }

  const next = await repository.findOne({
    where: { itemRef: image.itemRef },
    order: { createdAt: 'ASC', id: 'ASC' },
  });

  if (next) {
    await audit.update(manager, ItemImageEntity, { id: next.id }, { isMain: true });
  }
}
