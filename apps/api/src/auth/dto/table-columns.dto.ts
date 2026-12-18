import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, Matches } from 'class-validator';

export class SaveTableColumnsDto {
  @ApiProperty({
    type: String,
    isArray: true,
    maxItems: 60,
    description: 'Tabloda görünen sütunlar, gösterilecek sırayla.',
    example: ['photo', 'name', 'code', 'characteristic:1'],
  })
  @IsArray()
  @ArrayMaxSize(60)
  @ArrayUnique()
  @Matches(/^[A-Za-z0-9_]{1,60}(:\d{1,9})?$/, { each: true })
  columns: string[];
}
