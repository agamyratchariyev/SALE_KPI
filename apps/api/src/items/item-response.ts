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

export class ItemCharacteristicAssignment {
  @ApiProperty({ type: Number })
  characteristicRef: number;

  @ApiProperty({ type: String, description: 'Karta yazılı değer(ler), virgülle.' })
  label: string;
}

export class ItemResponse {
  @ApiProperty({ type: () => [ItemCharacteristicAssignment] })
  characteristics: ItemCharacteristicAssignment[];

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

  @ApiProperty({ type: String, nullable: true, description: 'Logo markası; yoksa null.' })
  markName: string | null;

  @ApiProperty({ type: Boolean })
  isActive: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Bugün geçerli TMT satış fiyatı; fiyat yoksa ya da `item_prices` yetkisi yoksa null.',
  })
  price: number | null;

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

export class ItemAttributeValue {
  @ApiProperty({ type: String })
  value: string;

  @ApiProperty({ type: Number, description: 'Bu değeri taşıyan kart sayısı.' })
  itemCount: number;
}

export class ItemMarkValue {
  @ApiProperty({ type: Number, description: '0: markası boş kartlar.' })
  markRef: number;

  @ApiProperty({ type: String })
  name: string;

  @ApiProperty({ type: Number })
  itemCount: number;
}

export class ItemAttributesResponse {
  @ApiProperty({ type: () => [ItemMarkValue], description: 'Kartlarda kullanılan markalar.' })
  marks: ItemMarkValue[];

  @ApiProperty({ type: Number, description: 'Grubu boş kart sayısı.' })
  ungroupedCount: number;

  @ApiProperty({ type: () => [ItemAttributeValue] })
  specode: ItemAttributeValue[];

  @ApiProperty({ type: () => [ItemAttributeValue] })
  specode2: ItemAttributeValue[];

  @ApiProperty({ type: () => [ItemAttributeValue] })
  specode3: ItemAttributeValue[];

  @ApiProperty({ type: () => [ItemAttributeValue] })
  specode4: ItemAttributeValue[];

  @ApiProperty({ type: () => [ItemAttributeValue] })
  specode5: ItemAttributeValue[];
}

export class ItemCharacteristicValue {
  @ApiProperty({ type: Number })
  valueRef: number;

  @ApiProperty({ type: String, description: 'Değerin adı; boşsa kodu.' })
  label: string;

  @ApiProperty({ type: Number })
  itemCount: number;
}

export class ItemCharacteristic {
  @ApiProperty({ type: Number })
  characteristicRef: number;

  @ApiProperty({ type: String, description: 'Logo özellik adı; boşsa kodu.' })
  name: string;

  @ApiProperty({ type: Number, description: 'Bu özelliği boş kart sayısı.' })
  emptyCount: number;

  @ApiProperty({ type: () => [ItemCharacteristicValue] })
  values: ItemCharacteristicValue[];
}

export class ItemCharacteristicsResponse {
  @ApiProperty({ type: () => [ItemCharacteristic] })
  characteristics: ItemCharacteristic[];
}
