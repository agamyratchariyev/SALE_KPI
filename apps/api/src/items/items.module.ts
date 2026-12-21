import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { EmployeeAccessesModule } from '../employee-accesses/employee-accesses.module.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { FilesModule } from '../files/files.module.js';
import { ItemBarcodeEntity } from './entities/item-barcode.entity.js';
import { ItemImageEntity } from './entities/item-image.entity.js';
import { ItemWarehouseStockEntity } from './entities/item-warehouse-stock.entity.js';
import { ItemEntity } from './entities/item.entity.js';
import { ItemImageFileReferenceHandler } from './item-image-file-reference.handler.js';
import { ItemPriceInterceptor } from './item-price.interceptor.js';
import { ItemsController } from './items.controller.js';
import { ItemsService } from './items.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ItemEntity,
      ItemBarcodeEntity,
      ItemWarehouseStockEntity,
      ItemImageEntity,
    ]),
    AuthModule,
    EmployeeAccessesModule,
    FilesModule,
  ],
  controllers: [ItemsController],
  providers: [PermissionsGuard, ItemPriceInterceptor, ItemImageFileReferenceHandler, ItemsService],
})
export class ItemsModule {}
