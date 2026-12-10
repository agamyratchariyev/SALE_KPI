import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, type EntityManager, Repository } from 'typeorm';

import { AuditService, type AuditValues } from '../audit/audit.service.js';
import { SEARCH_COLLATION, andWhereEachSearchTerm } from '../common/sql-search.js';
import { EmployeeAccessesService } from '../employee-accesses/employee-accesses.service.js';
import { EmployeeEntity } from '../employees/entities/employee.entity.js';
import type { CreateSocialAccountDto } from './dto/create-social-account.dto.js';
import type { ListSocialAccountsQueryDto } from './dto/list-social-accounts-query.dto.js';
import type { UpdateSocialAccountDto } from './dto/update-social-account.dto.js';
import { SocialAccountEntity } from './entities/social-account.entity.js';
import {
  canSeeAllSocialAccounts,
  normalizeUsername,
  type SocialAccountViewer,
  sameEmployee,
} from './social-account-rules.js';
import { SocialAccountListResponse, type SocialAccountResponse } from './social-account-response.js';

const DEFAULT_PAGE_SIZE = 20;

const SORT_COLUMNS = {
  displayName: 'account.displayName',
  platform: 'account.platform',
  username: 'account.username',
  createdAt: 'account.createdAt',
} as const;

/**
 * Social media accounts (docs/SOCIAL_KPI.md, ADR-077). Viewers with `social_accounts` read and
 * `full_access` employees see every account; the others see only the accounts they are
 * responsible for. Writes go through AuditService (ADR-036). Delete deactivates the account:
 * its follower history stays, so nothing measured is lost.
 */
