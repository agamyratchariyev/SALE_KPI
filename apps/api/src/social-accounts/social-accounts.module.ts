import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { EmployeeAccessesModule } from '../employee-accesses/employee-accesses.module.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { EmployeeEntity } from '../employees/entities/employee.entity.js';
import { SocialAccountEntity } from './entities/social-account.entity.js';
import { SocialAccountsController } from './social-accounts.controller.js';
import { SocialAccountsService } from './social-accounts.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([SocialAccountEntity, EmployeeEntity]),
    AuthModule,
    EmployeeAccessesModule,
  ],
  controllers: [SocialAccountsController],
  providers: [PermissionsGuard, SocialAccountsService],
  exports: [SocialAccountsService],
})
export class SocialAccountsModule {}
