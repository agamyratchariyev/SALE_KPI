import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { hasPermission } from './employee-access-rules.js';
import { EmployeeAccessesService } from './employee-accesses.service.js';
import {
  REQUIRED_PERMISSION_KEY,
  type RequiredPermission,
} from './require-permission.decorator.js';

/**
 * Checks the module permission declared with @RequirePermission (ADR-075). Runs after
 * AccessTokenGuard, which sets request.employee. `full_access` employees pass every check.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(EmployeeAccessesService) private readonly accesses: EmployeeAccessesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<RequiredPermission | undefined>(
      REQUIRED_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const permissions = await this.accesses.permissionsFor(request.employee);

    if (!hasPermission(permissions, required.module, required.action)) {
      throw new ForbiddenException(`Permission ${required.action} on ${required.module} is required.`);
    }

    return true;
  }
}
