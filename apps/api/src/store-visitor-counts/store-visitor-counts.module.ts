import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { KpiPeriodEntity } from '../kpi-periods/entities/kpi-period.entity.js';
import { StoreEntity } from '../stores/entities/store.entity.js';
import { StoreVisitorCountEntity } from './entities/store-visitor-count.entity.js';
import { StoreVisitorCountsController } from './store-visitor-counts.controller.js';
import { StoreVisitorCountsService } from './store-visitor-counts.service.js';
import { EmployeeAccessesModule } from '../employee-accesses/employee-accesses.module.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';

@Module({
  // Stores and periods are only read here: the store must exist, a closed month is frozen.
  imports: [
    TypeOrmModule.forFeature([StoreVisitorCountEntity, StoreEntity, KpiPeriodEntity]),
    AuthModule,
    EmployeeAccessesModule,
  ],
  controllers: [StoreVisitorCountsController],
  providers: [StoreVisitorCountsService, PermissionsGuard],
})
export class StoreVisitorCountsModule {}
