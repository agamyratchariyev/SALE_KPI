import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { EmployeeAccessesModule } from '../employee-accesses/employee-accesses.module.js';
import { FilesModule } from '../files/files.module.js';
import { EmployeeAvatarFileReferenceHandler } from './employee-avatar-file-reference.handler.js';
import { EmployeesController } from './employees.controller.js';
import { EmployeeAccessesController } from '../employee-accesses/employee-accesses.controller.js';
import { EmployeesService } from './employees.service.js';
import { ErpEmployeeEntity } from '../erp-employees/entities/erp-employee.entity.js';
import { StoreEntity } from '../stores/entities/store.entity.js';
import { EmployeeEntity } from './entities/employee.entity.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([EmployeeEntity, ErpEmployeeEntity, StoreEntity]), AuthModule, EmployeeAccessesModule, FilesModule],
  controllers: [EmployeesController, EmployeeAccessesController],
  providers: [
    PermissionsGuard,EmployeeAvatarFileReferenceHandler, EmployeesService],
  exports: [TypeOrmModule],
})
export class EmployeesModule {}
