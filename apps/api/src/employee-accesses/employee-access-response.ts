import { ApiProperty } from '@nestjs/swagger';

import type { ModulePermission } from './employee-access-rules.js';
import type { EmployeeAccessModule } from './employee-access-modules.js';

/** One module's permissions in login and refresh responses (ADR-075). */
export class ModulePermissionResponse implements ModulePermission {
  @ApiProperty({ type: String, description: 'Modül kodu, ör. store_visitor_counts.' })
  module: EmployeeAccessModule;

  @ApiProperty({ type: Boolean })
  create: boolean;

  @ApiProperty({ type: Boolean, description: 'C, U veya D varsa true olur.' })
  read: boolean;

  @ApiProperty({ type: Boolean })
  update: boolean;

  @ApiProperty({ type: Boolean })
  delete: boolean;
}
