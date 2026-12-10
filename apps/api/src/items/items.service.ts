import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository, type EntityManager } from 'typeorm';

import { AuditService } from '../audit/audit.service.js';
import {
  SEARCH_COLLATION,
  andWhereEachSearchTerm,
  splitSearchTerms,
} from '../common/sql-search.js';
import { FilesService } from '../files/files.service.js';
import type { UpdateItemImageDto } from './dto/item-image.dto.js';
import type { ItemSortField, ListItemsQueryDto } from './dto/list-items-query.dto.js';
import { ItemBarcodeEntity } from './entities/item-barcode.entity.js';
import { ItemImageEntity } from './entities/item-image.entity.js';
import { ItemWarehouseStockEntity } from './entities/item-warehouse-stock.entity.js';
import { ItemEntity } from './entities/item.entity.js';
import type {
  ItemBarcodeLookupResponse,
  ItemDetailResponse,
  ItemImageResponse,
  ItemListResponse,
  ItemResponse,
  ItemStocksResponse,
} from './item-response.js';
import {
  ITEM_IMAGES_SOURCE_FIELD,
  ITEM_IMAGES_SOURCE_TABLE,
  MAX_ITEM_IMAGES,
  type ItemImageType,
} from './item-rules.js';

const DEFAULT_PAGE_SIZE = 20;

const SORT_COLUMNS: Record<ItemSortField, string> = {
  name: 'item.name',
  code: 'item.code',
  stock: 'item.generalOnhand',
  added: 'item.logicalRef',
};

const HAS_IMAGE_SQL =
  'EXISTS (SELECT 1 FROM [dbo].[item_images] [photo] WHERE [photo].[item_ref] = item.logicalRef)';

const HAS_BARCODE_SQL =
  'EXISTS (SELECT 1 FROM [dbo].[item_barcodes] [code] WHERE [code].[item_ref] = item.logicalRef AND [code].[barcode] = :barcode)';

const SEARCH_COLUMNS = [
  'code',
  'name',
  'name2',
  'groupCode',
  'specode',
  'specode2',
  'specode3',
  'specode4',
  'specode5',
] as const;

/**
 * The item catalogue (ADR-079). Cards and stock are read from Tiger through KPI_DB views and are
 * never written; only the photos (`item_images`) are ours.
 */
