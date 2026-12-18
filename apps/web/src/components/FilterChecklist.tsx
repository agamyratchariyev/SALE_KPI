import { useState } from 'react';

import { EMPTY_FILTER_VALUE } from '../api/items';
import { formatNumber } from '../i18n/formatters';
import { useTranslation } from '../i18n/locale-store';
import { formInputClassName } from './FormField';

export interface FilterChecklistOption {
  value: string;
  /** Shown instead of the value. */
  label?: string;
  /** Null while the count is not known yet. */
  count: number | null;
}

interface FilterChecklistProps {
  title: string;
  options: FilterChecklistOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  defaultOpen?: boolean;
  /** Text of a ticked value that is no longer among the options. */
  labelOf?: (value: string) => string;
}

const SEARCH_FROM = 10;

/** One collapsible filter section of checkboxes, with a search box for long lists. */
export function FilterChecklist({
  title,
  options,
  selected,
  onChange,
  defaultOpen = false,
  labelOf = (value) => value,
}: FilterChecklistProps) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(defaultOpen || selected.length > 0);
  const [search, setSearch] = useState('');
  const term = search.trim().toLocaleLowerCase(locale);
  const label = (option: FilterChecklistOption) =>
    option.value === EMPTY_FILTER_VALUE
      ? t('common.blank')
      : (option.label ?? labelOf(option.value));
  // A ticked value stays listed even when no card of the chosen groups carries it.
  const listed: FilterChecklistOption[] = [
    ...selected
      .filter((value) => !options.some((option) => option.value === value))
      .map((value) => ({ value, count: null })),
    ...options,
  ];
  const visible = term
    ? listed.filter((option) => label(option).toLocaleLowerCase(locale).includes(term))
    : listed;

  if (listed.length === 0) {
    return null;
  }

  return (
    <div className="border-b border-slate-200 dark:border-slate-800">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-semibold text-slate-700 dark:text-slate-200"
      >
        <span>
          {title}
          {selected.length > 0 ? (
            <span className="ml-2 text-emerald-600 dark:text-emerald-400">{selected.length}</span>
          ) : null}
        </span>
        <span aria-hidden="true" className="text-slate-400">
          {open ? '▲' : '▼'}
        </span>
      </button>
      {open ? (
        <div className="pb-2">
          {listed.length > SEARCH_FROM ? (
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('common.search')}
              aria-label={`${t('common.search')}: ${title}`}
              className={`${formInputClassName} mb-1`}
            />
          ) : null}
          <div className="max-h-64 overflow-y-auto overscroll-contain">
            {visible.map((option) => (
              <label
                key={option.value}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(option.value)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...selected, option.value]
                        : selected.filter((value) => value !== option.value),
                    )
                  }
                  className="h-4 w-4 accent-emerald-400"
                />
                <span
                  className={`min-w-0 flex-1 truncate ${
                    option.value === EMPTY_FILTER_VALUE ? 'italic text-slate-400' : ''
                  }`}
                >
                  {label(option)}
                </span>
                {option.count === null ? null : (
                  <span className="text-xs tabular-nums text-slate-400">
                    {formatNumber(option.count, locale)}
                  </span>
                )}
              </label>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
