import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository, type EntityManager, type SelectQueryBuilder } from 'typeorm';

import { AuditService } from '../audit/audit.service.js';
import {
  SEARCH_COLLATION,
  andWhereEachSearchTerm,
  splitSearchTerms,
} from '../common/sql-search.js';
import { FilesService } from '../files/files.service.js';
import type { UpdateItemImageDto } from './dto/item-image.dto.js';
import type {
  ItemAttributesQueryDto,
  ItemSortField,
  ListItemsQueryDto,
} from './dto/list-items-query.dto.js';
import { ItemBarcodeEntity } from './entities/item-barcode.entity.js';
import { ItemImageEntity } from './entities/item-image.entity.js';
import { ItemWarehouseStockEntity } from './entities/item-warehouse-stock.entity.js';
import { ItemEntity } from './entities/item.entity.js';
import type {
  ItemAttributeValue,
  ItemAttributesResponse,
  ItemBarcodeLookupResponse,
  ItemCharacteristic,
  ItemCharacteristicAssignment,
  ItemCharacteristicsResponse,
  ItemDetailResponse,
  ItemImageResponse,
  ItemListResponse,
  ItemResponse,
  ItemStocksResponse,
} from './item-response.js';
import {
  EMPTY_FILTER_VALUE,
  ITEM_ATTRIBUTE_FIELDS,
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
 * A card carries one of the values; `EMPTY_FILTER_VALUE` among them also takes the cards
 * where the column is blank. Text is trimmed, as Tiger may pad it with spaces.
 */
function andWhereAnyValue(
  builder: SelectQueryBuilder<ItemEntity>,
  field: 'groupCode' | (typeof ITEM_ATTRIBUTE_FIELDS)[number],
  values: string[] | undefined,
): void {
  if (!values || values.length === 0) {
    return;
  }

  const column = `LTRIM(RTRIM(ISNULL(item.${field}, '')))`;
  const named = values.filter((value) => value !== EMPTY_FILTER_VALUE);
  const conditions = [
    ...(named.length > 0 ? [`${column} IN (:...${field})`] : []),
    ...(named.length < values.length ? [`${column} = ''`] : []),
  ];

  builder.andWhere(`(${conditions.join(' OR ')})`, named.length > 0 ? { [field]: named } : {});
}

/** Any of the brands; 0 among them also takes the cards without one. */
function andWhereMarks(
  builder: SelectQueryBuilder<ItemEntity>,
  values: string[] | undefined,
): void {
  if (!values || values.length === 0) {
    return;
  }

  const named = values.map(Number).filter((ref) => ref !== 0);
  const conditions = [
    ...(named.length > 0 ? ['item.markRef IN (:...marks)'] : []),
    ...(named.length < values.length ? ['item.markRef IS NULL'] : []),
  ];

  builder.andWhere(`(${conditions.join(' OR ')})`, named.length > 0 ? { marks: named } : {});
}

const CHARACTERISTIC_VIEW = '[dbo].[item_characteristics]';

/**
 * `ref:value` pairs: within a characteristic any value matches, across characteristics all
 * must. Value 0 takes the cards that carry nothing for that characteristic.
 */
function andWhereCharacteristics(
  builder: SelectQueryBuilder<ItemEntity>,
  pairs: string[] | undefined,
): void {
  const chosen = new Map<number, number[]>();

  for (const pair of pairs ?? []) {
    const [ref, value] = pair.split(':').map(Number) as [number, number];
    chosen.set(ref, [...(chosen.get(ref) ?? []), value]);
  }

  [...chosen].forEach(([ref, values], index) => {
    const own = `SELECT 1 FROM ${CHARACTERISTIC_VIEW} [ch] WHERE [ch].[item_ref] = item.logicalRef AND [ch].[characteristic_ref] = :characteristic${index}`;
    const named = values.filter((value) => value !== 0);
    const conditions = [
      ...(named.length > 0
        ? [`EXISTS (${own} AND [ch].[value_ref] IN (:...characteristicValues${index}))`]
        : []),
      ...(named.length < values.length ? [`NOT EXISTS (${own})`] : []),
    ];

    builder.andWhere(`(${conditions.join(' OR ')})`, {
      [`characteristic${index}`]: ref,
      ...(named.length > 0 ? { [`characteristicValues${index}`]: named } : {}),
    });
  });
}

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

  /** Only values that some card really carries, with the number of cards. */
  async attributes(query: ItemAttributesQueryDto): Promise<ItemAttributesResponse> {
    const lists = await Promise.all(
      ITEM_ATTRIBUTE_FIELDS.map(async (field): Promise<[string, ItemAttributeValue[]]> => {
        // Blank cards group under '', which sorts first.
        const value = `LTRIM(RTRIM(ISNULL(item.${field}, '')))`;
        const builder = this.items
          .createQueryBuilder('item')
          .select(value, 'value')
          .addSelect('COUNT(*)', 'itemCount');

        andWhereAnyValue(builder, 'groupCode', query.groupCodes);

        const rows = await builder
          .groupBy(value)
          .orderBy(value, 'ASC')
          .getRawMany<{ value: string; itemCount: number }>();

        return [
          field,
          rows.map((row) => ({
            value: row.value === '' ? EMPTY_FILTER_VALUE : row.value,
            itemCount: Number(row.itemCount),
          })),
        ];
      }),
    );

    // Cards without a brand group under 0, which sorts first by its empty name.
    const markBuilder = this.items
      .createQueryBuilder('item')
      .select('ISNULL(item.markRef, 0)', 'markRef')
      .addSelect("ISNULL(MAX(item.markName), '')", 'name')
      .addSelect('COUNT(*)', 'itemCount');
    andWhereAnyValue(markBuilder, 'groupCode', query.groupCodes);
    const marks = await markBuilder
      .groupBy('ISNULL(item.markRef, 0)')
      .orderBy("ISNULL(MAX(item.markName), '')", 'ASC')
      .getRawMany<{ markRef: number; name: string; itemCount: number }>();

    const ungrouped = this.items.createQueryBuilder('item');
    andWhereAnyValue(ungrouped, 'groupCode', [EMPTY_FILTER_VALUE]);

    return {
      ...(Object.fromEntries(lists) as Omit<ItemAttributesResponse, 'ungroupedCount' | 'marks'>),
      marks: marks.map((mark) => ({
        markRef: Number(mark.markRef),
        name: mark.name,
        itemCount: Number(mark.itemCount),
      })),
      ungroupedCount: await ungrouped.getCount(),
    };
  }

  /** The Logo characteristics that cards really carry, with only the values in use. */
  async characteristics(query: ItemAttributesQueryDto): Promise<ItemCharacteristicsResponse> {
    const scoped = () => {
      const builder = this.items.createQueryBuilder('item');
      andWhereAnyValue(builder, 'groupCode', query.groupCodes);
      return builder;
    };
    const joined = () =>
      scoped().innerJoin(
        // A sub-query: TypeORM would read a plain view name as a relation of `dbo`.
        (query) => query.select('*').from('dbo.item_characteristics', 'assignment'),
        'ch',
        '[ch].[item_ref] = item.logicalRef',
      );

    const [total, rows, used] = await Promise.all([
      scoped().getCount(),
      joined()
        .select('[ch].[characteristic_ref]', 'ref')
        .addSelect(
          "MAX(ISNULL(NULLIF([ch].[characteristic_name], ''), [ch].[characteristic_code]))",
          'name',
        )
        .addSelect('[ch].[value_ref]', 'valueRef')
        .addSelect("MAX(ISNULL(NULLIF([ch].[value_name], ''), [ch].[value_code]))", 'label')
        .addSelect('COUNT(DISTINCT [ch].[item_ref])', 'itemCount')
        .groupBy('[ch].[characteristic_ref]')
        .addGroupBy('[ch].[value_ref]')
        .orderBy('[ch].[characteristic_ref]', 'ASC')
        .addOrderBy('MIN([ch].[value_no])', 'ASC')
        .getRawMany<{
          ref: number;
          name: string;
          valueRef: number;
          label: string;
          itemCount: number;
        }>(),
      joined()
        .select('[ch].[characteristic_ref]', 'ref')
        .addSelect('COUNT(DISTINCT [ch].[item_ref])', 'itemCount')
        .groupBy('[ch].[characteristic_ref]')
        .getRawMany<{ ref: number; itemCount: number }>(),
    ]);

    const filled = new Map(used.map((row) => [Number(row.ref), Number(row.itemCount)]));
    const characteristics = new Map<number, ItemCharacteristic>();

    for (const row of rows) {
      const ref = Number(row.ref);
      const entry = characteristics.get(ref) ?? {
        characteristicRef: ref,
        name: row.name,
        emptyCount: total - (filled.get(ref) ?? 0),
        values: [],
      };
      entry.values.push({
        valueRef: Number(row.valueRef),
        label: row.label,
        itemCount: Number(row.itemCount),
      });
      characteristics.set(ref, entry);
    }

    return { characteristics: [...characteristics.values()] };
  }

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

    andWhereAnyValue(builder, 'groupCode', query.groupCodes);

    for (const field of ITEM_ATTRIBUTE_FIELDS) {
      andWhereAnyValue(builder, field, query[field]);
    }

    andWhereCharacteristics(builder, query.characteristics);
    andWhereMarks(builder, query.marks);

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

    const assigned = await this.assignedCharacteristics(rows.map((row) => row.logicalRef));

    return rows.map((row) =>
      toItemResponse(
        row,
        mainByItem.get(row.logicalRef) ?? null,
        assigned.get(row.logicalRef) ?? [],
      ),
    );
  }

  async get(itemRef: number): Promise<ItemDetailResponse> {
    const item = await this.findItem(itemRef);
    const images = await this.images.find({
      where: { itemRef },
      order: { isMain: 'DESC', createdAt: 'ASC', id: 'ASC' },
    });

    return {
      ...toItemResponse(
        item,
        images.find((image) => image.isMain)?.fileId ?? null,
        (await this.assignedCharacteristics([itemRef])).get(itemRef) ?? [],
      ),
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

  /** What is written on each of these cards, one entry per characteristic. */
  private async assignedCharacteristics(
    itemRefs: number[],
  ): Promise<Map<number, ItemCharacteristicAssignment[]>> {
    const byItem = new Map<number, ItemCharacteristicAssignment[]>();

    if (itemRefs.length === 0) {
      return byItem;
    }

    const rows = await this.dataSource
      .createQueryBuilder()
      .select('[ch].[item_ref]', 'itemRef')
      .addSelect('[ch].[characteristic_ref]', 'ref')
      .addSelect("ISNULL(NULLIF([ch].[value_name], ''), [ch].[value_code])", 'label')
      .from('dbo.item_characteristics', 'ch')
      .where('[ch].[item_ref] IN (:...itemRefs)', { itemRefs })
      .orderBy('[ch].[value_no]', 'ASC')
      .getRawMany<{ itemRef: number; ref: number; label: string }>();

    for (const row of rows) {
      const list = byItem.get(Number(row.itemRef)) ?? [];
      const entry = list.find((other) => other.characteristicRef === Number(row.ref));

      if (entry) {
        entry.label += `, ${row.label}`;
      } else {
        list.push({ characteristicRef: Number(row.ref), label: row.label });
      }

      byItem.set(Number(row.itemRef), list);
    }

    return byItem;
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

function toItemResponse(
  item: ItemEntity,
  mainImageFileId: string | null,
  characteristics: ItemCharacteristicAssignment[],
): ItemResponse {
  return {
    characteristics,
    price: item.price,
    markName: item.markName,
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
