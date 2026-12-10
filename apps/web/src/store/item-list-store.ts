import { create } from 'zustand';

import { useAuthStore } from './auth-store';

/** Filters of the item list, applied from the filter drawer. */
export interface ItemFilters {
  /** Empty: every group. */
  groupCode: string;
  stock: 'all' | 'with' | 'without';
  photo: 'all' | 'with' | 'without';
  status: 'all' | 'active' | 'inactive';
}

export const EMPTY_ITEM_FILTERS: ItemFilters = {
  groupCode: '',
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
