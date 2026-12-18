import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service.js';
import { EmployeePreferenceEntity } from './entities/employee-preference.entity.js';
import type { TableColumns, TableId } from './table-ids.js';

/** SQL Server's two duplicate key errors. */
const DUPLICATE_KEY = [2601, 2627];

@Injectable()
export class EmployeePreferencesService {
  private readonly logger = new Logger(EmployeePreferencesService.name);

  constructor(
    @InjectRepository(EmployeePreferenceEntity)
    private readonly preferences: Repository<EmployeePreferenceEntity>,
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /**
   * Empty when nothing was chosen; the client shows its defaults. A failed read is empty too: a
   * preference must never stop anybody from signing in.
   */
  async tableColumns(employeeId: string): Promise<TableColumns> {
    try {
      const row = await this.preferences.findOne({ where: { employeeId } });

      return parse(row?.tableColumns ?? null);
    } catch (error) {
      this.logger.warn(`Preferences could not be read: ${String(error)}`);
      return {};
    }
  }

  /** The last save of a table wins, whichever device it comes from; other tables are kept. */
  async saveColumns(employeeId: string, table: TableId, columns: string[]): Promise<void> {
    try {
      await this.write(employeeId, table, columns);
    } catch (error) {
      // Two devices saving for the first time at once: the row exists by now.
      const number = (error as { driverError?: { number?: number } }).driverError?.number;

      if (number === undefined || !DUPLICATE_KEY.includes(number)) {
        throw error;
      }

      await this.write(employeeId, table, columns);
    }
  }

  private async write(employeeId: string, table: TableId, columns: string[]): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      // Locked, so saves of two tables at once do not drop each other.
      const row = await manager.findOne(EmployeePreferenceEntity, {
        where: { employeeId },
        lock: { mode: 'pessimistic_write' },
      });
      const tableColumns = JSON.stringify({
        ...parse(row?.tableColumns ?? null),
        [table]: columns,
      });

      if (row) {
        await this.audit.update(
          manager,
          EmployeePreferenceEntity,
          { id: row.id },
          { tableColumns },
        );
      } else {
        await this.audit.insert(manager, EmployeePreferenceEntity, { employeeId, tableColumns });
      }
    });
  }
}

function parse(json: string | null): TableColumns {
  const value: unknown = json ? JSON.parse(json) : null;

  return value && typeof value === 'object' ? (value) : {};
}
