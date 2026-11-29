import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, ValidateNested } from 'class-validator';

import { EMPLOYEE_ACCESS_MODULES, type EmployeeAccessModule } from '../employee-access-modules.js';
import { ModulePermissionResponse } from '../employee-access-response.js';

/** One module's flags in a PUT body. `read` may be omitted; any write flag implies it. */
export class ModuleAccessDto {
  @ApiProperty({ type: String, enum: EMPLOYEE_ACCESS_MODULES, description: 'Modül kodu.' })
  @IsIn(EMPLOYEE_ACCESS_MODULES as readonly string[])
  module: EmployeeAccessModule;

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  create: boolean;

  @ApiProperty({ type: Boolean, required: false })
  @IsBoolean()
  read?: boolean;

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  update: boolean;

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  delete: boolean;
}

/** PUT /employees/:id/accesses: the complete list. Modules left out lose their permissions. */
export class ReplaceEmployeeAccessesDto {
  @ApiProperty({ type: () => [ModuleAccessDto] })
  @IsArray()
  @ArrayMaxSize(EMPLOYEE_ACCESS_MODULES.length)
  @ValidateNested({ each: true })
  @Type(() => ModuleAccessDto)
  accesses: ModuleAccessDto[];
}

export class EmployeeAccessesResponse {
  @ApiProperty({ type: () => [ModulePermissionResponse] })
  accesses: ModulePermissionResponse[];
}
