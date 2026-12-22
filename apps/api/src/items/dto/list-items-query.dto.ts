import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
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

/** A repeated query parameter; a single value arrives as a plain string. */
const toValueList = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? [value] : value;

/** The values of one special code; a card needs to carry any one of them. */
function AttributeFilter(field: string): PropertyDecorator {
  const decorators = [
    ApiPropertyOptional({
      type: String,
      isArray: true,
      maxItems: 50,
      description: `Yalnız \`${field}\` değeri bunlardan biri olan kartlar (parametre tekrarlanır).`,
    }),
    IsOptional(),
    Transform(toValueList),
    IsArray(),
    ArrayMaxSize(50),
    IsString({ each: true }),
    MaxLength(25, { each: true }),
  ];

  return (target, key) => decorators.forEach((decorate) => decorate(target, key));
}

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
    description:
      'Yalnız bu malzeme grupları (`GET /item-groups` kodları), virgülle ayrılmış; en az biri eşleşen kart gelir. En fazla 50 grup.',
    example: 'TUFLI,ELBISE',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? [
          ...new Set(
            value
              .split(',')
              .map((code) => code.trim())
              .filter(Boolean),
          ),
        ]
      : value,
  )
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(25, { each: true })
  groupCodes?: string[];

  @AttributeFilter('specode')
  specode?: string[];

  @AttributeFilter('specode2')
  specode2?: string[];

  @AttributeFilter('specode3')
  specode3?: string[];

  @AttributeFilter('specode4')
  specode4?: string[];

  @AttributeFilter('specode5')
  specode5?: string[];

  @ApiPropertyOptional({
    type: String,
    isArray: true,
    maxItems: 100,
    description: 'Yalnız bu markalar (`markRef`, parametre tekrarlanır); 0 = markası boş kartlar.',
  })
  @IsOptional()
  @Transform(toValueList)
  @IsArray()
  @ArrayMaxSize(100)
  @Matches(/^\d{1,9}$/, { each: true })
  marks?: string[];

  @ApiPropertyOptional({
    type: String,
    isArray: true,
    maxItems: 100,
    description:
      'Logo özelliği süzgeci, `özellikRef:değerRef` (parametre tekrarlanır); `değerRef` 0 = o özelliği boş kartlar.',
    example: ['1:7', '2:0'],
  })
  @IsOptional()
  @Transform(toValueList)
  @IsArray()
  @ArrayMaxSize(100)
  @Matches(/^\d{1,9}:\d{1,9}$/, { each: true })
  characteristics?: string[];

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

/** Narrows the offered values to the groups ticked in the list. */
export class ItemAttributesQueryDto {
  @ApiPropertyOptional({
    type: String,
    description:
      'Yalnız bu malzeme grupları (`GET /item-groups` kodları), virgülle ayrılmış; en az biri eşleşen kart gelir. En fazla 50 grup.',
    example: 'TUFLI,ELBISE',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? [
          ...new Set(
            value
              .split(',')
              .map((code) => code.trim())
              .filter(Boolean),
          ),
        ]
      : value,
  )
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(25, { each: true })
  groupCodes?: string[];
}
