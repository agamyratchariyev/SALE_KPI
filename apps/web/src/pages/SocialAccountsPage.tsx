import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  listSocialAccounts,
  SOCIAL_ACCOUNTS_PAGE_SIZE,
  type SocialAccountSortField,
} from '../api/social-accounts';
import { AppShell } from '../components/AppShell';
import { Drawer } from '../components/Drawer';
import { PlatformBadge } from '../components/PlatformIcon';
import { StatusBadge } from '../components/StatusBadge';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation, type TranslationKey } from '../i18n/locale-store';
import { useCan } from '../lib/permissions';
import type { SocialAccount, SocialPlatform } from '../types/api';

type StatusFilter = 'all' | 'active' | 'inactive';
type PlatformFilter = 'all' | SocialPlatform;

interface Filters {
  platform: PlatformFilter;
  status: StatusFilter;
}

const EMPTY_FILTERS: Filters = { platform: 'all', status: 'all' };

const SORT_OPTIONS: { value: string; field: SocialAccountSortField; order: 'asc' | 'desc'; labelKey: TranslationKey }[] = [
  { value: 'displayName-asc', field: 'displayName', order: 'asc', labelKey: 'socialAccounts.sortNameAsc' },
  { value: 'displayName-desc', field: 'displayName', order: 'desc', labelKey: 'socialAccounts.sortNameDesc' },
  { value: 'username-asc', field: 'username', order: 'asc', labelKey: 'socialAccounts.sortUsernameAsc' },
  { value: 'createdAt-desc', field: 'createdAt', order: 'desc', labelKey: 'socialAccounts.sortNewest' },
  { value: 'createdAt-asc', field: 'createdAt', order: 'asc', labelKey: 'socialAccounts.sortOldest' },
];

function countActive(filters: Filters): number {
  return (filters.platform !== 'all' ? 1 : 0) + (filters.status !== 'all' ? 1 : 0);
}

