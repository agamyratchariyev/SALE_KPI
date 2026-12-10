import { randomUUID } from 'node:crypto';
import { access, mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { encode } from 'blurhash';
import sharp from 'sharp';

import { getFileStorageRoot } from '../config/environment.js';
import type { FileEntity } from './entities/file.entity.js';
import { validateFileContent } from './file-content-validator.js';
import { watermarkFor } from './watermark.js';

const UNASSIGNED_FOLDER = '_unassigned';
const IMAGE_WIDTHS = {
  big: 1600,
  medium: 800,
  small: 320,
} as const;

/** Item photos (ADR-079): always square, with fixed variant sizes and prefixed names. */
const SQUARE_SIZES = { big: 1000, medium: 600, small: 150 } as const;

const STORED_FILE_NAME =
  /^(?:(?:ORG|BIG|MED|SML)_[0-9a-f-]{36}_[0-9a-f-]{36}|[0-9a-f-]+)\.webp$/i;

export interface StoredImageSet {
  fileName: string;
  bigImage: string;
  mediumImage: string;
  smallImage: string;
  blurhash: string;
  mimeType: 'image/webp';
}

@Injectable()
export class FileStorageService {
  private readonly root = getFileStorageRoot();

  async storeImage(buffer: Buffer, declaredMimeType: string): Promise<StoredImageSet> {
    validateFileContent(buffer, declaredMimeType);

    const stored: StoredImageSet = {
      fileName: `${randomUUID()}.webp`,
      bigImage: `${randomUUID()}.webp`,
      mediumImage: `${randomUUID()}.webp`,
      smallImage: `${randomUUID()}.webp`,
      blurhash: '',
      mimeType: 'image/webp',
    };
    const image = sharp(buffer, { failOn: 'error' }).rotate();
    const [original, big, medium, small, blurhash] = await Promise.all([
      image.clone().webp({ quality: 88 }).toBuffer(),
      this.resize(image, IMAGE_WIDTHS.big),
      this.resize(image, IMAGE_WIDTHS.medium),
      this.resize(image, IMAGE_WIDTHS.small),
      this.createBlurhash(image),
    ]);
    stored.blurhash = blurhash;
    await this.writeSet(stored, [original, big, medium, small]);

    return stored;
  }

  /**
   * Square WEBP files. The client crops; the centre crop here guarantees the ratio. The
   * original is the cropped square at its own resolution, and nothing is ever enlarged: a
   * copy that cannot reach its size is made as large as the photo allows, and copies of the
   * same size are one file under one name. The copies carry the watermark; the original
   * stays clean.
   */
  async storeSquareImage(buffer: Buffer, declaredMimeType: string): Promise<StoredImageSet> {
    validateFileContent(buffer, declaredMimeType);

    const image = sharp(buffer, { failOn: 'error' }).rotate();
    const { width = 0, height = 0 } = await image.metadata();
    const side = Math.min(width, height);
    const sizes = {
      big: Math.min(side, SQUARE_SIZES.big),
      medium: Math.min(side, SQUARE_SIZES.medium),
      small: Math.min(side, SQUARE_SIZES.small),
    };

    const name = (prefix: string) => `${prefix}_${randomUUID()}_${randomUUID()}.webp`;
    const square = (size: number) => image.clone().resize(size, size, { fit: 'cover' });
    const marked = (size: number, quality: number) =>
      square(size)
        .composite([watermarkFor(size)])
        .webp({ quality })
        .toBuffer();

    const smallImage = name('SML');
    const mediumImage = sizes.medium === sizes.small ? smallImage : name('MED');
    const bigImage = sizes.big === sizes.medium ? mediumImage : name('BIG');
    const stored: StoredImageSet = {
      fileName: name('ORG'),
      bigImage,
      mediumImage,
      smallImage,
      blurhash: '',
      mimeType: 'image/webp',
    };

    const small = marked(sizes.small, 75);
    const medium = mediumImage === smallImage ? small : marked(sizes.medium, 80);
    const big = bigImage === mediumImage ? medium : marked(sizes.big, 80);
    const [original, bigBuffer, mediumBuffer, smallBuffer, blurhash] = await Promise.all([
      square(side).webp({ quality: 85 }).toBuffer(),
      big,
      medium,
      small,
      this.createBlurhash(image),
    ]);
    stored.blurhash = blurhash;
    await this.writeSet(stored, [original, bigBuffer, mediumBuffer, smallBuffer]);

    return stored;
  }

  /** Writes the set's files into the unassigned folder, or none of them. */
  private async writeSet(
    stored: StoredImageSet,
    [original, big, medium, small]: [Buffer, Buffer, Buffer, Buffer],
  ): Promise<void> {
    const folder = this.resolveFolder(null);
    await mkdir(folder, { recursive: true });

    // Keyed by name: variants that share a file are written once.
    const writes = [
      ...new Map([
        [stored.fileName, original],
        [stored.bigImage, big],
        [stored.mediumImage, medium],
        [stored.smallImage, small],
      ]),
    ];

    try {
      await Promise.all(
        writes.map(([fileName, content]) =>
          writeFile(this.resolveFile(null, fileName), content, { flag: 'wx' }),
        ),
      );
    } catch (error: unknown) {
      await Promise.allSettled(writes.map(([fileName]) => this.deleteOne(fileName, null)));
      throw error;
    }
  }

  async move(file: FileEntity, nextSourceTable: string | null): Promise<void> {
    const names = this.getFileNames(file);
    const previousSourceTable = file.sourceTable;

    if (previousSourceTable === nextSourceTable) {
      return;
    }

    await mkdir(this.resolveFolder(nextSourceTable), { recursive: true });
    const moved: string[] = [];

    try {
      for (const name of names) {
        await rename(
          this.resolveFile(previousSourceTable, name),
          this.resolveFile(nextSourceTable, name),
        );
        moved.push(name);
      }
    } catch (error: unknown) {
      await Promise.allSettled(
        moved.map((name) =>
          rename(
            this.resolveFile(nextSourceTable, name),
            this.resolveFile(previousSourceTable, name),
          ),
        ),
      );
      throw error;
    }
  }

  async delete(file: FileEntity): Promise<void> {
    await Promise.all(
      this.getFileNames(file).map((name) => this.deleteOne(name, file.sourceTable)),
    );
  }

  async getReadablePath(fileName: string, sourceTable: string | null): Promise<string> {
    const filePath = this.resolveFile(sourceTable, fileName);

    try {
      await access(filePath);
    } catch (error: unknown) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new InternalServerErrorException(
          'The file metadata exists but its content is missing.',
        );
      }

      throw error;
    }

    return filePath;
  }

  private resize(image: sharp.Sharp, width: number): Promise<Buffer> {
    return image
      .clone()
      .resize({ width, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
  }

  private async createBlurhash(image: sharp.Sharp): Promise<string> {
    const { data, info } = await image
      .clone()
      .resize({ width: 32, height: 32, fit: 'inside', withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    return encode(new Uint8ClampedArray(data), info.width, info.height, 4, 3);
  }

  private getFileNames(file: FileEntity): string[] {
    const names = [file.fileName, file.bigImage, file.mediumImage, file.smallImage].filter(
      (value): value is string => typeof value === 'string',
    );

    // Variants may share a file; moving or deleting it twice would fail.
    return [...new Set(names)];
  }

  private async deleteOne(fileName: string, sourceTable: string | null): Promise<void> {
    try {
      await unlink(this.resolveFile(sourceTable, fileName));
    } catch (error: unknown) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        return;
      }

      throw error;
    }
  }

  private resolveFolder(sourceTable: string | null): string {
    const folder = sourceTable ?? UNASSIGNED_FOLDER;

    if (!/^[_a-z][a-z0-9_-]{0,127}$/.test(folder)) {
      throw new InternalServerErrorException('Invalid file storage folder.');
    }

    const folderPath = resolve(this.root, folder);

    if (!folderPath.startsWith(`${this.root}${sep}`)) {
      throw new InternalServerErrorException('Invalid file storage folder.');
    }

    return folderPath;
  }

  private resolveFile(sourceTable: string | null, fileName: string): string {
    if (!STORED_FILE_NAME.test(fileName)) {
      throw new InternalServerErrorException('Invalid stored file name.');
    }

    const folder = this.resolveFolder(sourceTable);
    const filePath = resolve(folder, fileName);

    if (!filePath.startsWith(`${folder}${sep}`)) {
      throw new InternalServerErrorException('Invalid stored file name.');
    }

    return filePath;
  }

  private isNodeError(error: unknown): error is NodeJS.ErrnoException {
    return error instanceof Error && 'code' in error;
  }
}
