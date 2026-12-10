import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { RequirePermission } from '../employee-accesses/require-permission.decorator.js';
import { AuthService } from '../auth/auth.service.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { ExportStoreDashboardDto } from './dto/export-store-dashboard.dto.js';
import { StoreDashboardExportService } from './store-dashboard-export.service.js';
import { StoreDashboardQueryDto } from './dto/store-dashboard-query.dto.js';
import { StoreDashboardWeeklyQueryDto } from './dto/store-dashboard-weekly-query.dto.js';
import {
  StoreDashboardResponse,
  StoreDashboardWeeklyResponse,
} from './store-dashboard-response.js';
import { StoreDashboardService } from './store-dashboard.service.js';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@ApiTags('store-dashboard')
@ApiBearerAuth('access-token')
@Controller('store-dashboard')
@UseGuards(AccessTokenGuard, PermissionsGuard)
export class StoreDashboardController {
  constructor(
    @Inject(StoreDashboardService) private readonly storeDashboardService: StoreDashboardService,
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(StoreDashboardExportService) private readonly exportService: StoreDashboardExportService,
  ) {}

  @Get()
  @RequirePermission('store_dashboard', 'read')
  @ApiOperation({
    summary: "Mağaza KPI'larını (#1–#7, #16) iki takvim yılında ay ay karşılaştırır.",
    description:
      "Yalnız `full_access`. Seçilen yıl bir önceki yılla karşılaştırılır; artış iki yılda da değeri olan bitmiş aylardan hesaplanır, içinde bulunulan ay karşılaştırılmaz. Değerler `store_kpi_month_values` tablosundan okunur; tabloyu `STORE_DASHBOARD_REFRESH_INTERVAL_MINUTES` aralığıyla çalışan iş `dbo.kpi_month_values` ve `dbo.kpi_month_visitor_values`'tan doldurur, dönüşümü hesaplamanın kurallarıyla ölçer. İstek Tiger'dan hesap yapmaz (ADR-061, ADR-065).",
  })
  @ApiOkResponse({ type: StoreDashboardResponse })
  @ApiForbiddenResponse({ description: 'Oturum sahibinin `full_access` yetkisi yok.' })
  get(@Query() query: StoreDashboardQueryDto): Promise<StoreDashboardResponse> {
    return this.storeDashboardService.get(query);
  }

  @Get('weekly')
  @RequirePermission('store_dashboard', 'read')
  @ApiOperation({
    summary: "Mağaza KPI'larını (#1–#7, #16) son haftalarda hafta hafta karşılaştırır.",
    description:
      "Yalnız `full_access`. Haftalar pazartesi–pazardır ve yalnız analiz içindir; resmî KPI dönemi aydır. Seçilen sayıda bitmiş hafta ve içinde bulunulan hafta döner. Bitmiş her hafta bir önceki haftayla ve seçilen haftaların ortalamasıyla karşılaştırılır; içinde bulunulan hafta karşılaştırılmaz ve ortalamaya girmez. Değerler `store_kpi_week_values` tablosundan okunur; istek Tiger'dan hesap yapmaz (ADR-071).",
  })
  @ApiOkResponse({ type: StoreDashboardWeeklyResponse })
  @ApiForbiddenResponse({ description: 'Oturum sahibinin `full_access` yetkisi yok.' })
  getWeekly(@Query() query: StoreDashboardWeeklyQueryDto): Promise<StoreDashboardWeeklyResponse> {
    return this.storeDashboardService.getWeekly(query);
  }

  @Post('export')
  @RequirePermission('store_dashboard', 'read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Bir mağaza KPI\'ının aylık veya haftalık değerlerini Excel dosyası olarak indirir.',
    description:
      'Gövdede oturum sahibinin kendi şifresi istenir (ADR-053). Dosya, panodaki değerlerin aynısını taşır: aylık görünümde seçilen yıl ve bir önceki yıl, haftalık görünümde son haftalar; toplam ve her mağaza ayrı sayfada. Hesap yeniden yapılmaz, Tiger okunmaz.',
  })
  @ApiBody({ type: ExportStoreDashboardDto })
  @ApiProduces(XLSX_TYPE)
  @ApiOkResponse({ description: '.xlsx dosyası.', schema: { type: 'string', format: 'binary' } })
  @ApiNotFoundResponse({ description: 'KPI bulunamadı.' })
  @ApiForbiddenResponse({ description: 'Mağaza paneli okuma yetkisi yok.' })
  @ApiBadRequestResponse({ description: '`AUTH_PASSWORD_CONFIRMATION_FAILED`: şifre eşleşmedi.' })
  @ApiTooManyRequestsResponse({ description: '`AUTH_TOO_MANY_ATTEMPTS`: çok sayıda yanlış şifre.' })
  async export(
    @Body() dto: ExportStoreDashboardDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<StreamableFile> {
    await this.authService.confirmOwnPassword(request.employee.id, dto.password);

    const file = await this.exportService.export(dto, request.employee);

    return new StreamableFile(file.content, {
      type: XLSX_TYPE,
      disposition: `attachment; filename="${file.fileName}"`,
      length: file.content.length,
    });
  }
}
