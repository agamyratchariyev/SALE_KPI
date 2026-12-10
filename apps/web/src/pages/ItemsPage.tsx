import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';

import { itemImagePath, listItems, type ItemListQuery } from '../api/items';
import { listItemGroups } from '../api/item-groups';
import { AppShell } from '../components/AppShell';
import { AuthenticatedImage } from '../components/AuthenticatedImage';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { ItemCardModal } from '../components/ItemCardModal';
import { NoPhoto } from '../components/ItemImage';
import { ItemPhotoViewer, type PhotoViewerTarget } from '../components/ItemPhotoViewer';
import { ItemStocksModal } from '../components/ItemStocksModal';
import { ListScroll, LoadMore } from '../components/ListScroll';
import { FilterDrawer, ListToolbar } from '../components/ListToolbar';
import { StatusBadge } from '../components/StatusBadge';
import { localizeApiError } from '../i18n/api-errors';
import { formatNumber } from '../i18n/formatters';
import { useTranslation, type TranslationKey } from '../i18n/locale-store';
import { useRowLink } from '../lib/row-link';
import { EMPTY_ITEM_FILTERS, useItemListStore, type ItemFilters } from '../store/item-list-store';
import type { Item } from '../types/api';

interface SortOption {
  value: string;
  labelKey: TranslationKey;
  sort: NonNullable<ItemListQuery['sort']>;
  order: 'asc' | 'desc';
}

const SORT_OPTIONS: [SortOption, ...SortOption[]] = [
  { value: 'name-asc', labelKey: 'items.sortNameAsc', sort: 'name', order: 'asc' },
  { value: 'name-desc', labelKey: 'items.sortNameDesc', sort: 'name', order: 'desc' },
  { value: 'code-asc', labelKey: 'items.sortCode', sort: 'code', order: 'asc' },
  { value: 'stock-desc', labelKey: 'items.sortStockDesc', sort: 'stock', order: 'desc' },
  { value: 'stock-asc', labelKey: 'items.sortStockAsc', sort: 'stock', order: 'asc' },
  { value: 'added-desc', labelKey: 'items.sortNewest', sort: 'added', order: 'desc' },
];

const FILTER_GROUPS: Array<{
  key: 'stock' | 'photo' | 'status';
  labelKey: TranslationKey;
  options: Array<[string, TranslationKey]>;
}> = [
  {
    key: 'stock',
    labelKey: 'items.stock',
    options: [
      ['all', 'items.filterAll'],
      ['with', 'items.filterInStock'],
      ['without', 'items.filterNoStock'],
    ],
  },
  {
    key: 'photo',
    labelKey: 'items.photo',
    options: [
      ['all', 'items.filterAll'],
      ['with', 'items.filterWithPhoto'],
      ['without', 'items.filterNoPhoto'],
    ],
  },
  {
    key: 'status',
    labelKey: 'items.status',
    options: [
      ['all', 'items.filterAll'],
      ['active', 'items.filterActive'],
      ['inactive', 'items.inactive'],
    ],
  },
];

function toQuery(filters: ItemFilters): ItemListQuery {
  return {
    ...(filters.groupCode ? { groupCode: filters.groupCode } : {}),
    ...(filters.stock === 'all' ? {} : { inStock: filters.stock === 'with' }),
    ...(filters.photo === 'all' ? {} : { hasImage: filters.photo === 'with' }),
    ...(filters.status === 'all' ? {} : { isActive: filters.status === 'active' }),
  };
}

const headCell =
  'sticky top-0 z-10 bg-slate-50 py-2.5 pr-3 font-semibold shadow-[inset_0_-1px_0_var(--color-slate-200)] dark:bg-slate-900 dark:shadow-[inset_0_-1px_0_var(--color-slate-800)]';
const cell = 'border-b border-slate-100 py-1.5 pr-3 dark:border-slate-900';

