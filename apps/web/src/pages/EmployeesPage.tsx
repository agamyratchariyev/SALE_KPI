import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnsControl } from '../components/ColumnsControl';
import { useTableColumns, type ColumnChoice } from '../lib/use-table-columns';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import {
  bulkSetEmployeesActive,
  listEmployees,
  type EmployeeListQuery,
  type EmployeeSortField,
} from '../api/employees';
import { listStores } from '../api/stores';
import { formatDateTime } from '../i18n/formatters';
import { AppShell } from '../components/AppShell';
import { AuthenticatedImage } from '../components/AuthenticatedImage';
import { BulkActionBar, type BulkAction } from '../components/BulkActionBar';
import { EmployeeCardModal } from '../components/EmployeeCardModal';
import { JobStoreMeta } from '../components/JobStoreMeta';
import { RecordInfoButton } from '../components/RecordInfo';
import { ListScroll, LoadMore } from '../components/ListScroll';
import { FilterDrawer, ListToolbar } from '../components/ListToolbar';
import { SelectCheckbox } from '../components/SelectCheckbox';
import { StatusBadge } from '../components/StatusBadge';
import { StoreLookupField } from '../components/StoreLookupField';
import { localizeApiError } from '../i18n/api-errors';
import { formatNumber } from '../i18n/formatters';
import { useTranslation, type TranslationKey } from '../i18n/locale-store';
import { isBulkBarVisible, type BulkNotice } from '../lib/bulk';
import { useRowLink } from '../lib/row-link';
import { useSelection } from '../lib/use-selection';
import { useCan } from '../lib/permissions';
import { useAuthStore } from '../store/auth-store';
import {
  EMPTY_EMPLOYEE_FILTERS,
  useEmployeeListStore,
  type EmployeeFilters,
} from '../store/employee-list-store';
import type { EmployeeResponse, StoreOption } from '../types/api';
import { confirmAction } from '../store/confirm-store';

/** Checkbox state for one row; `disabledReason` locks the box (the signed-in user's row). */
interface RowSelection {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabledReason?: string | undefined;
}

type BulkStatusAction = 'activate' | 'deactivate';

function initials(employee: EmployeeResponse): string {
  return `${employee.firstname[0] ?? ''}${employee.lastname[0] ?? ''}`.toUpperCase();
}

function AvatarOrInitials({ employee }: { employee: EmployeeResponse }) {
  const fallback = (
    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      {initials(employee)}
    </span>
  );

  if (employee.avatar) {
    return (
      <AuthenticatedImage
        path={employee.avatar.smallImageUrl ?? employee.avatar.contentUrl}
        alt=""
        className="h-9 w-9 flex-shrink-0 rounded-full object-cover"
        fallback={fallback}
      />
    );
  }

  return fallback;
}

function AvatarButton({
  employee,
  onShowCard,
}: {
  employee: EmployeeResponse;
  onShowCard: (employee: EmployeeResponse) => void;
}) {
  const { t } = useTranslation();
  const employeeName = `${employee.firstname} ${employee.lastname}`;

  return (
    <button
      type="button"
      onClick={(event) => {
        // The avatar sits inside a row link; keep the click from navigating.
        event.preventDefault();
        event.stopPropagation();
        onShowCard(employee);
      }}
      aria-label={t('employees.openCard', { name: employeeName })}
      className="flex-shrink-0 rounded-full transition hover:ring-2 hover:ring-emerald-400/60"
    >
      <AvatarOrInitials employee={employee} />
    </button>
  );
}

function StatusBadges({ employee }: { employee: EmployeeResponse }) {
  const { t } = useTranslation();

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <StatusBadge
        isActive={employee.isActive}
        label={t(employee.isActive ? 'employees.activeBadge' : 'employees.inactiveBadge')}
      />
      {employee.fullAccess ? (
        <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          {t('employees.managerBadge')}
        </span>
      ) : null}
    </span>
  );
}

