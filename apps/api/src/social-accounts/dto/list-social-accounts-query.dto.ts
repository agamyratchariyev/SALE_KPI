import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

import {
  SOCIAL_ACCOUNT_SORT_FIELDS,
  SOCIAL_PLATFORMS,
  type SocialAccountSortField,
  type SocialPlatform,
} from '../social-account-rules.js';

const toOptionalBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class ListSocialAccountsQueryDto {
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
    description:
      'Görünen ad ve kullanıcı adında arar. Birden çok kelime girilirse her kelime eşleşmelidir; büyük/küçük harf ve aksan duyarsızdır.',
    maxLength: 100,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: SOCIAL_PLATFORMS, description: 'Yalnız bu platformun hesapları.' })
  @IsOptional()
  @IsIn(SOCIAL_PLATFORMS)
  platform?: SocialPlatform;

  @ApiPropertyOptional({ type: String, format: 'uuid', description: 'Yalnız bu çalışanın sorumlu olduğu hesaplar.' })
  @IsOptional()
  @IsUUID()
  responsibleEmployeeId?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'true: yalnız aktif, false: yalnız pasif.' })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ enum: SOCIAL_ACCOUNT_SORT_FIELDS, default: 'displayName' })
  @IsOptional()
  @IsIn(SOCIAL_ACCOUNT_SORT_FIELDS)
  sort?: SocialAccountSortField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}
