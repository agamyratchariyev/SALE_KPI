import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Length,
  MaxLength,
} from 'class-validator';

import { SOCIAL_PLATFORMS, type SocialPlatform } from '../social-account-rules.js';

const trimmed = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class CreateSocialAccountDto {
  @ApiProperty({ enum: SOCIAL_PLATFORMS, description: 'Platform: instagram veya tiktok.' })
  @IsIn(SOCIAL_PLATFORMS)
  platform: SocialPlatform;

  @ApiProperty({ type: String, minLength: 1, maxLength: 100, description: 'Hesabın görünen adı.' })
  @Transform(trimmed)
  @IsString()
  @Length(1, 100)
  displayName: string;

  @ApiPropertyOptional({
    type: String,
    maxLength: 100,
    nullable: true,
    description: 'Platformdaki kullanıcı adı. Başındaki "@" kaldırılır. Aynı platformda tekrar edemez.',
  })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  username?: string | null;

  @ApiPropertyOptional({ type: String, maxLength: 500, nullable: true, description: 'Hesabın bağlantısı (https://…).' })
  @IsOptional()
  @Transform(trimmed)
  @IsUrl({ require_protocol: true, protocols: ['https'] })
  @MaxLength(500)
  profileUrl?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Hesabın sorumlu çalışanı. Boş bırakılırsa hesap sahipsiz kalır.',
  })
  @IsOptional()
  @IsUUID()
  responsibleEmployeeId?: string | null;

  @ApiPropertyOptional({ type: Boolean, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
