import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';

import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { getFileMaxUploadBytes } from '../config/environment.js';
import { PermissionsGuard } from '../employee-accesses/permissions.guard.js';
import { RequirePermission } from '../employee-accesses/require-permission.decorator.js';
import { BarcodeQueryDto } from './dto/barcode-query.dto.js';
import { CreateItemImageDto, UpdateItemImageDto } from './dto/item-image.dto.js';
import { ItemAttributesQueryDto, ListItemsQueryDto } from './dto/list-items-query.dto.js';
import {
  ItemAttributesResponse,
  ItemCharacteristicsResponse,
  ItemBarcodeLookupResponse,
  ItemDetailResponse,
  ItemListResponse,
  ItemStocksResponse,
} from './item-response.js';
import { ItemPriceInterceptor } from './item-price.interceptor.js';
import { ITEM_IMAGE_TYPES } from './item-rules.js';
import { ItemsService } from './items.service.js';

function photoUpload() {
  return FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { files: 1, fileSize: getFileMaxUploadBytes() },
  });
}

function requireFile(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file) {
    throw new BadRequestException('A multipart file field named "file" is required.');
  }

  return file;
}

@ApiTags('items')
@ApiBearerAuth('access-token')
@Controller('items')
@UseGuards(AccessTokenGuard)
@UseInterceptors(ItemPriceInterceptor)
export class ItemsController {
  constructor(@Inject(ItemsService) private readonly itemsService: ItemsService) {}

  @Get()
  @ApiOperation({ summary: 'Tiger malzeme kartlarını toplam stokla listeler (her oturum sahibi).' })
  @ApiOkResponse({ type: ItemListResponse })
  list(@Query() query: ListItemsQueryDto): Promise<ItemListResponse> {
    return this.itemsService.list(query);
  }

  // Declared before ':itemRef', like "barcode" below.
  @Get('characteristics')
  @ApiOperation({ summary: 'Kartlara atanmış Logo özellikleri ve kullanılan değerleri.' })
  @ApiOkResponse({ type: ItemCharacteristicsResponse })
  characteristics(@Query() query: ItemAttributesQueryDto): Promise<ItemCharacteristicsResponse> {
    return this.itemsService.characteristics(query);
  }

  @Get('attributes')
  @ApiOperation({ summary: 'Kartlarda kullanılan özel kod değerleri (süzgeç seçenekleri).' })
  @ApiOkResponse({ type: ItemAttributesResponse })
  attributes(@Query() query: ItemAttributesQueryDto): Promise<ItemAttributesResponse> {
    return this.itemsService.attributes(query);
  }

  // Declared before ':itemRef', which would otherwise take "barcode" for a reference.
  @Get('barcode')
  @ApiOperation({ summary: 'Barkodun tamamıyla malzeme bulur (barkod okuyucu).' })
  @ApiOkResponse({ type: ItemBarcodeLookupResponse })
  findByBarcode(@Query() query: BarcodeQueryDto): Promise<ItemBarcodeLookupResponse> {
    return this.itemsService.findByBarcode(query.code);
  }

  @Get(':itemRef')
  @ApiOperation({ summary: 'Tek malzeme kartı ve fotoğrafları.' })
  @ApiParam({ name: 'itemRef', type: Number })
  @ApiOkResponse({ type: ItemDetailResponse })
  @ApiNotFoundResponse({ description: 'Malzeme yok.' })
  get(@Param('itemRef', ParseIntPipe) itemRef: number): Promise<ItemDetailResponse> {
    return this.itemsService.get(itemRef);
  }

  @Get(':itemRef/stocks')
  @ApiOperation({ summary: 'Malzemenin tüm depolardaki stoğu.' })
  @ApiParam({ name: 'itemRef', type: Number })
  @ApiOkResponse({ type: ItemStocksResponse })
  @ApiNotFoundResponse({ description: 'Malzeme yok.' })
  stocks(@Param('itemRef', ParseIntPipe) itemRef: number): Promise<ItemStocksResponse> {
    return this.itemsService.stocks(itemRef);
  }

