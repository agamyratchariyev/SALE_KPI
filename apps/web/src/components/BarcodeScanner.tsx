import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { findItemsByBarcode } from '../api/items';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation } from '../i18n/locale-store';
import { useBarcodeScanner } from '../lib/use-barcode-scanner';
import { CardSpinner, ItemCardModal } from './ItemCardModal';

/**
 * Put on the item screens: a barcode read by a scanner opens the card of that item, wherever
 * the focus is (ADR-079).
 */
export function BarcodeScanner() {
  const { t } = useTranslation();
  const [code, setCode] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ['items', 'barcode', code],
    queryFn: () => findItemsByBarcode(code!),
    enabled: code !== null,
  });

  useBarcodeScanner((scanned) => {
    setChosen(null);
    setCode(scanned);
    // The same label read again asks again: stock may have changed.
    if (scanned === code) void query.refetch();
  });

  const items = query.data?.items ?? [];
  const item = items.find((candidate) => candidate.logicalRef === chosen) ?? items[0] ?? null;

  return (
    <ItemCardModal
      open={code !== null}
      title={`${t('items.barcode')}: ${code}`}
      itemRef={item?.logicalRef ?? null}
      onClose={() => setCode(null)}
    >
      {query.isError ? (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
          {localizeApiError(query.error, t, 'items.errorLoading')}
        </p>
      ) : query.isLoading ? (
        <CardSpinner />
      ) : !item ? (
        <p role="alert" className="py-10 text-center text-sm text-slate-500">
          {t('items.barcodeNotFound')}
        </p>
      ) : items.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {items.map((candidate) => (
            <button
              key={candidate.logicalRef}
              type="button"
              onClick={() => setChosen(candidate.logicalRef)}
              aria-pressed={candidate.logicalRef === item.logicalRef}
              className={`min-h-[44px] rounded-lg border px-3 text-sm font-medium ${
                candidate.logicalRef === item.logicalRef
                  ? 'border-emerald-400 bg-emerald-400/10'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {candidate.code}
            </button>
          ))}
        </div>
      ) : null}
    </ItemCardModal>
  );
}