/** Social media accounts (ADR-077). The API already limits the list to what the viewer may see. */
export function SocialAccountsPage() {
  const { t } = useTranslation();
  const canCreate = useCan('social_accounts', 'create');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sortValue, setSortValue] = useState('displayName-asc');
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);

  const sort = SORT_OPTIONS.find((option) => option.value === sortValue) ?? SORT_OPTIONS[0];

  const query = useQuery({
    queryKey: ['social-accounts', 'list', { search, applied, sortValue, page }],
    queryFn: () =>
      listSocialAccounts({
        page,
        ...(search ? { search } : {}),
        ...(applied.platform !== 'all' ? { platform: applied.platform } : {}),
        ...(applied.status !== 'all' ? { isActive: applied.status === 'active' } : {}),
        sort: sort?.field ?? 'displayName',
        order: sort?.order ?? 'asc',
      }),
    placeholderData: keepPreviousData,
  });

  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / SOCIAL_ACCOUNTS_PAGE_SIZE)) : 1;
  const activeFilterCount = countActive(applied);

  // Search is applied after a short pause, like the employee list.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchInput]);

  function openFilters() {
    setDraft(applied);
    setFilterOpen(true);
  }

  function applyFilters() {
    setApplied(draft);
    setPage(1);
    setFilterOpen(false);
  }

  function clearFilters() {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  }

  return (
    <AppShell
      title={t('socialAccounts.title')}
      fullWidth
      breadcrumbs={[{ label: t('common.home'), to: '/leaderboard' }, { label: t('socialAccounts.title') }]}
    >
      <Drawer open={filterOpen} onClose={() => setFilterOpen(false)} side="right" variant="overlay">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('socialAccounts.filters')}</h2>
          <button
            type="button"
            onClick={() => setFilterOpen(false)}
            aria-label={t('appShell.closeMenu')}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('socialAccounts.platformFilter')}
            </legend>
            {(
              [
                ['all', t('socialAccounts.platformAll')],
                ['instagram', t('socialAccounts.platformInstagram')],
                ['tiktok', t('socialAccounts.platformTiktok')],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input
                  type="radio"
                  name="platform"
                  checked={draft.platform === value}
                  onChange={() => setDraft((prev) => ({ ...prev, platform: value }))}
                  className="h-4 w-4 accent-emerald-400"
                />
                {label}
              </label>
            ))}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('socialAccounts.statusFilter')}
            </legend>
            {(
              [
                ['all', t('socialAccounts.statusAll')],
                ['active', t('socialAccounts.statusActive')],
                ['inactive', t('socialAccounts.statusInactive')],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input
                  type="radio"
                  name="status"
                  checked={draft.status === value}
                  onChange={() => setDraft((prev) => ({ ...prev, status: value }))}
                  className="h-4 w-4 accent-emerald-400"
                />
                {label}
              </label>
            ))}
          </fieldset>
        </div>

        <div className="flex gap-2 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-slate-800">
          <button
            type="button"
            onClick={() => setDraft(EMPTY_FILTERS)}
            className="h-10 flex-1 rounded-lg border border-slate-300 text-sm font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            {t('common.clear')}
          </button>
          <button
            type="button"
            onClick={applyFilters}
            className="h-10 flex-1 rounded-lg bg-emerald-400 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
          >
            {t('common.apply')}
          </button>
        </div>
      </Drawer>

      {/* Toolbar: search left, sort + filters right (same as the employee list) */}
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <svg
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
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={t('socialAccounts.searchPlaceholder')}
            aria-label={t('socialAccounts.search')}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <select
            value={sortValue}
            onChange={(event) => {
              setSortValue(event.target.value);
              setPage(1);
            }}
            aria-label={t('socialAccounts.sortLabel')}
            className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openFilters}
            aria-label={t('socialAccounts.filters')}
            className={`relative flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${
              activeFilterCount > 0
                ? 'border-emerald-400 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900'
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
              <path d="M3 5h18M6 12h12M10 19h4" strokeLinecap="round" />
            </svg>
            <span className="hidden sm:inline">{t('socialAccounts.filters')}</span>
            {activeFilterCount > 0 ? (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-400 px-1 text-[11px] font-bold text-slate-950">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {activeFilterCount > 0 || search ? (
        <div className="flex items-center justify-between gap-2 px-4 pb-3 text-xs text-slate-500 dark:text-slate-400">
          <span>{data ? t('socialAccounts.totalCount', { count: String(data.total) }) : null}</span>
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setSearch('');
              clearFilters();
            }}
            className="min-h-[44px] font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400"
          >
            {t('common.clear')}
          </button>
        </div>
      ) : data ? (
        <p className="px-4 pb-3 text-xs text-slate-500 dark:text-slate-400">
          {t('socialAccounts.totalCount', { count: String(data.total) })}
        </p>
      ) : null}

      {query.isLoading ? (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{t('socialAccounts.loading')}</p>
      ) : query.isError ? (
        <p role="alert" className="mx-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500 dark:text-red-400">
          {localizeApiError(query.error, t, 'socialAccounts.errorLoading')}
        </p>
      ) : data && data.items.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('socialAccounts.empty')}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('socialAccounts.emptyHint')}</p>
        </div>
      ) : data ? (
        <div className="flex flex-col gap-4 px-4">
          <ul
            aria-busy={query.isPlaceholderData}
            className={`flex flex-col gap-2 transition-opacity ${query.isPlaceholderData ? 'opacity-60' : ''}`}
          >
            {data.items.map((account) => (
              <li key={account.id}>
                <AccountRow account={account} />
              </li>
            ))}
          </ul>

          {pages > 1 ? (
            <nav className="flex items-center justify-between gap-2" aria-label={t('socialAccounts.title')}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                className="h-11 min-w-[44px] rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
              >
                {t('socialAccounts.pagePrev')}
              </button>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {t('socialAccounts.pageInfo', { page: String(page), pages: String(pages) })}
              </span>
              <button
                type="button"
                disabled={page >= pages}
                onClick={() => setPage((current) => current + 1)}
                className="h-11 min-w-[44px] rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
              >
                {t('socialAccounts.pageNext')}
              </button>
            </nav>
          ) : null}
        </div>
      ) : null}

      {canCreate ? (
        <Link
          to="/social-accounts/new"
          aria-label={t('socialAccounts.addAccount')}
          className="fixed bottom-6 right-6 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-300 active:scale-95"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-7 w-7" stroke="currentColor" strokeWidth="2.5">
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
        </Link>
      ) : null}
    </AppShell>
  );
}

function AccountRow({ account }: { account: SocialAccount }) {
  const { t } = useTranslation();

  return (
    <Link
      to={`/social-accounts/${account.id}`}
      className="flex min-h-[64px] items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition active:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:active:bg-slate-800"
    >
      <PlatformBadge platform={account.platform} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{account.displayName}</span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
          {account.username ? `@${account.username}` : null}
          {account.username ? ' · ' : null}
          {account.responsibleEmployeeName ?? t('socialAccounts.noResponsible')}
        </span>
      </span>
      <StatusBadge
        isActive={account.isActive}
        label={t(account.isActive ? 'socialAccounts.activeBadge' : 'socialAccounts.inactiveBadge')}
      />
    </Link>
  );
}
