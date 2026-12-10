import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const ITEM_SORT_FIELDS = ['name', 'code', 'stock', 'added'] as const;

export type ItemSortField = (typeof ITEM_SORT_FIELDS)[number];

const toOptionalBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class ListItemsQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    type: String,
    maxLength: 100,
    description:
      'Kod, ad, ikinci ad, grup kodu ve özel kodlarda (beden vb.) arar. Her kelime eşleşmelidir.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    type: String,
    maxLength: 25,
    description: 'Yalnız bu malzeme grubu (`GET /item-groups` kodu).',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(25)
  groupCode?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'true: toplam stoğu sıfırdan büyük, false: stoğu olmayan.',
  })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  inStock?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'true: fotoğrafı olan, false: olmayan.' })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  hasImage?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'true: yalnız aktif, false: yalnız pasif.' })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: ITEM_SORT_FIELDS,
    default: 'name',
    description: '`added`: kartın Tiger kayıt sırası.',
  })
  @IsOptional()
  @IsIn(ITEM_SORT_FIELDS)
  sort?: ItemSortField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}
