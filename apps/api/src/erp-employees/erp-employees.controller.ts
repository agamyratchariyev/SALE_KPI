import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { RequirePermission } from '../employee-accesses/require-permission.decorator.js';
import { ListErpEmployeesQueryDto } from './dto/list-erp-employees-query.dto.js';
import { ErpEmployeeOptionResponse } from './erp-employee-response.js';
import { ErpEmployeesService } from './erp-employees.service.js';

@ApiTags('erp-employees')
@ApiBearerAuth('access-token')
@Controller('erp-employees')
@UseGuards(AccessTokenGuard, PermissionsGuard)
export class ErpEmployeesController {
  constructor(
    @Inject(ErpEmployeesService) private readonly erpEmployeesService: ErpEmployeesService,
  ) {}

  @Get()
  @RequirePermission('employees', 'read')
  @ApiOperation({
    summary:
      '.env FIRM_NR değerine göre filtrelenmiş, aktif Logo Tiger satış personelini listeler.',
    description:
      'Employee formundaki aramalı ERP satış personeli seçim listesi için kullanılır. `search` verilirse personel kodunda ve adında büyük/küçük harf ve aksan duyarsız arar.',
  })
  @ApiOkResponse({ type: ErpEmployeeOptionResponse, isArray: true })
  list(@Query() query: ListErpEmployeesQueryDto): Promise<ErpEmployeeOptionResponse[]> {
    return this.erpEmployeesService.list(query);
  }
}