/** Every Tiger item card, for everyone signed in (ADR-079). */
export function ItemsPage() {
  const { t, locale } = useTranslation();
  const openRow = useRowLink();
  const searchInput = useItemListStore((state) => state.searchInput);
  const setSearchInput = useItemListStore((state) => state.setSearchInput);
  const filters = useItemListStore((state) => state.filters);
  const setFilters = useItemListStore((state) => state.setFilters);
  const sortValue = useItemListStore((state) => state.sortValue);
  const setSortValue = useItemListStore((state) => state.setSortValue);
  const [search, setSearch] = useState(() => searchInput.trim());
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<ItemFilters>(filters);
  const [stocksOf, setStocksOf] = useState<Item | null>(null);
  const [cardOf, setCardOf] = useState<number | null>(null);
  const [photosOf, setPhotosOf] = useState<PhotoViewerTarget | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const sortOption = SORT_OPTIONS.find((option) => option.value === sortValue) ?? SORT_OPTIONS[0];
  const query: ItemListQuery = useMemo(
    () => ({
      ...(search ? { search } : {}),
      ...toQuery(filters),
      sort: sortOption.sort,
      order: sortOption.order,
    }),
    [search, filters, sortOption],
  );

  const itemsQuery = useInfiniteQuery({
    queryKey: ['items', 'list', query],
    queryFn: ({ pageParam }) => listItems(pageParam, query),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.limit < lastPage.total ? lastPage.page + 1 : undefined,
  });
  const items = useMemo(
    () => itemsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [itemsQuery.data],
  );
  const total = itemsQuery.data?.pages[0]?.total;
  const { fetchNextPage } = itemsQuery;
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  const groupsQuery = useQuery({
    queryKey: ['item-groups', ''],
    queryFn: () => listItemGroups(''),
    enabled: filterOpen,
  });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const filterCount = Object.keys(toQuery(filters)).length;

  const showPhotos = (item: Item) =>
    setPhotosOf({
      itemRef: item.logicalRef,
      name: item.name,
      fileId: item.mainImageFileId ?? undefined,
    });

  return (
    <AppShell
      title={t('items.title')}
      fullWidth
      fillHeight
      breadcrumbs={[{ label: t('common.home'), to: '/leaderboard' }, { label: t('items.title') }]}
    >
      <ListToolbar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder={t('items.searchPlaceholder')}
        sortValue={sortOption.value}
        onSortChange={setSortValue}
        sortLabel={t('items.sortLabel')}
        sortOptions={SORT_OPTIONS.map((option) => ({
          value: option.value,
          label: t(option.labelKey),
        }))}
        filterLabel={t('items.filters')}
        filterCount={filterCount}
        onOpenFilters={() => {
          setDraft(filters);
          setFilterOpen(true);
        }}
      />
      <p aria-live="polite" className="px-4 pb-2 text-xs text-slate-500 dark:text-slate-400">
        {total === undefined ? ' ' : t('items.totalCount', { count: formatNumber(total, locale) })}
      </p>

      <ListScroll memoryKey={`items:${JSON.stringify(query)}`}>
        {itemsQuery.isLoading ? (
          <p className="py-10 text-center text-sm text-slate-500">{t('items.loading')}</p>
        ) : itemsQuery.isError && items.length === 0 ? (
          <p role="alert" className="mx-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
            {localizeApiError(itemsQuery.error, t, 'items.errorLoading')}
          </p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">{t('items.empty')}</p>
        ) : (
          <>
            {/* Phones: one card per item. */}
            <ul className="flex flex-col gap-2 px-4 md:hidden">
              {items.map((item) => (
                <li
                  key={item.logicalRef}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white pl-3 dark:border-slate-800 dark:bg-slate-900"
                >
                  <Thumbnail item={item} onOpen={showPhotos} />
                  <Link
                    to={`/items/${item.logicalRef}`}
                    className="flex min-h-[72px] min-w-0 flex-1 flex-col justify-center py-2"
                  >
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.name}
                    </span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                      {[item.code, item.specode, item.groupCode].filter(Boolean).join(' · ')}
                    </span>
                    <span className="block text-xs text-slate-600 dark:text-slate-300">
                      {t('items.stock')}: {number.format(item.generalOnhand)}
                      {item.isActive ? null : ` · ${t('items.inactive')}`}
                    </span>
                  </Link>
                  <RowActions
                    item={item}
                    onCard={() => setCardOf(item.logicalRef)}
                    onStocks={() => setStocksOf(item)}
                    onPhotos={showPhotos}
                  />
                </li>
              ))}
            </ul>

            <table className="hidden w-full border-separate border-spacing-0 text-left text-sm md:table">
              <thead className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className={`${headCell} pl-4`}>{t('items.photo')}</th>
                  <th className={headCell}>{t('items.code')}</th>
                  <th className={headCell}>{t('items.name')}</th>
                  <th className={headCell}>{t('items.group')}</th>
                  <th className={headCell}>{t('items.specode')}</th>
                  <th className={`${headCell} text-right`}>{t('items.stock')}</th>
                  <th className={`${headCell} right-0 !z-20 w-16`}>
                    <span className="sr-only">{t('items.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.logicalRef}
                    onClick={openRow(`/items/${item.logicalRef}`)}
                    className="cursor-pointer bg-white hover:bg-slate-50 dark:bg-slate-950 dark:hover:bg-slate-900"
                  >
                    <td className={`${cell} pl-4`}>
                      <Thumbnail item={item} onOpen={showPhotos} />
                    </td>
                    <td className={`${cell} tabular-nums`}>{item.code}</td>
                    <td className={cell}>
                      <Link
                        to={`/items/${item.logicalRef}`}
                        className="font-medium text-slate-900 hover:text-emerald-600 dark:text-slate-100 dark:hover:text-emerald-400"
                      >
                        {item.name}
                      </Link>
                      {item.isActive ? null : (
                        <span className="ml-2">
                          <StatusBadge isActive={false} label={t('items.inactive')} />
                        </span>
                      )}
                    </td>
                    <td className={cell}>{item.groupCode}</td>
                    <td className={cell}>{item.specode}</td>
                    <td className={`${cell} text-right tabular-nums`}>
                      {number.format(item.generalOnhand)}
                    </td>
                    <td className={`${cell} sticky right-0 bg-inherit text-right`}>
                      <RowActions
                        item={item}
                        onCard={() => setCardOf(item.logicalRef)}
                        onStocks={() => setStocksOf(item)}
                        onPhotos={showPhotos}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <LoadMore
              hasNextPage={itemsQuery.hasNextPage}
              isFetching={itemsQuery.isFetchingNextPage}
              isError={itemsQuery.isFetchNextPageError}
              onLoadMore={loadMore}
            />
          </>
        )}
      </ListScroll>

      <FilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={t('items.filters')}
        onClear={() => {
          setDraft(EMPTY_ITEM_FILTERS);
          setFilters(EMPTY_ITEM_FILTERS);
          setFilterOpen(false);
        }}
        onApply={() => {
          setFilters(draft);
          setFilterOpen(false);
        }}
      >
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t('items.group')}
          <select
            value={draft.groupCode}
            onChange={(event) => setDraft({ ...draft, groupCode: event.target.value })}
            className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base font-normal normal-case tracking-normal text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">{t('items.filterAll')}</option>
            {/* The chosen group stays listed while the list is still loading. */}
            {draft.groupCode && !groupsQuery.data ? (
              <option value={draft.groupCode}>{draft.groupCode}</option>
            ) : null}
            {groupsQuery.data?.items.map((group) => (
              <option key={group.code} value={group.code}>
                {group.code} ({formatNumber(group.itemCount, locale)})
              </option>
            ))}
          </select>
        </label>

        {FILTER_GROUPS.map((group) => (
          <fieldset key={group.key}>
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t(group.labelKey)}
            </legend>
            {group.options.map(([value, labelKey]) => (
              <label
                key={value}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
              >
                <input
                  type="radio"
                  name={group.key}
                  checked={draft[group.key] === value}
                  onChange={() => setDraft({ ...draft, [group.key]: value })}
                  className="h-4 w-4 accent-emerald-400"
                />
                {t(labelKey)}
              </label>
            ))}
          </fieldset>
        ))}
      </FilterDrawer>

      <ItemStocksModal item={stocksOf} onClose={() => setStocksOf(null)} />
      <ItemPhotoViewer target={photosOf} onClose={() => setPhotosOf(null)} />
      <ItemCardModal
        open={cardOf !== null}
        title={t('items.card')}
        itemRef={cardOf}
        onClose={() => setCardOf(null)}
      />
      <BarcodeScanner />
    </AppShell>
  );
}

