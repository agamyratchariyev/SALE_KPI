/** Photo kinds (ADR-079): product on a white background, on a person or mannequin, close-up. */
export const ITEM_IMAGE_TYPES = ['NORMAL', 'ON_MODEL', 'DETAIL'] as const;

export type ItemImageType = (typeof ITEM_IMAGE_TYPES)[number];

export const MAX_ITEM_IMAGES = 5;

/** Value of files.source_table for item photos; also their storage folder. */
export const ITEM_IMAGES_SOURCE_TABLE = 'item_images';
export const ITEM_IMAGES_SOURCE_FIELD = 'file_id';
