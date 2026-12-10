import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiCreatedResponse,
  ApiTags,
} from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/access-token.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { RequirePermission } from '../employee-accesses/require-permission.decorator.js';
import { CreateSocialAccountDto } from './dto/create-social-account.dto.js';
import { ListSocialAccountsQueryDto } from './dto/list-social-accounts-query.dto.js';
import { UpdateSocialAccountDto } from './dto/update-social-account.dto.js';
import { SocialAccountListResponse, SocialAccountResponse } from './social-account-response.js';
import { SocialAccountsService } from './social-accounts.service.js';

@ApiTags('social-accounts')
@ApiBearerAuth('access-token')
@Controller('social-accounts')
@UseGuards(AccessTokenGuard)
export class SocialAccountsController {
  constructor(@Inject(SocialAccountsService) private readonly accountsService: SocialAccountsService) {}

  @Get()
  @ApiOperation({
    summary: 'Sosyal medya hesaplarını sayfalanmış ve süzülmüş olarak listeler.',
    description:
      'Yalnızca `social_accounts` okuma yetkisi olanlar (ve tam yetkililer) tüm hesapları görür. Diğer çalışanlar yalnızca sorumlu oldukları hesapları görür. Sayfa boyutu varsayılan 20, azami 100.',
  })
  @ApiOkResponse({ type: SocialAccountListResponse })
  list(
    @Query() query: ListSocialAccountsQueryDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<SocialAccountListResponse> {
    return this.accountsService.list(query, request.employee);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Tek bir sosyal medya hesabını getirir.',
    description: 'Kapsam dışındaki bir hesap, yok sayılan bir hesap gibi `404` döner.',
  })
  @ApiOkResponse({ type: SocialAccountResponse })
  @ApiNotFoundResponse({ description: 'Hesap yok veya görüntüleme kapsamı dışında.' })
  get(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<SocialAccountResponse> {
    return this.accountsService.get(id, request.employee);
  }

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermission('social_accounts', 'create')
  @ApiOperation({ summary: 'Yeni sosyal medya hesabı ekler. `social_accounts` oluşturma yetkisi gerekir.' })
  @ApiCreatedResponse({ type: SocialAccountResponse })
  @ApiBadRequestResponse({ description: 'Sorumlu çalışan yok veya alanlar geçersiz.' })
  @ApiConflictResponse({ description: 'Bu platformda bu kullanıcı adı zaten kayıtlı.' })
  @ApiForbiddenResponse({ description: 'Oluşturma yetkisi yok.' })
  create(@Body() dto: CreateSocialAccountDto): Promise<SocialAccountResponse> {
    return this.accountsService.create(dto);
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission('social_accounts', 'update')
  @ApiOperation({
    summary: 'Hesabı günceller. Pasif hesabı `isActive: true` ile yeniden etkinleştirir. `social_accounts` güncelleme yetkisi gerekir.',
  })
  @ApiOkResponse({ type: SocialAccountResponse })
  @ApiBadRequestResponse({ description: 'Sorumlu çalışan yok veya alanlar geçersiz.' })
  @ApiConflictResponse({ description: 'Bu platformda bu kullanıcı adı zaten kayıtlı.' })
  @ApiForbiddenResponse({ description: 'Güncelleme yetkisi yok.' })
  @ApiNotFoundResponse({ description: 'Hesap bulunamadı.' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSocialAccountDto,
  ): Promise<SocialAccountResponse> {
    return this.accountsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission('social_accounts', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Hesabı pasifleştirir (silmez). Takipçi geçmişi korunur; `PATCH` ile yeniden etkinleştirilebilir. `social_accounts` silme yetkisi gerekir.',
  })
  @ApiNoContentResponse({ description: 'Hesap pasifleştirildi.' })
  @ApiForbiddenResponse({ description: 'Silme yetkisi yok.' })
  @ApiNotFoundResponse({ description: 'Hesap bulunamadı.' })
  async deactivate(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.accountsService.deactivate(id);
  }
}
