import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';

import {
  EMPTY_FILTER_VALUE,
  getItemAttributes,
  getItemCharacteristics,
  ITEM_ATTRIBUTE_FIELDS,
  itemImagePath,
  listItems,
  type ItemListQuery,
} from '../api/items';
import { listItemGroups } from '../api/item-groups';
import { AppShell } from '../components/AppShell';
import { AuthenticatedImage } from '../components/AuthenticatedImage';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { FilterChecklist } from '../components/FilterChecklist';
import { ItemCardModal } from '../components/ItemCardModal';
import { ColumnsControl } from '../components/ColumnsControl';
import { NoPhoto } from '../components/ItemImage';
import { ItemPhotoViewer, type PhotoViewerTarget } from '../components/ItemPhotoViewer';
import { ItemStocksModal } from '../components/ItemStocksModal';
import { ListScroll, LoadMore } from '../components/ListScroll';
import { FilterDrawer, ListToolbar } from '../components/ListToolbar';
import { StatusBadge } from '../components/StatusBadge';
import { localizeApiError } from '../i18n/api-errors';
import { formatNumber } from '../i18n/formatters';
import { useTranslation, type TranslationKey } from '../i18n/locale-store';
import { itemColumns, type ItemColumn } from '../lib/item-columns';
import { useCan } from '../lib/permissions';
import { useRowLink } from '../lib/row-link';
import { useItemCharacteristics } from '../lib/use-item-characteristics';
import { useTableColumns, type ColumnChoice } from '../lib/use-table-columns';
import { EMPTY_ITEM_FILTERS, useItemListStore, type ItemFilters } from '../store/item-list-store';
import type { Item, ItemAttributeField } from '../types/api';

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

const ATTRIBUTE_LABELS: Record<ItemAttributeField, TranslationKey> = {
  specode: 'items.specode',
  specode2: 'items.specode2',
  specode3: 'items.specode3',
  specode4: 'items.specode4',
  specode5: 'items.specode5',
};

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
  const attributes: Partial<Record<ItemAttributeField, string[]>> = {};

  for (const field of ITEM_ATTRIBUTE_FIELDS) {
    const values = filters.attributes[field];

    if (values && values.length > 0) {
      attributes[field] = values;
    }
  }

  const characteristics = Object.entries(filters.characteristics).flatMap(([ref, values]) =>
    values.map((value) =>
      value === EMPTY_FILTER_VALUE ? `${ref}:0` : `${ref}:${value.split(':')[0]}`,
    ),
  );

  const marks = filters.marks.map((value) =>
    value === EMPTY_FILTER_VALUE ? '0' : value.slice(0, value.indexOf(':')),
  );

  return {
    ...(marks.length > 0 ? { marks } : {}),
    ...(characteristics.length > 0 ? { characteristics } : {}),
    ...attributes,
    ...(filters.groupCodes.length > 0 ? { groupCodes: filters.groupCodes } : {}),
    ...(filters.stock === 'all' ? {} : { inStock: filters.stock === 'with' }),
    ...(filters.photo === 'all' ? {} : { hasImage: filters.photo === 'with' }),
    ...(filters.status === 'all' ? {} : { isActive: filters.status === 'active' }),
  };
}

