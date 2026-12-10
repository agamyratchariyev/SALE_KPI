import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import { AuditService } from '../audit/audit.service.js';
import {
  FileSourceReferenceRegistry,
  type FileSourceReferenceHandler,
} from '../files/file-source-reference.registry.js';
import { deleteItemImageRow } from './item-image-records.js';
import { ITEM_IMAGES_SOURCE_FIELD, ITEM_IMAGES_SOURCE_TABLE } from './item-rules.js';

/** A photo row cannot exist without its file, so releasing the file deletes the row. */
@Injectable()
export class ItemImageFileReferenceHandler implements FileSourceReferenceHandler, OnModuleInit {
  readonly sourceTable = ITEM_IMAGES_SOURCE_TABLE;
  readonly sourceField = ITEM_IMAGES_SOURCE_FIELD;

  constructor(
    @Inject(FileSourceReferenceRegistry) private readonly registry: FileSourceReferenceRegistry,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  async clearReference(
    manager: EntityManager,
    sourceTableId: string,
    fileId: string,
  ): Promise<void> {
    await deleteItemImageRow(manager, this.audit, sourceTableId, fileId);
  }
}
