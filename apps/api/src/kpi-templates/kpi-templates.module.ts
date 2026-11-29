import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { ItemGroupEntity } from '../item-groups/entities/item-group.entity.js';
import { KpiAssignmentEntity } from '../kpi-assignments/entities/kpi-assignment.entity.js';
import { KpiDefinitionEntity } from '../kpi-definitions/entities/kpi-definition.entity.js';
import { StoreEntity } from '../stores/entities/store.entity.js';
import { KpiTemplateItemEntity } from './entities/kpi-template-item.entity.js';
import { KpiTemplateEntity } from './entities/kpi-template.entity.js';
import { KpiTemplatesController } from './kpi-templates.controller.js';
import { KpiTemplatesService } from './kpi-templates.service.js';
import { EmployeeAccessesModule } from '../employee-accesses/employee-accesses.module.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';

@Module({
  imports: [
    EmployeeAccessesModule,
    TypeOrmModule.forFeature([
      KpiTemplateEntity,
      KpiTemplateItemEntity,
      KpiDefinitionEntity,
      StoreEntity,
      ItemGroupEntity,
      KpiAssignmentEntity,
    ]),
    AuthModule,
  ],
  controllers: [KpiTemplatesController],
  providers: [
    PermissionsGuard,KpiTemplatesService],
})
export class KpiTemplatesModule {}
