import { useQuery } from '@tanstack/react-query';

import { getItemStocks } from '../api/items';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation } from '../i18n/locale-store';

/** Stock of one item card in every warehouse (ADR-079). */
export function ItemStockList({ itemRef }: { itemRef: number }) {
  const { t, locale } = useTranslation();
  const query = useQuery({
    queryKey: ['items', 'stocks', itemRef],
    queryFn: () => getItemStocks(itemRef),
  });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

  if (query.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
        {localizeApiError(query.error, t, 'items.errorLoading')}
      </p>
    );
  }

  if (!query.data) {
    return <p className="py-6 text-center text-sm text-slate-500">{t('items.loading')}</p>;
  }

  return (
    <dl className="divide-y divide-slate-200 dark:divide-slate-800">
      {query.data.warehouses.map((warehouse) => (
        <div key={warehouse.warehouseNr} className="flex justify-between gap-3 py-2.5 text-sm">
          <dt className="min-w-0 truncate text-slate-700 dark:text-slate-300">
            {warehouse.warehouseName}
          </dt>
          <dd
            className={`tabular-nums ${
              warehouse.onhand === 0
                ? 'text-slate-400 dark:text-slate-500'
                : 'font-semibold text-slate-900 dark:text-slate-100'
            }`}
          >
            {number.format(warehouse.onhand)}
          </dd>
        </div>
      ))}
      <div className="flex justify-between gap-3 py-3 text-sm font-semibold">
        <dt>{t('items.totalStock')}</dt>
        <dd className="tabular-nums">{number.format(query.data.generalOnhand)}</dd>
      </div>
    </dl>
  );
}
