import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { EmployeePreferencesService } from '../employee-preferences/employee-preferences.service.js';
import { EmployeePreferenceEntity } from '../employee-preferences/entities/employee-preference.entity.js';
import { EmployeeAccessesModule } from '../employee-accesses/employee-accesses.module.js';
import { DeviceSessionEntity } from '../device-sessions/entities/device-session.entity.js';
import { EmployeeEntity } from '../employees/entities/employee.entity.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { FullAccessGuard } from './full-access.guard.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([EmployeeEntity, DeviceSessionEntity, EmployeePreferenceEntity]),
    EmployeeAccessesModule,
  ],
  controllers: [AuthController],
  providers: [
    AccessTokenGuard,
    AuthService,
    EmployeePreferencesService,
    FullAccessGuard,
    PasswordService,
    TokenService,
  ],
  exports: [AccessTokenGuard, AuthService, FullAccessGuard, PasswordService, TokenService],
})
export class AuthModule {}