  @Post(':itemRef/images')
  @UseGuards(PermissionsGuard)
  @RequirePermission('item_images', 'update')
  @UseInterceptors(photoUpload())
  @ApiOperation({
    summary: 'Fotoğraf ekler (en fazla 5). Kare kırpılır; küçük fotoğraf büyütülmez.',
  })
  @ApiParam({ name: 'itemRef', type: Number })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string', enum: [...ITEM_IMAGE_TYPES] },
      },
      required: ['file', 'type'],
    },
  })
  @ApiCreatedResponse({ type: ItemDetailResponse })
  @ApiBadRequestResponse({ description: 'Dosya geçersiz veya çok küçük.' })
  @ApiConflictResponse({ description: 'Malzemede zaten 5 fotoğraf var.' })
  @ApiForbiddenResponse({ description: '`item_images` güncelleme yetkisi yok.' })
  addImage(
    @Param('itemRef', ParseIntPipe) itemRef: number,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: CreateItemImageDto,
  ): Promise<ItemDetailResponse> {
    return this.itemsService.addImage(itemRef, requireFile(file), dto.type);
  }

  @Put(':itemRef/images/:imageId/file')
  @UseGuards(PermissionsGuard)
  @RequirePermission('item_images', 'update')
  @UseInterceptors(photoUpload())
  @ApiOperation({ summary: 'Fotoğrafın görselini değiştirir; tipi ve ana işareti kalır.' })
  @ApiParam({ name: 'itemRef', type: Number })
  @ApiParam({ name: 'imageId', format: 'uuid' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkResponse({ type: ItemDetailResponse })
  @ApiBadRequestResponse({ description: 'Dosya geçersiz veya çok küçük.' })
  @ApiForbiddenResponse({ description: '`item_images` güncelleme yetkisi yok.' })
  @ApiNotFoundResponse({ description: 'Fotoğraf yok.' })
  replaceImageFile(
    @Param('itemRef', ParseIntPipe) itemRef: number,
    @Param('imageId', new ParseUUIDPipe()) imageId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<ItemDetailResponse> {
    return this.itemsService.replaceImageFile(itemRef, imageId, requireFile(file));
  }

  @Patch(':itemRef/images/:imageId')
  @UseGuards(PermissionsGuard)
  @RequirePermission('item_images', 'update')
  @ApiOperation({ summary: 'Fotoğraf tipini değiştirir veya ana fotoğraf yapar.' })
  @ApiParam({ name: 'itemRef', type: Number })
  @ApiParam({ name: 'imageId', format: 'uuid' })
  @ApiOkResponse({ type: ItemDetailResponse })
  @ApiForbiddenResponse({ description: '`item_images` güncelleme yetkisi yok.' })
  @ApiNotFoundResponse({ description: 'Fotoğraf yok.' })
  updateImage(
    @Param('itemRef', ParseIntPipe) itemRef: number,
    @Param('imageId', new ParseUUIDPipe()) imageId: string,
    @Body() dto: UpdateItemImageDto,
  ): Promise<ItemDetailResponse> {
    return this.itemsService.updateImage(itemRef, imageId, dto);
  }

  @Delete(':itemRef/images/:imageId')
  @UseGuards(PermissionsGuard)
  @RequirePermission('item_images', 'update')
  @ApiOperation({ summary: 'Fotoğrafı siler; ana fotoğrafsa en eski kalan ana olur.' })
  @ApiParam({ name: 'itemRef', type: Number })
  @ApiParam({ name: 'imageId', format: 'uuid' })
  @ApiOkResponse({ type: ItemDetailResponse })
  @ApiForbiddenResponse({ description: '`item_images` güncelleme yetkisi yok.' })
  @ApiNotFoundResponse({ description: 'Fotoğraf yok.' })
  removeImage(
    @Param('itemRef', ParseIntPipe) itemRef: number,
    @Param('imageId', new ParseUUIDPipe()) imageId: string,
  ): Promise<ItemDetailResponse> {
    return this.itemsService.removeImage(itemRef, imageId);
  }
}