@Injectable()
export class ItemsService {
  constructor(
    @InjectRepository(ItemEntity) private readonly items: Repository<ItemEntity>,
    @InjectRepository(ItemBarcodeEntity)
    private readonly barcodes: Repository<ItemBarcodeEntity>,
    @InjectRepository(ItemWarehouseStockEntity)
    private readonly stockRows: Repository<ItemWarehouseStockEntity>,
    @InjectRepository(ItemImageEntity) private readonly images: Repository<ItemImageEntity>,
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  async list(query: ListItemsQueryDto): Promise<ItemListResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const builder = this.items.createQueryBuilder('item');

    const terms = splitSearchTerms(query.search);
    // One word may be a whole barcode. It is matched in full only: barcodes are short
    // numbers here, and parts of them would drown the name and code matches.
    const barcode = terms.length === 1 && terms[0]!.length <= 25 ? terms[0]! : null;

    andWhereEachSearchTerm(builder, query.search, [
      ...SEARCH_COLUMNS.map(
        (column) => (parameter: string) =>
          `item.${column} COLLATE ${SEARCH_COLLATION} LIKE :${parameter}`,
      ),
      ...(barcode ? [() => HAS_BARCODE_SQL] : []),
    ]);

    if (barcode) {
      builder.setParameter('barcode', barcode);
    }

    if (query.groupCode) {
      // `GET /item-groups` trims its codes; the card may carry spaces around them.
      builder.andWhere('LTRIM(RTRIM(item.groupCode)) = :groupCode', {
        groupCode: query.groupCode,
      });
    }

    if (query.inStock !== undefined) {
      builder.andWhere(query.inStock ? 'item.generalOnhand > 0' : 'item.generalOnhand <= 0');
    }

    if (query.hasImage !== undefined) {
      builder.andWhere(query.hasImage ? HAS_IMAGE_SQL : `NOT ${HAS_IMAGE_SQL}`);
    }

    if (query.isActive !== undefined) {
      builder.andWhere('item.isActive = :isActive', { isActive: query.isActive });
    }

    const sort = query.sort ?? 'name';
    const direction = query.order === 'desc' ? 'DESC' : 'ASC';

    // The card carrying the typed barcode comes first, whatever the chosen order.
    if (barcode) {
      builder
        .addSelect(`CASE WHEN ${HAS_BARCODE_SQL} THEN 0 ELSE 1 END`, 'barcode_rank')
        .orderBy('barcode_rank', 'ASC')
        .addOrderBy(SORT_COLUMNS[sort], direction);
    } else {
      builder.orderBy(SORT_COLUMNS[sort], direction);
    }

    // A stable order between pages; SQL Server refuses the same column twice.
    if (sort !== 'added') {
      builder.addOrderBy(SORT_COLUMNS.added, 'ASC');
    }

    const [rows, total] = await builder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items: await this.withMainImages(rows), total, page, limit };
  }

  /** What a barcode scanner read: the card (rarely two) with exactly this barcode. */
  async findByBarcode(code: string): Promise<ItemBarcodeLookupResponse> {
    const matches = await this.barcodes.find({ where: { barcode: code }, take: 20 });
    const rows = matches.length
      ? await this.items.find({
          where: { logicalRef: In(matches.map((match) => match.itemRef)) },
          order: { isActive: 'DESC', logicalRef: 'ASC' },
        })
      : [];

    return { items: await this.withMainImages(rows) };
  }

  private async withMainImages(rows: ItemEntity[]): Promise<ItemResponse[]> {
    const mains = rows.length
      ? await this.images.find({
          where: { itemRef: In(rows.map((row) => row.logicalRef)), isMain: true },
        })
      : [];
    const mainByItem = new Map(mains.map((image) => [image.itemRef, image.fileId]));

    return rows.map((row) => toItemResponse(row, mainByItem.get(row.logicalRef) ?? null));
  }

  async get(itemRef: number): Promise<ItemDetailResponse> {
    const item = await this.findItem(itemRef);
    const images = await this.images.find({
      where: { itemRef },
      order: { isMain: 'DESC', createdAt: 'ASC', id: 'ASC' },
    });

    return {
      ...toItemResponse(item, images.find((image) => image.isMain)?.fileId ?? null),
      images: images.map(toImageResponse),
    };
  }

  async stocks(itemRef: number): Promise<ItemStocksResponse> {
    const item = await this.findItem(itemRef);
    const rows = await this.stockRows.find({
      where: { itemRef },
      order: { warehouseNr: 'ASC' },
    });

    return {
      generalOnhand: item.generalOnhand,
      warehouses: rows.map((row) => ({
        warehouseNr: row.warehouseNr,
        warehouseName: row.warehouseName,
        onhand: row.onhand,
      })),
    };
  }

  async addImage(
    itemRef: number,
    upload: Express.Multer.File,
    type: ItemImageType,
  ): Promise<ItemDetailResponse> {
    await this.findItem(itemRef);
    // Checked again under the lock; this one saves processing a photo that cannot be added.
    this.assertRoom(await this.images.count({ where: { itemRef } }));

    // An upload that is not attached below stays an orphan and is removed by the nightly cleanup.
    const file = await this.files.create(upload, { square: true });

    await this.inItemTransaction(itemRef, async (manager) => {
      const count = await manager.getRepository(ItemImageEntity).count({ where: { itemRef } });
      this.assertRoom(count);

      const image = await this.audit.insert(manager, ItemImageEntity, {
        itemRef,
        fileId: file.id,
        type,
        isMain: count === 0,
      });
      await this.attach(manager, file.id, image.id);
    });

    return this.get(itemRef);
  }

  /** New picture for an existing photo; its type and main mark stay. */
  async replaceImageFile(
    itemRef: number,
    imageId: string,
    upload: Express.Multer.File,
  ): Promise<ItemDetailResponse> {
    await this.findImage(this.dataSource.manager, itemRef, imageId);
    const file = await this.files.create(upload, { square: true });

    await this.inItemTransaction(itemRef, async (manager) => {
      const image = await this.findImage(manager, itemRef, imageId);
      await this.audit.update(manager, ItemImageEntity, { id: image.id }, { fileId: file.id });
      // The slot is the photo row, so attaching releases the previous file.
      await this.attach(manager, file.id, image.id);
    });

    return this.get(itemRef);
  }

  async updateImage(
    itemRef: number,
    imageId: string,
    dto: UpdateItemImageDto,
  ): Promise<ItemDetailResponse> {
    await this.inItemTransaction(itemRef, async (manager) => {
      const image = await this.findImage(manager, itemRef, imageId);

      if (dto.isMain && !image.isMain) {
        // The old main is released first: the database allows one per card.
        await this.audit.update(
          manager,
          ItemImageEntity,
          { itemRef, isMain: true },
          { isMain: false },
        );
        await this.audit.update(manager, ItemImageEntity, { id: image.id }, { isMain: true });
      }

      if (dto.type !== undefined) {
        await this.audit.update(manager, ItemImageEntity, { id: image.id }, { type: dto.type });
      }
    });

    return this.get(itemRef);
  }

  async removeImage(itemRef: number, imageId: string): Promise<ItemDetailResponse> {
    await this.inItemTransaction(itemRef, async (manager) => {
      const image = await this.findImage(manager, itemRef, imageId);
      // Releasing the file deletes the row (ItemImageFileReferenceHandler).
      await this.files.detachFromSource(manager, image.fileId);
    });

    return this.get(itemRef);
  }

  /** One writer per card at a time, so the photo limit and the single main photo hold. */
  private inItemTransaction(
    itemRef: number,
    work: (manager: EntityManager) => Promise<void>,
  ): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const [lock] = await manager.query<Array<{ result: number }>>(
        `
          DECLARE @result int;
          EXEC @result = sp_getapplock @Resource = @0, @LockMode = 'Exclusive',
            @LockOwner = 'Transaction', @LockTimeout = 10000;
          SELECT @result AS [result];
        `,
        [`item_images:${itemRef}`],
      );

      if (!lock || lock.result < 0) {
        throw new ConflictException('The photos of this item are being changed. Try again.');
      }

      await work(manager);
    });
  }

  private attach(manager: EntityManager, fileId: string, imageId: string): Promise<void> {
    return this.files.attachToSource(manager, {
      fileId,
      sourceTable: ITEM_IMAGES_SOURCE_TABLE,
      sourceField: ITEM_IMAGES_SOURCE_FIELD,
      sourceTableId: imageId,
    });
  }

  private assertRoom(count: number): void {
    if (count >= MAX_ITEM_IMAGES) {
      throw new ConflictException(`An item can have at most ${MAX_ITEM_IMAGES} photos.`);
    }
  }

  private async findItem(itemRef: number): Promise<ItemEntity> {
    const item = await this.items.findOne({ where: { logicalRef: itemRef } });

    if (!item) {
      throw new NotFoundException('Item not found.');
    }

    return item;
  }

  private async findImage(
    manager: EntityManager,
    itemRef: number,
    imageId: string,
  ): Promise<ItemImageEntity> {
    const image = await manager
      .getRepository(ItemImageEntity)
      .findOne({ where: { id: imageId, itemRef } });

    if (!image) {
      throw new NotFoundException('Photo not found.');
    }

    return image;
  }
}

function toItemResponse(item: ItemEntity, mainImageFileId: string | null): ItemResponse {
  return {
    logicalRef: item.logicalRef,
    code: item.code,
    name: item.name,
    name2: item.name2,
    groupCode: item.groupCode,
    specode: item.specode,
    specode2: item.specode2,
    specode3: item.specode3,
    specode4: item.specode4,
    specode5: item.specode5,
    generalOnhand: item.generalOnhand,
    isActive: item.isActive,
    mainImageFileId,
  };
}

function toImageResponse(image: ItemImageEntity): ItemImageResponse {
  return { id: image.id, fileId: image.fileId, type: image.type, isMain: image.isMain };
}