function EmployeeCard({
  employee,
  storeName,
  onShowCard,
  canManage,
  selection,
}: {
  employee: EmployeeResponse;
  /** The default store's name (ADR-058); null without one. */
  storeName: string | null;
  onShowCard: (employee: EmployeeResponse) => void;
  canManage: boolean;
  selection: RowSelection | null;
}) {
  const { t } = useTranslation();
  const employeeName = `${employee.firstname} ${employee.lastname}`;
  const bodyClassName = `flex min-w-0 flex-1 items-center gap-3 self-stretch py-2.5 pr-3 ${
    selection ? '' : 'pl-3'
  }`;

  const content = (
    <>
      <AvatarButton employee={employee} onShowCard={onShowCard} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
            {employee.firstname} {employee.lastname}
          </span>
          <StatusBadges employee={employee} />
        </span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
          @{employee.username}
          {employee.email ? ` \u00b7 ${employee.email}` : ''}
        </span>
        <span className="mt-0.5 block">
          <JobStoreMeta jobTitle={employee.jobTitle} storeName={storeName} />
        </span>
      </span>
    </>
  );

  return (
    <div
      className={`flex min-h-[64px] items-center overflow-hidden rounded-xl border transition ${
        selection?.checked
          ? 'border-emerald-400/60 bg-emerald-50 dark:bg-emerald-400/10'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      {selection ? (
        <SelectCheckbox
          checked={selection.checked}
          onChange={selection.onChange}
          disabledReason={selection.disabledReason}
          label={t('common.selectItem', { name: employeeName })}
        />
      ) : null}
      {/* Only admins can open the edit screen, so the body is a plain container otherwise. */}
      {canManage ? (
        <Link
          to={`/employees/${employee.id}`}
          className={`${bodyClassName} transition active:bg-slate-100 dark:active:bg-slate-800`}
        >
          {content}
        </Link>
      ) : (
        <div className={bodyClassName}>{content}</div>
      )}
      <RecordInfoButton tableName="employees" recordId={employee.id} title={employeeName} />
    </div>
  );
}

function EmployeeRow({
  employee,
  storeName,
  onShowCard,
  canManage,
  selection,
  columns,
}: {
  employee: EmployeeResponse;
  storeName: string | null;
  onShowCard: (employee: EmployeeResponse) => void;
  canManage: boolean;
  selection: RowSelection | null;
  /** Ids of the data columns, in order. */
  columns: string[];
}) {
  const { t, locale } = useTranslation();
  const openRow = useRowLink();

  const text = (value: string | null, width = 'max-w-[14rem]') => (
    <span
      className={`block truncate text-slate-700 dark:text-slate-300 ${width}`}
      title={value ?? undefined}
    >
      {value ?? '—'}
    </span>
  );
  const cells: Record<string, ReactNode> = {
    firstname: (
      <div className="flex items-center gap-2.5">
        <AvatarButton employee={employee} onShowCard={onShowCard} />
        {canManage ? (
          <Link
            to={`/employees/${employee.id}`}
            className="truncate text-sm font-medium text-slate-900 dark:text-slate-100"
          >
            {employee.firstname}
          </Link>
        ) : (
          <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
            {employee.firstname}
          </span>
        )}
      </div>
    ),
    lastname: text(employee.lastname),
    username: <span className="text-slate-500 dark:text-slate-400">@{employee.username}</span>,
    jobTitle: text(employee.jobTitle, 'max-w-[12rem]'),
    store: text(storeName, 'max-w-[10rem]'),
    email: text(employee.email),
    phone: <span className="whitespace-nowrap">{text(employee.phoneNumber)}</span>,
    erpCode: text(employee.erpEmployeeCode),
    createdAt: (
      <span className="whitespace-nowrap">{formatDateTime(employee.createdAt, locale)}</span>
    ),
    updatedAt: (
      <span className="whitespace-nowrap">{formatDateTime(employee.updatedAt, locale)}</span>
    ),
    status: <StatusBadges employee={employee} />,
  };

  return (
    <tr
      onClick={canManage ? openRow(`/employees/${employee.id}`) : undefined}
      // Solid colours: the sticky action cell inherits them and must hide what scrolls under it.
      className={`${canManage ? 'cursor-pointer ' : ''}transition [&>td]:border-b [&>td]:border-slate-100 dark:[&>td]:border-slate-800/70 ${
        selection?.checked
          ? 'bg-emerald-50 dark:bg-emerald-950'
          : 'bg-white hover:bg-slate-50 dark:bg-slate-950 dark:hover:bg-slate-900'
      }`}
    >
      {selection ? (
        <td data-no-row-click className="w-12 cursor-default py-0 pl-2">
          <SelectCheckbox
            checked={selection.checked}
            onChange={selection.onChange}
            disabledReason={selection.disabledReason}
            label={t('common.selectItem', {
              name: `${employee.firstname} ${employee.lastname}`,
            })}
          />
        </td>
      ) : null}
      {columns.map((id, index) => (
        <td key={id} className={`py-2 pr-3 text-sm ${index === 0 && !selection ? 'pl-4' : ''}`}>
          {cells[id]}
        </td>
      ))}
      <td className="sticky right-0 bg-inherit py-2 pr-4 text-right">
        {canManage ? (
          <div className="flex items-center justify-end gap-1">
            <RecordInfoButton
              tableName="employees"
              recordId={employee.id}
              title={`${employee.firstname} ${employee.lastname}`}
            />
          </div>
        ) : null}
      </td>
    </tr>
  );
}

const EMPLOYEE_DEFAULTS = ['firstname', 'lastname', 'username', 'jobTitle', 'store', 'status'];

const HEAD_CELL =
  'sticky top-0 z-10 bg-slate-50 font-medium shadow-[inset_0_-1px_0_var(--color-slate-200)] dark:bg-slate-900 dark:shadow-[inset_0_-1px_0_var(--color-slate-800)]';

function countActiveFilters(filters: EmployeeFilters): number {
  return (
    (filters.status === 'all' ? 0 : 1) +
    (filters.managersOnly ? 1 : 0) +
    (filters.erpLinkedOnly ? 1 : 0) +
    (filters.withAvatarOnly ? 1 : 0) +
    (filters.storeId === null ? 0 : 1)
  );
}

function toQuery(filters: EmployeeFilters): EmployeeListQuery {
  return {
    ...(filters.status === 'all' ? {} : { isActive: filters.status === 'active' }),
    ...(filters.managersOnly ? { fullAccess: true } : {}),
    ...(filters.erpLinkedOnly ? { hasErpLink: true } : {}),
    ...(filters.withAvatarOnly ? { hasAvatar: true } : {}),
    ...(filters.storeId === null ? {} : { defaultStoreId: filters.storeId }),
  };
}

interface SortOption {
  value: string;
  labelKey: TranslationKey;
  sort: EmployeeSortField;
  order: 'asc' | 'desc';
}

const SORT_OPTIONS: [SortOption, ...SortOption[]] = [
  {
    value: 'firstname-asc',
    labelKey: 'employees.sortFirstnameAsc',
    sort: 'firstname',
    order: 'asc',
  },
  {
    value: 'firstname-desc',
    labelKey: 'employees.sortFirstnameDesc',
    sort: 'firstname',
    order: 'desc',
  },
  { value: 'lastname-asc', labelKey: 'employees.sortLastname', sort: 'lastname', order: 'asc' },
  { value: 'username-asc', labelKey: 'employees.sortUsername', sort: 'username', order: 'asc' },
  { value: 'createdAt-desc', labelKey: 'employees.sortNewest', sort: 'createdAt', order: 'desc' },
  { value: 'createdAt-asc', labelKey: 'employees.sortOldest', sort: 'createdAt', order: 'asc' },
];

/** The store's name; its number only when Tiger has no name for it. */
function storeLabel(store: StoreOption): string {
  return store.name ?? String(store.nr);
}

export function EmployeesPage() {
  const { t, locale } = useTranslation();

  // Search, filters and sort outlive the page, so a trip into an employee and back keeps
  // them; a reload starts clean (employee-list-store).
  const searchInput = useEmployeeListStore((state) => state.searchInput);
  const setSearchInput = useEmployeeListStore((state) => state.setSearchInput);
  const appliedFilters = useEmployeeListStore((state) => state.filters);
  const setAppliedFilters = useEmployeeListStore((state) => state.setFilters);
  const sortValue = useEmployeeListStore((state) => state.sortValue);
  const setSortValue = useEmployeeListStore((state) => state.setSortValue);
  // Starts from the kept text, so coming back does not wait for the debounce.
  const [search, setSearch] = useState(() => searchInput.trim());
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<EmployeeFilters>(appliedFilters);
  const [cardEmployee, setCardEmployee] = useState<EmployeeResponse | null>(null);
  const [notice, setNotice] = useState<BulkNotice | null>(null);
  const canManage = useCan('employees', 'update');
  const canCreate = useCan('employees', 'create');
  const currentEmployeeId = useAuthStore((state) => state.employee?.id.toLowerCase() ?? null);
  const queryClient = useQueryClient();

  // Debounce so typing doesn't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const sortOption = SORT_OPTIONS.find((option) => option.value === sortValue) ?? SORT_OPTIONS[0];
  const activeFilterCount = countActiveFilters(appliedFilters);

  const query: EmployeeListQuery = useMemo(
    () => ({
      ...(search ? { search } : {}),
      ...toQuery(appliedFilters),
      sort: sortOption.sort,
      order: sortOption.order,
    }),
    [search, appliedFilters, sortOption],
  );

  const employeesQuery = useInfiniteQuery({
    queryKey: ['employees', query],
    queryFn: ({ pageParam }) => listEmployees(pageParam, query),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const loaded = lastPage.page * lastPage.limit;
      return loaded < lastPage.total ? lastPage.page + 1 : undefined;
    },
  });

  const employees = useMemo(
    () => employeesQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [employeesQuery.data],
  );
  // Default store names (ADR-058); the same cached list the store pickers use.
  const storesQuery = useQuery({ queryKey: ['stores', ''], queryFn: () => listStores('') });
  const storeNames = useMemo(
    () => new Map((storesQuery.data ?? []).map((store) => [store.id, storeLabel(store)])),
    [storesQuery.data],
  );
  const choices: ColumnChoice[] = [
    { id: 'firstname', label: t('employeeForm.firstnameLabel'), required: true },
    { id: 'lastname', label: t('employees.columnLastname') },
    { id: 'username', label: t('employees.columnUsername') },
    { id: 'jobTitle', label: t('employeeCard.jobTitle') },
    { id: 'store', label: t('employeeCard.defaultStore') },
    // Contact details are for those who manage employees, as before.
    ...(canManage
      ? [
          { id: 'email', label: t('employeeCard.email') },
          { id: 'phone', label: t('employees.columnPhone') },
        ]
      : []),
    { id: 'erpCode', label: t('common.erpCode') },
    { id: 'createdAt', label: t('common.createdAt') },
    { id: 'updatedAt', label: t('common.updatedAt') },
    { id: 'status', label: t('employees.statusColumn') },
  ];
  const shown = useTableColumns('employees', choices, EMPLOYEE_DEFAULTS);
  const storeNameOf = (employee: EmployeeResponse) =>
    employee.defaultStoreId === null ? null : (storeNames.get(employee.defaultStoreId) ?? null);
  const total = employeesQuery.data?.pages[0]?.total ?? 0;

  // Bulk selection (ADR-035): scoped to the query and limited to loaded rows. The signed-in
  // user's own row is never selectable, so a bulk deactivation cannot lock them out.
  const selection = useSelection(JSON.stringify(query));
  const isSelf = (employee: EmployeeResponse) => employee.id.toLowerCase() === currentEmployeeId;
  const selectableEmployees = employees.filter((employee) => !isSelf(employee));
  const selectedEmployees = selectableEmployees.filter((employee) =>
    selection.selected.has(employee.id),
  );
  const allSelected =
    selectableEmployees.length > 0 && selectedEmployees.length === selectableEmployees.length;
  const dismissNotice = useCallback(() => setNotice(null), []);

  const bulkMutation = useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: BulkStatusAction }) =>
      bulkSetEmployeesActive(ids, action === 'activate'),
    onMutate: () => setNotice(null),
    onSuccess: (result, { action }) => {
      selection.clear();
      setNotice({
        tone: 'success',
        text: t(action === 'activate' ? 'employees.bulkActivated' : 'employees.bulkDeactivated', {
          count: formatNumber(result.updated, locale),
        }),
      });
    },
    onError: (error) =>
      setNotice({
        tone: 'error',
        text: localizeApiError(error, t, 'employees.bulkError', {
          409: 'employees.selfSelectHint',
        }),
      }),
    // Partial chunks may have been applied even on error, so always refetch.
    onSettled: async (_result, _error, { action }) => {
      await queryClient.invalidateQueries({ queryKey: ['employees'] });

      if (action === 'deactivate') {
        await queryClient.invalidateQueries({ queryKey: ['employee-sessions'] });
      }
    },
  });

  async function runBulkStatus(action: BulkStatusAction, targets: EmployeeResponse[]) {
    if (
      action === 'deactivate' &&
      !(await confirmAction({
        message: t('employees.bulkDeactivateConfirm', {
          count: formatNumber(targets.length, locale),
        }),
        tone: 'danger',
      }))
    ) {
      return;
    }

    bulkMutation.mutate({ action, ids: targets.map((employee) => employee.id) });
  }

  // Only actions that change something are offered; a mixed selection shows per-action counts.
  const toActivate = selectedEmployees.filter((employee) => !employee.isActive);
  const toDeactivate = selectedEmployees.filter((employee) => employee.isActive);
  const withCount = (label: string, count: number) =>
    count === selectedEmployees.length ? label : `${label} (${formatNumber(count, locale)})`;
  const bulkActions: BulkAction[] = [
    ...(toActivate.length > 0
      ? [
          {
            key: 'activate',
            label: withCount(t('employees.bulkActivate'), toActivate.length),
            tone: 'primary' as const,
            onClick: () => void runBulkStatus('activate', toActivate),
          },
        ]
      : []),
    ...(toDeactivate.length > 0
      ? [
          {
            key: 'deactivate',
            label: withCount(t('employees.bulkDeactivate'), toDeactivate.length),
            tone: 'danger' as const,
            onClick: () => void runBulkStatus('deactivate', toDeactivate),
          },
        ]
      : []),
  ];
  const bulkBarVisible = isBulkBarVisible(selectedEmployees.length, notice);

  function rowSelection(employee: EmployeeResponse): RowSelection | null {
    if (!canManage) {
      return null;
    }

    if (isSelf(employee)) {
      return {
        checked: false,
        onChange: () => undefined,
        disabledReason: t('employees.selfSelectHint'),
      };
    }

    return {
      checked: selection.selected.has(employee.id),
      onChange: (checked) => selection.toggle(employee.id, checked),
    };
  }

  const selectAllProps = {
    checked: allSelected,
    indeterminate: selectedEmployees.length > 0 && !allSelected,
    label: t('common.selectAll'),
    onChange: (checked: boolean) =>
      selection.setMany(
        selectableEmployees.map((employee) => employee.id),
        checked,
      ),
  };

  const { fetchNextPage } = employeesQuery;
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  function openFilters() {
    setDraftFilters(appliedFilters);
    setFilterOpen(true);
  }

  function applyFilters() {
    setAppliedFilters(draftFilters);
    setFilterOpen(false);
  }

  function clearFilters() {
    setDraftFilters(EMPTY_EMPLOYEE_FILTERS);
    setAppliedFilters(EMPTY_EMPLOYEE_FILTERS);
    setFilterOpen(false);
  }

  const hasNoResults = !employeesQuery.isLoading && employees.length === 0;
  const isFiltered = Boolean(search) || activeFilterCount > 0;

  return (
    <AppShell
      title={t('employees.title')}
      fullWidth
      fillHeight
      breadcrumbs={[
        { label: t('common.home'), to: '/leaderboard' },
        { label: t('employees.title') },
      ]}
    >
      <FilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={t('employees.filters')}
        onClear={clearFilters}
        onApply={applyFilters}
      >
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('employees.statusColumn')}
          </legend>
          {(
            [
              ['all', t('employees.filterStatusAll')],
              ['active', t('employees.filterOnlyActive')],
              ['inactive', t('employees.filterOnlyInactive')],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
            >
              <input
                type="radio"
                name="status"
                checked={draftFilters.status === value}
                onChange={() => setDraftFilters((prev) => ({ ...prev, status: value }))}
                className="h-4 w-4 accent-emerald-400"
              />
              {label}
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('employees.filters')}
          </legend>
          {(
            [
              ['managersOnly', t('employees.filterManagers')],
              ['erpLinkedOnly', t('employees.filterErpLinked')],
              ['withAvatarOnly', t('employees.filterWithAvatar')],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
            >
              <input
                type="checkbox"
                checked={draftFilters[key]}
                onChange={(event) =>
                  setDraftFilters((prev) => ({ ...prev, [key]: event.target.checked }))
                }
                className="h-4 w-4 rounded accent-emerald-400"
              />
              {label}
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <label htmlFor="employee-filter-store">{t('employees.filterStore')}</label>
          </legend>
          <StoreLookupField
            id="employee-filter-store"
            multiple={false}
            value={draftFilters.storeId === null ? [] : [draftFilters.storeId]}
            onChange={(ids) => setDraftFilters((prev) => ({ ...prev, storeId: ids[0] ?? null }))}
            noneLabel={t('employees.filterStoreAll')}
          />
        </fieldset>
      </FilterDrawer>

      <ListToolbar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder={t('employees.searchPlaceholder')}
        sortValue={sortOption.value}
        onSortChange={setSortValue}
        sortLabel={t('employees.sortLabel')}
        sortOptions={SORT_OPTIONS.map((option) => ({
          value: option.value,
          label: t(option.labelKey),
        }))}
        filterLabel={t('employees.filters')}
        filterCount={activeFilterCount}
        onOpenFilters={openFilters}
      />

      {/* How many employees the list holds, always; the filter chips only while filtering. */}
      {employeesQuery.data ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-2 text-xs">
          <span aria-live="polite" className="text-slate-500 dark:text-slate-400">
            {t('employees.resultCount', { count: formatNumber(total, locale) })}
          </span>
          {search ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              “{search}”
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label={t('common.clear')}
                className="text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-100"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-3 w-3"
                  stroke="currentColor"
                  strokeWidth="3"
                >
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          ) : null}
          {activeFilterCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
              {t('employees.filtersActiveCount', {
                count: formatNumber(activeFilterCount, locale),
              })}
              <button
                type="button"
                onClick={clearFilters}
                aria-label={t('common.clear')}
                className="transition hover:text-emerald-900 dark:hover:text-emerald-100"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-3 w-3"
                  stroke="currentColor"
                  strokeWidth="3"
                >
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          ) : null}
        </div>
      ) : null}

      <ListScroll memoryKey={`employees:${JSON.stringify(query)}`}>
        {employeesQuery.isLoading ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('employees.loading')}
          </p>
        ) : null}

        {employeesQuery.isError ? (
          <p className="mx-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500 dark:text-red-400">
            {t('employees.errorLoading')}
          </p>
        ) : null}

        {hasNoResults ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {isFiltered ? t('employees.noSearchResults') : t('employees.empty')}
          </p>
        ) : null}

        {employees.length > 0 ? (
          <>
            {canManage && selectableEmployees.length > 0 ? (
              <div className="px-2 pb-1 lg:hidden">
                <SelectCheckbox {...selectAllProps} showLabel />
              </div>
            ) : null}

            <div className="flex flex-col gap-2 px-4 lg:hidden">
              {employees.map((employee) => (
                <EmployeeCard
                  key={employee.id}
                  employee={employee}
                  storeName={storeNameOf(employee)}
                  onShowCard={setCardEmployee}
                  canManage={canManage}
                  selection={rowSelection(employee)}
                />
              ))}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-separate border-spacing-0">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                    {canManage ? (
                      <th className={`${HEAD_CELL} w-12 py-0 pl-2`}>
                        <SelectCheckbox
                          {...selectAllProps}
                          disabledReason={
                            selectableEmployees.length === 0
                              ? t('employees.selfSelectHint')
                              : undefined
                          }
                        />
                      </th>
                    ) : null}
                    {shown.map((column, index) => (
                      <th
                        key={column.id}
                        className={`${HEAD_CELL} whitespace-nowrap py-2.5 pr-3 ${
                          index === 0 && !canManage ? 'pl-4' : ''
                        }`}
                      >
                        {column.label}
                      </th>
                    ))}
                    <th className={`${HEAD_CELL} right-0 !z-20 w-14 pr-4 text-right`}>
                      <span className="sr-only">{t('employees.columnActions')}</span>
                      <ColumnsControl
                        table="employees"
                        columns={choices}
                        defaults={EMPLOYEE_DEFAULTS}
                      />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((employee) => (
                    <EmployeeRow
                      key={employee.id}
                      employee={employee}
                      storeName={storeNameOf(employee)}
                      onShowCard={setCardEmployee}
                      canManage={canManage}
                      selection={rowSelection(employee)}
                      columns={shown.map((column) => column.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        <LoadMore
          hasNextPage={employeesQuery.hasNextPage}
          isFetching={employeesQuery.isFetchingNextPage}
          isError={employeesQuery.isFetchNextPageError}
          onLoadMore={loadMore}
        />

        {/* Keeps the last rows scrollable above the fixed bulk bar. */}
        {bulkBarVisible ? <div aria-hidden="true" className="h-44 sm:h-32" /> : null}
        {/* And above the add button. */}
        {canCreate && !bulkBarVisible ? <div aria-hidden="true" className="h-24" /> : null}
      </ListScroll>

      <EmployeeCardModal
        employeeId={cardEmployee?.id ?? null}
        onClose={() => setCardEmployee(null)}
      />

      {canManage ? (
        <BulkActionBar
          count={selectedEmployees.length}
          actions={bulkActions}
          onClear={selection.clear}
          pendingKey={bulkMutation.isPending ? bulkMutation.variables.action : null}
          notice={notice}
          onDismissNotice={dismissNotice}
        />
      ) : null}

      {canCreate && !bulkBarVisible ? (
        <Link
          to="/employees/new"
          aria-label={t('employees.addEmployee')}
          className="fixed bottom-6 right-6 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-300 active:scale-95"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-7 w-7"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
        </Link>
      ) : null}
    </AppShell>
  );
}
