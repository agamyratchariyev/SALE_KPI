import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { mergeMap, type Observable } from 'rxjs';

import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { EmployeeAccessesService } from '../employee-accesses/employee-accesses.service.js';
import { hasPermission } from '../employee-accesses/employee-access-rules.js';
import type { ItemResponse } from './item-response.js';

/**
 * Takes the price out of every item answer for those without `item_prices`: one place, so an
 * endpoint added later cannot forget it.
 */
@Injectable()
export class ItemPriceInterceptor implements NestInterceptor {
  constructor(
    @Inject(EmployeeAccessesService) private readonly accesses: EmployeeAccessesService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { employee } = context.switchToHttp().getRequest<AuthenticatedRequest>();

    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        const permissions = await this.accesses.permissionsFor(employee);

        return hasPermission(permissions, 'item_prices', 'read') ? body : withoutPrices(body);
      }),
    );
  }
}

/** A card, or a list of them under `items`. */
export function withoutPrices(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body;

  const hide = (item: ItemResponse) => ('price' in item ? { ...item, price: null } : item);
  const { items } = body as { items?: ItemResponse[] };

  return items ? { ...body, items: items.map(hide) } : hide(body as ItemResponse);
}
