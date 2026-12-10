import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { ConfirmPasswordDto } from '../../auth/dto/confirm-password.dto.js';
import { TEMPLATE_LANGUAGES, type TemplateLanguage } from '../../store-visitor-counts/visitor-count-template.js';

export const STORE_DASHBOARD_EXPORT_VIEWS = ['monthly', 'weekly'] as const;
export type StoreDashboardExportView = (typeof STORE_DASHBOARD_EXPORT_VIEWS)[number];

/** Downloading a store KPI as Excel asks for the person's own password (ADR-053, ADR-059). */
export class ExportStoreDashboardDto extends ConfirmPasswordDto {
  @ApiProperty({ type: String, maxLength: 32, example: 'STORE_SALES', description: 'KPI kodu (`GET /store-dashboard` `kpis[].code`).' })
  @IsString()
  @MaxLength(32)
  code: string;

  @ApiProperty({ type: String, enum: STORE_DASHBOARD_EXPORT_VIEWS, description: '`monthly` seçilen yılın ayları, `weekly` son haftalar.' })
  @IsIn(STORE_DASHBOARD_EXPORT_VIEWS)
  view: StoreDashboardExportView;

  @ApiPropertyOptional({ type: Number, example: 2026, description: 'Aylık görünümde yıl; verilmezse içinde bulunulan yıl.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ type: Number, example: 12, description: 'Haftalık görünümde gösterilen hafta sayısı.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(52)
  weeks?: number;

  @ApiPropertyOptional({ type: String, enum: ['TMT', 'USD'], default: 'TMT', description: 'Para birimli KPI için; diğerlerinde yok sayılır.' })
  @IsOptional()
  @IsIn(['TMT', 'USD'])
  currency?: 'TMT' | 'USD';

  @ApiPropertyOptional({ type: String, enum: TEMPLATE_LANGUAGES, default: 'tr', description: 'Dosyanın dili.' })
  @IsOptional()
  @IsIn(TEMPLATE_LANGUAGES)
  lang?: TemplateLanguage;
}
