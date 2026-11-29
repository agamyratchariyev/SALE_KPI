import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { FullAccessGuard } from '../auth/full-access.guard.js';
import { EmployeeAccessesResponse, ReplaceEmployeeAccessesDto } from './dto/employee-access.dto.js';
import { EmployeeAccessesService } from './employee-accesses.service.js';

/**
 * Module permissions of one employee (ADR-075). Only full access employees read and change
 * them; the employee's own list is part of GET /auth/me and the login response.
 */
@ApiTags('employees')
@ApiBearerAuth('access-token')
@Controller('employees/:id/accesses')
@UseGuards(AccessTokenGuard, FullAccessGuard)
export class EmployeeAccessesController {
  constructor(@Inject(EmployeeAccessesService) private readonly accesses: EmployeeAccessesService) {}

  @Get()
  @ApiOperation({ summary: 'Çalışanın modül yetkilerini döner (yalnız full_access).' })
  @ApiOkResponse({ type: EmployeeAccessesResponse })
  async list(@Param('id', new ParseUUIDPipe()) id: string): Promise<EmployeeAccessesResponse> {
    return { accesses: await this.accesses.listForEmployee(id) };
  }

  @Put()
  @ApiOperation({
    summary: 'Çalışanın modül yetkilerini tamamen değiştirir (yalnız full_access).',
    description:
      'Gönderilmeyen modüllerin yetkisi kalkar. Yazma yetkisi verilen modülde okuma otomatik açılır. Değişiklik kayıt izine yazılır ve çalışanın yetki önbelleği silinir (ADR-076).',
  })
  @ApiOkResponse({ type: EmployeeAccessesResponse })
  async replace(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceEmployeeAccessesDto,
  ): Promise<EmployeeAccessesResponse> {
    return { accesses: await this.accesses.replaceForEmployee(id, dto.accesses) };
  }
}