@Injectable()
export class SocialAccountsService {
  constructor(
    @InjectRepository(SocialAccountEntity)
    private readonly accountRepository: Repository<SocialAccountEntity>,
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EmployeeAccessesService) private readonly accesses: EmployeeAccessesService,
  ) {}

  async list(
    query: ListSocialAccountsQueryDto,
    viewer: SocialAccountViewer,
  ): Promise<SocialAccountListResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const seesAll = await this.seesAll(viewer);

    const builder = this.accountRepository.createQueryBuilder('account');

    if (!seesAll) {
      builder.andWhere('account.responsibleEmployeeId = :viewerId', { viewerId: viewer.id });
    }

    if (query.platform) {
      builder.andWhere('account.platform = :platform', { platform: query.platform });
    }

    if (query.responsibleEmployeeId) {
      builder.andWhere('account.responsibleEmployeeId = :responsibleEmployeeId', {
        responsibleEmployeeId: query.responsibleEmployeeId,
      });
    }

    if (query.isActive !== undefined) {
      builder.andWhere('account.isActive = :isActive', { isActive: query.isActive });
    }

    // Tiger-style varchar casts are not needed here: both columns are nvarchar.
    andWhereEachSearchTerm(builder, query.search, [
      (parameter) => `account.displayName COLLATE ${SEARCH_COLLATION} LIKE :${parameter}`,
      (parameter) => `account.username COLLATE ${SEARCH_COLLATION} LIKE :${parameter}`,
    ]);

    const direction = query.order === 'desc' ? 'DESC' : 'ASC';
    builder
      .orderBy(SORT_COLUMNS[query.sort ?? 'displayName'], direction)
      .addOrderBy('account.id', direction);

    const [accounts, total] = await builder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const names = await this.responsibleNames(accounts);

    return {
      items: accounts.map((account) => this.toResponse(account, names)),
      limit,
      page,
      total,
    };
  }

  async get(id: string, viewer: SocialAccountViewer): Promise<SocialAccountResponse> {
    const account = await this.accountRepository.findOne({ where: { id } });

    // Someone outside the scope gets the same answer as a missing account.
    if (!account || !(await this.canSee(account, viewer))) {
      throw new NotFoundException('Social account not found.');
    }

    return this.getFull(id);
  }

  async create(dto: CreateSocialAccountDto): Promise<SocialAccountResponse> {
    await this.assertEmployee(dto.responsibleEmployeeId);

    try {
      const id = await this.dataSource.transaction(async (manager) => {
        const saved = await this.audit.insert(manager, SocialAccountEntity, {
          platform: dto.platform,
          displayName: dto.displayName,
          username: normalizeUsername(dto.username),
          profileUrl: dto.profileUrl ?? null,
          responsibleEmployeeId: dto.responsibleEmployeeId ?? null,
          isActive: dto.isActive ?? true,
        });

        return saved.id;
      });

      return this.getFull(id);
    } catch (error: unknown) {
      this.rethrowWriteError(error);
    }
  }

  async update(id: string, dto: UpdateSocialAccountDto): Promise<SocialAccountResponse> {
    await this.assertEmployee(dto.responsibleEmployeeId);

    const patch: AuditValues<SocialAccountEntity> = {};
    if (dto.platform !== undefined) patch.platform = dto.platform;
    if (dto.displayName !== undefined) patch.displayName = dto.displayName;
    if (dto.username !== undefined) patch.username = normalizeUsername(dto.username);
    if (dto.profileUrl !== undefined) patch.profileUrl = dto.profileUrl;
    if (dto.responsibleEmployeeId !== undefined) patch.responsibleEmployeeId = dto.responsibleEmployeeId;
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;

    try {
      await this.dataSource.transaction(async (manager) => {
        await this.assertExists(manager, id);

        if (Object.keys(patch).length > 0) {
          await this.audit.update(manager, SocialAccountEntity, { id }, patch);
        }
      });

      return this.getFull(id);
    } catch (error: unknown) {
      this.rethrowWriteError(error);
    }
  }

  /** Deactivates the account. Its follower history stays; the account can be reactivated. */
  async deactivate(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await this.assertExists(manager, id);
      await this.audit.update(manager, SocialAccountEntity, { id }, { isActive: false });
    });
  }

  private async seesAll(viewer: SocialAccountViewer): Promise<boolean> {
    const permissions = await this.accesses.permissionsFor(viewer);

    return canSeeAllSocialAccounts(viewer, permissions);
  }

  private async canSee(account: SocialAccountEntity, viewer: SocialAccountViewer): Promise<boolean> {
    return (await this.seesAll(viewer)) || sameEmployee(account.responsibleEmployeeId, viewer.id);
  }

  private async getFull(id: string): Promise<SocialAccountResponse> {
    const account = await this.accountRepository.findOne({ where: { id } });

    if (!account) {
      throw new NotFoundException('Social account not found.');
    }

    const names = await this.responsibleNames([account]);

    return this.toResponse(account, names);
  }

  private async assertExists(manager: EntityManager, id: string): Promise<void> {
    const exists = await manager.getRepository(SocialAccountEntity).exists({ where: { id } });

    if (!exists) {
      throw new NotFoundException('Social account not found.');
    }
  }

  /** A responsible employee must exist; `null` means the account has none. */
  private async assertEmployee(employeeId: string | null | undefined): Promise<void> {
    if (!employeeId) {
      return;
    }

    const exists = await this.dataSource.getRepository(EmployeeEntity).exists({ where: { id: employeeId } });

    if (!exists) {
      throw new BadRequestException('Responsible employee does not exist.');
    }
  }

  private async responsibleNames(accounts: readonly SocialAccountEntity[]): Promise<Map<string, string>> {
    const ids = [...new Set(accounts.map((account) => account.responsibleEmployeeId).filter((id): id is string => id !== null))];
    const names = new Map<string, string>();

    if (ids.length === 0) {
      return names;
    }

    const employees = await this.dataSource.getRepository(EmployeeEntity).find({
      where: { id: In(ids) },
      select: { id: true, firstname: true, lastname: true },
    });

    for (const employee of employees) {
      names.set(employee.id.toLowerCase(), `${employee.firstname} ${employee.lastname}`.trim());
    }

    return names;
  }

  private toResponse(account: SocialAccountEntity, names: Map<string, string>): SocialAccountResponse {
    const responsibleId = account.responsibleEmployeeId;

    return {
      id: account.id,
      platform: account.platform,
      displayName: account.displayName,
      username: account.username,
      profileUrl: account.profileUrl,
      responsibleEmployeeId: responsibleId,
      responsibleEmployeeName: responsibleId ? (names.get(responsibleId.toLowerCase()) ?? null) : null,
      isActive: account.isActive,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    };
  }

  private rethrowWriteError(error: unknown): never {
    if (error instanceof ConflictException || error instanceof NotFoundException || error instanceof BadRequestException) {
      throw error;
    }

    const number = (error as { driverError?: { number?: number } }).driverError?.number;

    if (number === 2_601 || number === 2_627) {
      throw new ConflictException('This username is already registered on this platform.');
    }

    throw error;
  }
}
