import { apiFetch, apiUpload } from '../lib/api-client';
import type { Item, ItemDetail, ItemImageType, ItemListResponse, ItemStocks } from '../types/api';

export const ITEMS_PAGE_SIZE = 40;
export const MAX_ITEM_IMAGES = 5;
export const ITEM_IMAGE_TYPES: ItemImageType[] = ['NORMAL', 'ON_MODEL', 'DETAIL'];

export function itemImagePath(fileId: string, variant: 'big' | 'medium' | 'small'): string {
  return `/files/${fileId}/content?variant=${variant}`;
}

export interface ItemListQuery {
  search?: string;
  groupCode?: string;
  inStock?: boolean;
  hasImage?: boolean;
  isActive?: boolean;
  sort?: 'name' | 'code' | 'stock' | 'added';
  order?: 'asc' | 'desc';
}

export function listItems(page: number, query: ItemListQuery): Promise<ItemListResponse> {
  const params = new URLSearchParams({ page: String(page), limit: String(ITEMS_PAGE_SIZE) });

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }

  return apiFetch<ItemListResponse>(`/items?${params.toString()}`);
}

/** The card(s) carrying exactly this barcode; empty for an unknown one. */
export function findItemsByBarcode(code: string): Promise<{ items: Item[] }> {
  return apiFetch<{ items: Item[] }>(`/items/barcode?${new URLSearchParams({ code }).toString()}`);
}

export function getItem(itemRef: number): Promise<ItemDetail> {
  return apiFetch<ItemDetail>(`/items/${itemRef}`);
}

export function getItemStocks(itemRef: number): Promise<ItemStocks> {
  return apiFetch<ItemStocks>(`/items/${itemRef}/stocks`);
}

export function addItemImage(itemRef: number, file: Blob, type: ItemImageType): Promise<ItemDetail> {
  return apiUpload<ItemDetail>(`/items/${itemRef}/images`, file, { fields: { type } });
}

export function replaceItemImage(
  itemRef: number,
  imageId: string,
  file: Blob,
): Promise<ItemDetail> {
  return apiUpload<ItemDetail>(`/items/${itemRef}/images/${imageId}/file`, file, {
    method: 'PUT',
  });
}

export function updateItemImage(
  itemRef: number,
  imageId: string,
  input: { type?: ItemImageType; isMain?: true },
): Promise<ItemDetail> {
  return apiFetch<ItemDetail>(`/items/${itemRef}/images/${imageId}`, {
    method: 'PATCH',
    body: input,
  });
}

export function deleteItemImage(itemRef: number, imageId: string): Promise<ItemDetail> {
  return apiFetch<ItemDetail>(`/items/${itemRef}/images/${imageId}`, { method: 'DELETE' });
}
