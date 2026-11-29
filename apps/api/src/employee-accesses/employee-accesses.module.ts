import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import type Redis from 'ioredis';

import { REDIS_CLIENT } from '../redis/redis.module.js';
import {
  type EmployeeAccessCache,
  NoEmployeeAccessCache,
  RedisEmployeeAccessCache,
} from './employee-access-cache.js';
import { EmployeeAccessEntity } from './entities/employee-access.entity.js';
import { EMPLOYEE_ACCESS_CACHE, EmployeeAccessesService } from './employee-accesses.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([EmployeeAccessEntity])],
  providers: [
    EmployeeAccessesService,
    {
      provide: EMPLOYEE_ACCESS_CACHE,
      inject: [REDIS_CLIENT],
      useFactory: (client: Redis | null): EmployeeAccessCache =>
        client ? new RedisEmployeeAccessCache(client) : new NoEmployeeAccessCache(),
    },
  ],
  exports: [EmployeeAccessesService, TypeOrmModule],
})
export class EmployeeAccessesModule {}