const ITEM_DEFAULTS = ['photo', 'name', 'code', 'group', 'mark', 'specode', 'price', 'stock'];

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
  const attributesQuery = useQuery({
    queryKey: ['items', 'attributes', draft.groupCodes],
    queryFn: () => getItemAttributes(draft.groupCodes),
    enabled: filterOpen,
    placeholderData: keepPreviousData,
  });
  const characteristicsQuery = useQuery({
    queryKey: ['items', 'characteristics', draft.groupCodes],
    queryFn: () => getItemCharacteristics(draft.groupCodes),
    enabled: filterOpen,
    placeholderData: keepPreviousData,
  });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const filterCount = Object.keys(toQuery(filters)).length;
  const characteristics = useItemCharacteristics();
  const canSeePrice = useCan('item_prices', 'read');
  const columns = itemColumns(t, number, characteristics, canSeePrice);
  // `photo` and `name` are drawn here, the rest come from `columns`.
  const choices: ColumnChoice[] = [
    { id: 'photo', label: t('items.photo') },
    { id: 'name', label: t('items.name'), required: true },
    ...columns,
  ];
  const tableColumns = useTableColumns('items', choices, ITEM_DEFAULTS).map((choice) => choice.id);
  const shown = tableColumns.flatMap((id) => columns.filter((column) => column.id === id));
  const showPhoto = tableColumns.includes('photo');
  const columnsControl = (className?: string) => (
    <ColumnsControl
      table="items"
      columns={choices}
      defaults={ITEM_DEFAULTS}
      className={className}
    />
  );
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
      <div className="flex items-center justify-between gap-2 px-4 pb-1">
        <p aria-live="polite" className="text-xs text-slate-500 dark:text-slate-400">
          {total === undefined
            ? ' '
            : t('items.totalCount', { count: formatNumber(total, locale) })}
        </p>
        {/* Phones have no table header to hold it. */}
        {columnsControl('md:hidden')}
      </div>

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
                  {showPhoto ? <Thumbnail item={item} onOpen={showPhotos} /> : null}
                  <Link
                    to={`/items/${item.logicalRef}`}
                    className="flex min-h-[72px] min-w-0 flex-1 flex-col justify-center py-2"
                  >
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.name}
                    </span>
                    <CardFacts item={item} columns={shown} />
                    {item.isActive ? null : (
                      <span className="block text-xs text-slate-500">{t('items.inactive')}</span>
                    )}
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
                  {tableColumns.map((id, index) => {
                    const column = columns.find((other) => other.id === id);

                    return (
                      <th
                        key={id}
                        className={`${headCell} whitespace-nowrap ${index === 0 ? 'pl-4' : ''} ${
                          column?.numeric ? 'text-right' : ''
                        }`}
                      >
                        {column?.label ?? t(id === 'photo' ? 'items.photo' : 'items.name')}
                      </th>
                    );
                  })}
                  <th className={`${headCell} right-0 !z-20 w-16 !py-0 text-right`}>
                    <span className="sr-only">{t('items.actions')}</span>
                    {columnsControl()}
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
                    {tableColumns.map((id, index) => {
                      const edge = index === 0 ? 'pl-4' : '';

                      if (id === 'photo') {
                        return (
                          <td key={id} className={`${cell} ${edge}`}>
                            <Thumbnail item={item} onOpen={showPhotos} />
                          </td>
                        );
                      }

                      if (id === 'name') {
                        return (
                          <td key={id} className={`${cell} min-w-48 ${edge}`}>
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
                        );
                      }

                      const column = columns.find((other) => other.id === id)!;
                      const value = column.value(item);

                      return (
                        <td
                          key={id}
                          className={`${cell} ${edge} ${column.numeric ? 'text-right tabular-nums' : ''}`}
                        >
                          {value ??
                            (column.missing ? (
                              <span className="italic text-slate-400">{column.missing}</span>
                            ) : null)}
                        </td>
                      );
                    })}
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
        {/* Within a section any ticked value matches; every section with a tick must match. */}
        <FilterChecklist
          title={t('items.group')}
          defaultOpen
          options={[
            ...(attributesQuery.data?.ungroupedCount
              ? [{ value: EMPTY_FILTER_VALUE, count: attributesQuery.data.ungroupedCount }]
              : []),
            ...(groupsQuery.data?.items.map((group) => ({
              value: group.code,
              count: group.itemCount,
            })) ?? []),
          ]}
          selected={draft.groupCodes}
          onChange={(groupCodes) => setDraft({ ...draft, groupCodes })}
        />

        <FilterChecklist
          title={t('items.mark')}
          options={
            attributesQuery.data?.marks.map((mark) =>
              mark.markRef === 0
                ? { value: EMPTY_FILTER_VALUE, count: mark.itemCount }
                : {
                    value: `${mark.markRef}:${mark.name}`,
                    label: mark.name,
                    count: mark.itemCount,
                  },
            ) ?? []
          }
          labelOf={(value) => value.slice(value.indexOf(':') + 1)}
          selected={draft.marks}
          onChange={(marks) => setDraft({ ...draft, marks })}
        />

        {/* Logo characteristics: only those some card carries, so the list follows Tiger. */}
        {characteristicsQuery.data?.characteristics.length ? (
          <div>
            {characteristicsQuery.data.characteristics.map((entry) => (
              <FilterChecklist
                key={entry.characteristicRef}
                title={entry.name}
                options={[
                  ...(entry.emptyCount > 0
                    ? [{ value: EMPTY_FILTER_VALUE, count: entry.emptyCount }]
                    : []),
                  ...entry.values.map((value) => ({
                    value: `${value.valueRef}:${value.label}`,
                    label: value.label,
                    count: value.itemCount,
                  })),
                ]}
                labelOf={(value) => value.slice(value.indexOf(':') + 1)}
                selected={draft.characteristics[entry.characteristicRef] ?? []}
                onChange={(values) =>
                  setDraft({
                    ...draft,
                    characteristics: {
                      ...draft.characteristics,
                      [entry.characteristicRef]: values,
                    },
                  })
                }
              />
            ))}
          </div>
        ) : null}

        {/* One choice each: a row of buttons, all the choices in sight. */}
        {FILTER_GROUPS.map((group) => (
          <fieldset key={group.key}>
            <legend className="mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              {t(group.labelKey)}
            </legend>
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
              {group.options.map(([value, labelKey]) => (
                <label key={value} className="flex flex-1 cursor-pointer">
                  <input
                    type="radio"
                    name={group.key}
                    checked={draft[group.key] === value}
                    onChange={() => setDraft({ ...draft, [group.key]: value })}
                    className="peer sr-only"
                  />
                  <span className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg px-1 text-center text-xs leading-tight text-slate-600 peer-checked:bg-white peer-checked:font-semibold peer-checked:text-emerald-700 peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-400 dark:text-slate-300 dark:peer-checked:bg-slate-700 dark:peer-checked:text-emerald-300">
                    {t(labelKey)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <div>
          {ITEM_ATTRIBUTE_FIELDS.map((field) => (
            <FilterChecklist
              key={field}
              title={t(ATTRIBUTE_LABELS[field])}
              options={
                attributesQuery.data?.[field].map((entry) => ({
                  value: entry.value,
                  count: entry.itemCount,
                })) ?? []
              }
              selected={draft.attributes[field] ?? []}
              onChange={(values) =>
                setDraft({ ...draft, attributes: { ...draft.attributes, [field]: values } })
              }
            />
          ))}
        </div>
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

/** The chosen facts under the name on a phone card. */
function CardFacts({ item, columns }: { item: Item; columns: ItemColumn[] }) {
  return (
    <span className="block text-xs text-slate-500 dark:text-slate-400">
      {columns
        .flatMap((column) => {
          const value = column.value(item) ?? column.missing;

          // The code says what it is; everything else carries its name.
          if (!value) return [];
          return [column.id === 'code' ? value : `${column.label}: ${value}`];
        })
        .join(' · ')}
    </span>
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
