import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import sharp from 'sharp';

import { FileEntity } from './entities/file.entity.js';
import { FileStorageService } from './file-storage.service.js';

void test('creates independent WEBP variants without changing aspect ratio', async () => {
  const temporaryRoot = await mkdtemp(join(tmpdir(), 'retail-kpi-files-'));
  const previousRoot = process.env.FILE_STORAGE_ROOT;
  process.env.FILE_STORAGE_ROOT = temporaryRoot;

  try {
    const storage = new FileStorageService();
    const input = await sharp({
      create: {
        width: 1200,
        height: 600,
        channels: 3,
        background: '#336699',
      },
    })
      .png()
      .toBuffer();
    const stored = await storage.storeImage(input, 'image/png');
    const names = [stored.fileName, stored.bigImage, stored.mediumImage, stored.smallImage];

    assert.equal(new Set(names).size, 4);
    assert.equal(
      names.every((name) => name.endsWith('.webp')),
      true,
    );
    assert.notEqual(stored.blurhash, '');

    const originalMetadata = await sharp(
      await storage.getReadablePath(stored.fileName, null),
    ).metadata();
    const mediumMetadata = await sharp(
      await storage.getReadablePath(stored.mediumImage, null),
    ).metadata();
    const smallMetadata = await sharp(
      await storage.getReadablePath(stored.smallImage, null),
    ).metadata();

    assert.equal(originalMetadata.format, 'webp');
    assert.deepEqual([originalMetadata.width, originalMetadata.height], [1200, 600]);
    assert.deepEqual([mediumMetadata.width, mediumMetadata.height], [800, 400]);
    assert.deepEqual([smallMetadata.width, smallMetadata.height], [320, 160]);

    const file = Object.assign(new FileEntity(), {
      fileName: stored.fileName,
      bigImage: stored.bigImage,
      mediumImage: stored.mediumImage,
      smallImage: stored.smallImage,
    });
    file.sourceTable = null;
    await storage.move(file, 'employees');
    file.sourceTable = 'employees';
    await storage.getReadablePath(file.smallImage, file.sourceTable);
    await storage.delete(file);
  } finally {
    if (previousRoot === undefined) {
      delete process.env.FILE_STORAGE_ROOT;
    } else {
      process.env.FILE_STORAGE_ROOT = previousRoot;
    }

    await rm(temporaryRoot, { recursive: true, force: true });
  }
});

void test('creates four square item photo files with prefixed names', async () => {
  const temporaryRoot = await mkdtemp(join(tmpdir(), 'retail-kpi-files-'));
  const previousRoot = process.env.FILE_STORAGE_ROOT;
  process.env.FILE_STORAGE_ROOT = temporaryRoot;

  try {
    const storage = new FileStorageService();
    const photo = (width: number, height: number) =>
      sharp({ create: { width, height, channels: 3, background: '#336699' } })
        .png()
        .toBuffer();
    const stored = await storage.storeSquareImage(await photo(1600, 1200), 'image/png');
    const expected = [
      [stored.fileName, 'ORG', 1200],
      [stored.bigImage, 'BIG', 1000],
      [stored.mediumImage, 'MED', 600],
      [stored.smallImage, 'SML', 150],
    ] as const;

    for (const [fileName, prefix, side] of expected) {
      assert.match(fileName, new RegExp(`^${prefix}_[0-9a-f-]{36}_[0-9a-f-]{36}\\.webp$`));
      const metadata = await sharp(await storage.getReadablePath(fileName, null)).metadata();
      assert.deepEqual([metadata.format, metadata.width, metadata.height], ['webp', side, side]);

      // The source is one flat colour, so any variation near the bottom is the watermark.
      const strip = await sharp(await storage.getReadablePath(fileName, null))
        .extract({ left: 0, top: Math.round(side * 0.84), width: side, height: Math.round(side * 0.14) })
        .raw()
        .toBuffer();
      const isFlat = strip.every((value, index) => Math.abs(value - strip[index % 3]!) <= 3);
      assert.equal(isFlat, prefix === 'ORG', `${prefix} watermark`);
    }

    const sides = async (fileNames: string[]) =>
      Promise.all(
        fileNames.map(
          async (fileName) =>
            (await sharp(await storage.getReadablePath(fileName, null)).metadata()).width,
        ),
      );

    // Between the medium and big sizes: a smaller big copy of its own.
    const mid = await storage.storeSquareImage(await photo(900, 700), 'image/png');
    assert.match(mid.bigImage, /^BIG_/);
    assert.deepEqual(
      await sides([mid.fileName, mid.bigImage, mid.mediumImage, mid.smallImage]),
      [700, 700, 600, 150],
    );

    // Below the medium size big and medium are one file.
    const low = await storage.storeSquareImage(await photo(500, 800), 'image/png');
    assert.equal(low.bigImage, low.mediumImage);
    assert.match(low.mediumImage, /^MED_/);
    assert.deepEqual(await sides([low.fileName, low.mediumImage, low.smallImage]), [500, 500, 150]);

    // Below the small size all three are one file, which still moves and deletes cleanly.
    const tiny = await storage.storeSquareImage(await photo(120, 120), 'image/png');
    assert.equal(tiny.bigImage, tiny.smallImage);
    assert.equal(tiny.mediumImage, tiny.smallImage);
    const file = { ...tiny, sourceTable: null } as unknown as FileEntity;
    await storage.move(file, 'item_images');
    await storage.getReadablePath(tiny.smallImage, 'item_images');
    await storage.delete({ ...file, sourceTable: 'item_images' });
    await assert.rejects(storage.getReadablePath(tiny.smallImage, 'item_images'));
  } finally {
    if (previousRoot === undefined) {
      delete process.env.FILE_STORAGE_ROOT;
    } else {
      process.env.FILE_STORAGE_ROOT = previousRoot;
    }
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});
