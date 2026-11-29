import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { ErpEmployeeEntity } from './entities/erp-employee.entity.js';
import { ErpEmployeesController } from './erp-employees.controller.js';
import { ErpEmployeesService } from './erp-employees.service.js';
import { EmployeeAccessesModule } from '../employee-accesses/employee-accesses.module.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';

@Module({
  imports: [
    EmployeeAccessesModule,TypeOrmModule.forFeature([ErpEmployeeEntity]), AuthModule],
  controllers: [ErpEmployeesController],
  providers: [
    PermissionsGuard,ErpEmployeesService],
})
export class ErpEmployeesModule {}
