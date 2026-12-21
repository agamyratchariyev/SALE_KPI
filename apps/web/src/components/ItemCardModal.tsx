import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { getItem } from '../api/items';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation } from '../i18n/locale-store';
import type { ItemDetail } from '../types/api';
import { ItemCharacteristicList } from './ItemCharacteristicList';
import { useCan } from '../lib/permissions';
import { NoPhoto, ProgressiveImage } from './ItemImage';
import { ItemPhotoViewer } from './ItemPhotoViewer';
import { ItemStockList } from './ItemStockList';
import { Modal } from './Modal';
import { Spinner } from './Spinner';

/**
 * The item card in a dialog: photo on top, then the short facts (ADR-079). Opened from the row
 * menu of the item list and by a barcode scan.
 */
export function ItemCardModal({
  open,
  title,
  itemRef,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  /** Null while there is no card to show; `children` then says why. */
  itemRef: number | null;
  onClose: () => void;
  children?: ReactNode;
}) {
  // Kept as the card it was opened for, so another card never starts with the viewer open.
  const [viewingRef, setViewingRef] = useState<number | null>(null);
  const viewing = open && itemRef !== null && viewingRef === itemRef;

  const query = useQuery({
    queryKey: ['items', 'detail', itemRef],
    queryFn: () => getItem(itemRef!),
    enabled: open && itemRef !== null,
  });
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return undefined;

    function onKey(event: KeyboardEvent) {
      // An open photo viewer takes Escape first.
      if (event.key === 'Escape' && !viewing) onClose();
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, viewing, onClose]);

  const close = () => {
    setViewingRef(null);
    onClose();
  };

  return (
    <>
      <Modal open={open} onClose={close} title={title} size="md">
        <div className="flex flex-col gap-4">
          {children}
          {itemRef === null ? null : query.isError ? (
            <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
              {localizeApiError(query.error, t, 'items.errorLoading')}
            </p>
          ) : !query.data ? (
            <CardSpinner />
          ) : (
            <Card item={query.data} onViewPhotos={() => setViewingRef(itemRef)} onOpen={close} />
          )}
        </div>
      </Modal>
      <ItemPhotoViewer
        target={viewing && query.data ? { itemRef, name: query.data.name } : null}
        onClose={() => setViewingRef(null)}
      />
    </>
  );
}

export function CardSpinner() {
  const { t } = useTranslation();

  return (
    <div role="status" className="flex justify-center py-12">
      <Spinner />
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}

function Card({
  item,
  onViewPhotos,
  onOpen,
}: {
  item: ItemDetail;
  onViewPhotos: () => void;
  onOpen: () => void;
}) {
  const { t, locale } = useTranslation();
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const canSeePrice = useCan('item_prices', 'read');
  const attributes = [item.groupCode, item.specode2, item.specode3, item.specode4, item.specode5]
    .filter(Boolean)
    .join(' · ');
  const box = 'min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700';

  return (
    <div className="flex flex-col gap-4">
      {item.mainImageFileId ? (
        <button
          type="button"
          onClick={onViewPhotos}
          aria-label={`${t('items.enlarge')}: ${item.name}`}
          className="relative block aspect-square w-full flex-shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800"
        >
          <ProgressiveImage
            fileId={item.mainImageFileId}
            variant="medium"
            alt={item.name}
            className="h-full w-full object-cover"
          />
          {item.images.length > 1 ? (
            <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
              {item.images.length}
            </span>
          ) : null}
        </button>
      ) : (
        <NoPhoto withLabel className="aspect-square w-full flex-shrink-0 rounded-xl" />
      )}

      <div>
        <h3 className="text-lg font-semibold leading-tight text-slate-900 dark:text-slate-100">
          {item.name}
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {item.code}
          {item.isActive ? '' : ` · ${t('items.inactive')}`}
        </p>
        {attributes ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{attributes}</p>
        ) : null}
      </div>

      <div className="flex gap-2">
        {canSeePrice ? (
          <div className={box}>
            <p className="text-xs text-slate-500">{t('items.priceTmt')}</p>
            <p
              className={`truncate text-2xl font-bold tabular-nums ${item.price === null ? 'text-slate-400' : ''}`}
            >
              {item.price === null ? '—' : number.format(item.price)}
            </p>
          </div>
        ) : null}
        {item.specode ? (
          <div className={box}>
            <p className="text-xs text-slate-500">{t('items.specode')}</p>
            <p className="truncate text-2xl font-bold">{item.specode}</p>
          </div>
        ) : null}
        <div className={box}>
          <p className="text-xs text-slate-500">{t('items.totalStock')}</p>
          <p className="text-2xl font-bold tabular-nums">{number.format(item.generalOnhand)}</p>
        </div>
      </div>

      <ItemCharacteristicList item={item} />

      <ItemStockList itemRef={item.logicalRef} />

      <Link
        to={`/items/${item.logicalRef}`}
        onClick={onOpen}
        className="flex h-11 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-sm font-semibold text-slate-950 hover:bg-emerald-300"
      >
        {t('items.openItem')}
      </Link>
    </div>
  );
}
