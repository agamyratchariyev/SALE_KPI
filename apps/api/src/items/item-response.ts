import { ApiProperty } from '@nestjs/swagger';

import { ITEM_IMAGE_TYPES, type ItemImageType } from './item-rules.js';

export class ItemImageResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, format: 'uuid', description: 'İçerik: GET /files/:fileId/content.' })
  fileId: string;

  @ApiProperty({ type: String, enum: ITEM_IMAGE_TYPES })
  type: ItemImageType;

  @ApiProperty({ type: Boolean })
  isMain: boolean;
}

export class ItemResponse {
  @ApiProperty({ type: Number, description: 'Tiger ITEMS.LOGICALREF.' })
  logicalRef: number;

  @ApiProperty({ type: String })
  code: string;

  @ApiProperty({ type: String })
  name: string;

  @ApiProperty({ type: String, nullable: true })
  name2: string | null;

  @ApiProperty({ type: String, nullable: true })
  groupCode: string | null;

  @ApiProperty({ type: String, nullable: true })
  specode: string | null;

  @ApiProperty({ type: String, nullable: true })
  specode2: string | null;

  @ApiProperty({ type: String, nullable: true })
  specode3: string | null;

  @ApiProperty({ type: String, nullable: true })
  specode4: string | null;

  @ApiProperty({ type: String, nullable: true })
  specode5: string | null;

  @ApiProperty({ type: Number, description: 'Tüm depoların toplam stoğu.' })
  generalOnhand: number;

  @ApiProperty({ type: Boolean })
  isActive: boolean;

  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  mainImageFileId: string | null;
}

export class ItemDetailResponse extends ItemResponse {
  @ApiProperty({ type: () => [ItemImageResponse] })
  images: ItemImageResponse[];
}

export class ItemListResponse {
  @ApiProperty({ type: () => [ItemResponse] })
  items: ItemResponse[];

  @ApiProperty({ type: Number })
  total: number;

  @ApiProperty({ type: Number })
  page: number;

  @ApiProperty({ type: Number })
  limit: number;
}

export class ItemBarcodeLookupResponse {
  @ApiProperty({
    type: () => [ItemResponse],
    description: 'Barkodun kayıtlı olduğu kartlar; boş: bilinmeyen barkod.',
  })
  items: ItemResponse[];
}

export class ItemWarehouseStockResponse {
  @ApiProperty({ type: Number })
  warehouseNr: number;

  @ApiProperty({ type: String })
  warehouseName: string;

  @ApiProperty({ type: Number })
  onhand: number;
}

export class ItemStocksResponse {
  @ApiProperty({ type: Number })
  generalOnhand: number;

  @ApiProperty({ type: () => [ItemWarehouseStockResponse] })
  warehouses: ItemWarehouseStockResponse[];
}
