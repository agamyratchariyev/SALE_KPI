import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Equals, IsIn, IsOptional } from 'class-validator';

import { ITEM_IMAGE_TYPES, type ItemImageType } from '../item-rules.js';

export class CreateItemImageDto {
  @ApiProperty({ type: String, enum: ITEM_IMAGE_TYPES })
  @IsIn(ITEM_IMAGE_TYPES)
  type: ItemImageType;
}

export class UpdateItemImageDto {
  @ApiPropertyOptional({ type: String, enum: ITEM_IMAGE_TYPES })
  @IsOptional()
  @IsIn(ITEM_IMAGE_TYPES)
  type?: ItemImageType;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Yalnız `true`: bu fotoğraf ana fotoğraf olur. Ana işareti doğrudan kaldırılamaz.',
  })
  @IsOptional()
  @Equals(true)
  isMain?: boolean;
}
