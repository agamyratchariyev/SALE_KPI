import { create } from 'zustand';

import type { ItemAttributeField } from '../types/api';

import { useAuthStore } from './auth-store';

/** Filters of the item list, applied from the filter drawer. */
export interface ItemFilters {
  /** Empty: every group. */
  groupCodes: string[];
  /** Ticked brands, each as `markRef:name`. */
  marks: string[];
  /** Ticked special code values; a missing field is not filtered. */
  attributes: Partial<Record<ItemAttributeField, string[]>>;
  /** Ticked Logo characteristic values per characteristic, each as `valueRef:label`. */
  characteristics: Record<number, string[]>;
  stock: 'all' | 'with' | 'without';
  photo: 'all' | 'with' | 'without';
  status: 'all' | 'active' | 'inactive';
}

export const EMPTY_ITEM_FILTERS: ItemFilters = {
  groupCodes: [],
  marks: [],
  attributes: {},
  characteristics: {},
  stock: 'all',
  photo: 'all',
  status: 'all',
};

interface ItemListState {
  /** What is typed in the search box, before the debounce. */
  searchInput: string;
  filters: ItemFilters;
  sortValue: string;
  setSearchInput: (searchInput: string) => void;
  setFilters: (filters: ItemFilters) => void;
  setSortValue: (sortValue: string) => void;
  reset: () => void;
}

const INITIAL = { searchInput: '', filters: EMPTY_ITEM_FILTERS, sortValue: 'name-asc' };

/** Search, filters and order of the item list; they survive a visit to an item (ADR-066). */
export const useItemListStore = create<ItemListState>((set) => ({
  ...INITIAL,
  setSearchInput: (searchInput) => set({ searchInput }),
  setFilters: (filters) => set({ filters }),
  setSortValue: (sortValue) => set({ sortValue }),
  reset: () => set(INITIAL),
}));

// The next person to sign in on this tab starts with an unfiltered list.
useAuthStore.subscribe((state, previous) => {
  if (previous.isAuthenticated && !state.isAuthenticated) {
    useItemListStore.getState().reset();
  }
});
