import { ApiProperty } from '@nestjs/swagger';

import type { SocialPlatform } from './social-account-rules.js';

export class SocialAccountResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, enum: ['instagram', 'tiktok'] })
  platform: SocialPlatform;

  @ApiProperty({ type: String })
  displayName: string;

  @ApiProperty({ type: String, nullable: true })
  username: string | null;

  @ApiProperty({ type: String, nullable: true })
  profileUrl: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  responsibleEmployeeId: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'Sorumlu çalışanın adı soyadı.' })
  responsibleEmployeeName: string | null;

  @ApiProperty({ type: Boolean })
  isActive: boolean;

  @ApiProperty({ type: Date, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: Date, format: 'date-time' })
  updatedAt: Date;
}

export class SocialAccountListResponse {
  @ApiProperty({ type: () => SocialAccountResponse, isArray: true })
  items: SocialAccountResponse[];

  @ApiProperty({ type: Number, description: 'Filtreye uyan toplam kayıt sayısı.' })
  total: number;

  @ApiProperty({ type: Number })
  page: number;

  @ApiProperty({ type: Number })
  limit: number;
}
