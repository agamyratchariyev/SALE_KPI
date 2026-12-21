import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service.js';
import { EmployeeEntity } from '../employees/entities/employee.entity.js';
import type { ModuleAccessDto } from './dto/employee-access.dto.js';
import type { EmployeeAccessCache } from './employee-access-cache.js';
import { DEFAULT_GRANTED_MODULES, moduleAllows } from './employee-access-modules.js';
import { EmployeeAccessEntity } from './entities/employee-access.entity.js';
import {
  fullAccessPermissions,
  type ModulePermission,
  toModulePermission,
} from './employee-access-rules.js';

export const EMPLOYEE_ACCESS_CACHE = Symbol('EMPLOYEE_ACCESS_CACHE');

interface AccessFlags {
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

/**
 * Permissions of employees (ADR-075, ADR-076). The database keeps them durably; Redis keeps one
 * list per employee. Requests read the cache and fall back to the database; login and refresh
 * always load from the database and write it back; a change to an employee's rows deletes that
 * employee's cache entry.
 */
@Injectable()
export class EmployeeAccessesService {
  private readonly logger = new Logger(EmployeeAccessesService.name);

  constructor(
    @InjectRepository(EmployeeAccessEntity)
    private readonly accessRepository: Repository<EmployeeAccessEntity>,
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EMPLOYEE_ACCESS_CACHE) private readonly cache: EmployeeAccessCache,
  ) {}

  /** Every request: the cached list, or the database's list written to the cache. */
  async permissionsFor(employee: { id: string; fullAccess: boolean }): Promise<ModulePermission[]> {
    if (employee.fullAccess) {
      return fullAccessPermissions();
    }

    const cached = await this.readCache(employee.id);

    return cached ?? this.loadAndStore(employee.id);
  }

  /** Login and refresh: the list is read from the database and written to the cache again. */
  async refreshPermissions(employee: {
    id: string;
    fullAccess: boolean;
  }): Promise<ModulePermission[]> {
    if (employee.fullAccess) {
      return fullAccessPermissions();
    }

    return this.loadAndStore(employee.id);
  }

  /** The stored rows of one employee, read from the database (for the accesses screen). */
  async listForEmployee(employeeId: string): Promise<ModulePermission[]> {
    const rows = await this.accessRepository.find({ where: { employeeId } });

    const granted = DEFAULT_GRANTED_MODULES.filter(
      (module) => !rows.some((row) => row.module === module),
    ).map((module) => ({ module, create: false, read: true, update: false, delete: false }));

    return rows
      .map((row) => toModulePermission(row.module, row))
      .concat(granted)
      .sort((a, b) => a.module.localeCompare(b.module));
  }

  /**
   * Replaces the employee's permissions with the given list. Modules not in the list lose their
   * row, modules with no write flag and no read flag get none. Every change is audited; the
   * cache entry is deleted after the transaction commits.
   */
  async replaceForEmployee(
    employeeId: string,
    entries: ModuleAccessDto[],
  ): Promise<ModulePermission[]> {
    const desired = new Map<string, AccessFlags>();

    for (const entry of entries) {
      if (desired.has(entry.module)) {
        throw new BadRequestException(`Module ${entry.module} is listed more than once.`);
      }

      for (const action of ['create', 'update', 'delete'] as const) {
        if (entry[action] && !moduleAllows(entry.module, action)) {
          throw new BadRequestException(`Module ${entry.module} does not support ${action}.`);
        }
      }

      const flags = normalizeFlags(entry);
      if (flags.canCreate || flags.canRead || flags.canUpdate || flags.canDelete) {
        desired.set(entry.module, flags);
      }
    }

    // Turned around for these: keeping them is no row, taking them away is a row of zeros.
    for (const module of DEFAULT_GRANTED_MODULES) {
      if (desired.has(module)) {
        desired.delete(module);
      } else {
        desired.set(module, {
          canCreate: false,
          canRead: false,
          canUpdate: false,
          canDelete: false,
        });
      }
    }

    await this.dataSource.transaction(async (manager) => {
      const employeeExists = await manager
        .getRepository(EmployeeEntity)
        .exists({ where: { id: employeeId } });

      if (!employeeExists) {
        throw new NotFoundException('Employee not found.');
      }

      const existing = await manager
        .getRepository(EmployeeAccessEntity)
        .find({ where: { employeeId } });
      const existingByModule = new Map(existing.map((row) => [row.module, row]));

      for (const row of existing) {
        if (!desired.has(row.module)) {
          await this.audit.delete(manager, EmployeeAccessEntity, { id: row.id });
        }
      }

      for (const [module, flags] of desired) {
        const row = existingByModule.get(module as EmployeeAccessEntity['module']);

        if (!row) {
          await this.audit.insert(manager, EmployeeAccessEntity, {
            employeeId,
            module: module as EmployeeAccessEntity['module'],
            ...flags,
          });
        } else if (hasChanged(row, flags)) {
          await this.audit.update(manager, EmployeeAccessEntity, { id: row.id }, flags);
        }
      }
    });

    await this.invalidate(employeeId);

    return this.listForEmployee(employeeId);
  }

  /** Deletes the cached list of one employee after its rows changed and the transaction committed. */
  async invalidate(employeeId: string): Promise<void> {
    try {
      await this.cache.delete(employeeId);
    } catch (error: unknown) {
      this.logger.warn(`Could not clear the access cache: ${String(error)}`);
    }
  }

  private async readCache(employeeId: string): Promise<ModulePermission[] | null> {
    try {
      const raw = await this.cache.get(employeeId);

      return raw === null ? null : (JSON.parse(raw) as ModulePermission[]);
    } catch (error: unknown) {
      this.logger.warn(`Access cache read failed, using the database: ${String(error)}`);
      return null;
    }
  }

  private async loadAndStore(employeeId: string): Promise<ModulePermission[]> {
    const permissions = await this.listForEmployee(employeeId);

    try {
      await this.cache.set(employeeId, JSON.stringify(permissions));
    } catch (error: unknown) {
      this.logger.warn(`Access cache write failed: ${String(error)}`);
    }

    return permissions;
  }
}

/** Any write flag implies read, so the stored row always says so. */
function normalizeFlags(entry: ModuleAccessDto): AccessFlags {
  const write = entry.create || entry.update || entry.delete;

  return {
    canCreate: entry.create,
    canRead: write || entry.read === true,
    canUpdate: entry.update,
    canDelete: entry.delete,
  };
}

function hasChanged(row: AccessFlags, flags: AccessFlags): boolean {
  return (
    row.canCreate !== flags.canCreate ||
    row.canRead !== flags.canRead ||
    row.canUpdate !== flags.canUpdate ||
    row.canDelete !== flags.canDelete
  );
}
