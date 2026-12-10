import type { ReactNode } from 'react';

import { useTranslation } from '../i18n/locale-store';
import { Drawer } from './Drawer';

/** Search on the left; order and the filter drawer's button on the right. */
export function ListToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  sortValue,
  onSortChange,
  sortLabel,
  sortOptions,
  filterLabel,
  filterCount,
  onOpenFilters,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  sortValue: string;
  onSortChange: (value: string) => void;
  sortLabel: string;
  sortOptions: Array<{ value: string; label: string }>;
  filterLabel: string;
  filterCount: number;
  onOpenFilters: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
      <div className="relative min-w-0 flex-1 basis-full sm:max-w-md sm:basis-0">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-base text-slate-900 placeholder-slate-400 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/30 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500"
        />
      </div>

      <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
        <select
          value={sortValue}
          onChange={(event) => onSortChange(event.target.value)}
          aria-label={sortLabel}
          className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/30 sm:flex-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          {sortOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onOpenFilters}
          aria-label={filterLabel}
          className={`flex h-11 flex-shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${
            filterCount > 0
              ? 'border-emerald-400 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900'
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-4 w-4"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 5h18M6 12h12M10 19h4" strokeLinecap="round" />
          </svg>
          <span>{filterLabel}</span>
          {filterCount > 0 ? (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-400 px-1 text-[11px] font-bold text-slate-950">
              {filterCount}
            </span>
          ) : null}
        </button>
      </div>
    </div>
  );
}

/** The right-hand filter panel of a list: the fields, then Clear and Apply. */
export function FilterDrawer({
  open,
  onClose,
  title,
  onClear,
  onApply,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  onClear: () => void;
  onApply: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <Drawer open={open} onClose={onClose} side="right" variant="overlay">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="flex h-11 w-11 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-900"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">{children}</div>

      <div className="flex gap-2 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-slate-800">
        <button
          type="button"
          onClick={onClear}
          className="h-11 flex-1 rounded-lg border border-slate-300 text-sm font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
        >
          {t('common.clear')}
        </button>
        <button
          type="button"
          onClick={onApply}
          className="h-11 flex-1 rounded-lg bg-emerald-400 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
        >
          {t('common.apply')}
        </button>
      </div>
    </Drawer>
  );
}