/** The photo itself opens the viewer; a card without one shows an empty box. */
function Thumbnail({ item, onOpen }: { item: Item; onOpen: (item: Item) => void }) {
  const { t } = useTranslation();
  // Grey while a photo is on its way; the "no photo" picture only when there is none.
  const loading = (
    <span aria-hidden="true" className="block h-full w-full bg-slate-100 dark:bg-slate-800" />
  );

  return item.mainImageFileId ? (
    <button
      type="button"
      onClick={() => onOpen(item)}
      aria-label={`${t('items.enlarge')}: ${item.name}`}
      className="h-14 w-14 flex-shrink-0 cursor-zoom-in overflow-hidden rounded-lg"
    >
      <AuthenticatedImage
        path={itemImagePath(item.mainImageFileId, 'small')}
        alt=""
        className="h-full w-full object-cover"
        fallback={loading}
      />
    </button>
  ) : (
    <NoPhoto className="h-14 w-14 flex-shrink-0 rounded-lg" />
  );
}

/**
 * The three-dot menu at the end of a row. The menu is drawn over the page: inside the
 * scrolling list the sticky cells of the rows below would cover it.
 */
function RowActions({
  item,
  onCard,
  onStocks,
  onPhotos,
}: {
  item: Item;
  onCard: () => void;
  onStocks: () => void;
  onPhotos: (item: Item) => void;
}) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const entry =
    'block min-h-[44px] w-full px-4 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800';
  const close = () => setAnchor(null);

  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          const button = event.currentTarget.getBoundingClientRect();
          const height = item.mainImageFileId ? 144 : 100;
          setAnchor({
            // Above the button when there is no room under it.
            top: button.bottom + height > window.innerHeight ? button.top - height : button.bottom,
            right: window.innerWidth - button.right,
          });
        }}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        aria-label={`${t('items.actions')}: ${item.code}`}
        className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        ⋮
      </button>
      {anchor
        ? createPortal(
            <div onKeyDown={(event) => (event.key === 'Escape' ? close() : undefined)}>
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={close}
                onWheel={close}
                onTouchMove={close}
                className="fixed inset-0 z-20 cursor-default"
              />
              <div
                role="menu"
                style={anchor}
                className="fixed z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <button
                  type="button"
                  role="menuitem"
                  autoFocus
                  className={entry}
                  onClick={() => {
                    close();
                    onCard();
                  }}
                >
                  {t('items.card')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={entry}
                  onClick={() => {
                    close();
                    onStocks();
                  }}
                >
                  {t('items.stocks')}
                </button>
                {/* Only for a card that has photos; opens the viewer, not the item page. */}
                {item.mainImageFileId ? (
                  <button
                    type="button"
                    role="menuitem"
                    className={entry}
                    onClick={() => {
                      close();
                      onPhotos(item);
                    }}
                  >
                    {t('items.photos')}
                  </button>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
