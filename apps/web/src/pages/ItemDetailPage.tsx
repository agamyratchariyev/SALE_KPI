import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import {
  addItemImage,
  deleteItemImage,
  getItem,
  ITEM_IMAGE_TYPES,
  MAX_ITEM_IMAGES,
  replaceItemImage,
  updateItemImage,
} from '../api/items';
import { AppShell } from '../components/AppShell';
import { ItemCharacteristicList } from '../components/ItemCharacteristicList';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { ImageCropper } from '../components/ImageCropper';
import { NoPhoto, ProgressiveImage } from '../components/ItemImage';
import { ItemPhotoViewer } from '../components/ItemPhotoViewer';
import { ItemStockList } from '../components/ItemStockList';
import { Modal } from '../components/Modal';
import { RecordInfoButton } from '../components/RecordInfo';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation } from '../i18n/locale-store';
import { useCan } from '../lib/permissions';
import { confirmAction } from '../store/confirm-store';
import type { ItemDetail, ItemImage, ItemImageType } from '../types/api';

/** The largest side of the square the cropper sends (ADR-079). */
const PHOTO_MAX_SIDE = 3000;
const PHOTO_MAX_BYTES = 4.5 * 1024 * 1024;

/** The chosen file waiting to be cropped; `replace` is the photo it will take the place of. */
interface CropTarget {
  src: string;
  replace: ItemImage | null;
}

export function ItemDetailPage() {
  const { t, locale } = useTranslation();
  const itemRef = Number(useParams().itemRef);
  const queryClient = useQueryClient();
  const canEdit = useCan('item_images', 'update');
  const canSeePrice = useCan('item_prices', 'read');
  const fileInput = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<ItemImage | null>(null);
  const [crop, setCrop] = useState<CropTarget | null>(null);
  const [newType, setNewType] = useState<ItemImageType>('NORMAL');
  const [viewing, setViewing] = useState<string | null>(null);
  const [managedId, setManagedId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'stocks' ? 'stocks' : 'general';
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['items', 'detail', itemRef],
    queryFn: () => getItem(itemRef),
  });
  const item = query.data;
  // Read from the loaded card, so the panel follows a change of type or main photo.
  const managed = item?.images.find((image) => image.id === managedId) ?? null;

  const change = useMutation({
    mutationFn: (action: () => Promise<ItemDetail>) => action(),
    onMutate: () => setError(null),
    onSuccess: (next) => {
      queryClient.setQueryData(['items', 'detail', itemRef], next);
      void queryClient.invalidateQueries({ queryKey: ['items', 'list'] });
      setCrop(null);
    },
    onError: (failure: unknown) => {
      setError(localizeApiError(failure, t, 'items.errorSaving'));
    },
  });

  useEffect(() => {
    const src = crop?.src;
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [crop]);

  function chooseFile(replace: ItemImage | null) {
    replaceRef.current = replace;
    setManagedId(null);
    fileInput.current?.click();
  }

  async function remove(image: ItemImage) {
    setManagedId(null);
    const confirmed = await confirmAction({
      message: t('items.confirmDelete'),
      confirmLabel: t('items.delete'),
      tone: 'danger',
    });

    if (confirmed) {
      change.mutate(() => deleteItemImage(itemRef, image.id));
    }
  }

  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const details = item
    ? [
        [t('items.code'), item.code],
        [t('items.name2'), item.name2],
        [t('items.group'), item.groupCode],
        [t('items.specode'), item.specode],
        [t('items.specode2'), item.specode2],
        [t('items.specode3'), item.specode3],
        [t('items.specode4'), item.specode4],
        [t('items.specode5'), item.specode5],
        ...(canSeePrice
          ? [[t('items.priceTmt'), item.price === null ? '—' : number.format(item.price)]]
          : []),
        [t('items.totalStock'), number.format(item.generalOnhand)],
      ].filter(([, value]) => value)
    : [];

  const actionButton =
    'min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200';
  const errorBox = error ? (
    <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
      {error}
    </p>
  ) : null;

  return (
    <AppShell
      title={item?.name ?? t('items.title')}
      breadcrumbs={[
        { label: t('common.home'), to: '/leaderboard' },
        { label: t('items.title'), to: '/items' },
        { label: item?.code ?? '…' },
      ]}
    >
      {query.isError ? (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
          {localizeApiError(query.error, t, 'items.errorLoading')}
        </p>
      ) : !item ? (
        <p className="py-10 text-center text-sm text-slate-500">{t('items.loading')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {item.name}
            </h2>
            {item.isActive ? null : <p className="text-sm text-slate-500">{t('items.inactive')}</p>}
          </div>

          <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
            {(
              [
                ['general', t('items.tabGeneral')],
                ['stocks', t('items.stocks')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() =>
                  setSearchParams(value === 'general' ? {} : { tab: value }, { replace: true })
                }
                aria-current={tab === value ? 'page' : undefined}
                className={`-mb-px min-h-[44px] border-b-2 px-3 text-sm font-medium transition ${
                  tab === value
                    ? 'border-emerald-400 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'stocks' ? (
            <ItemStockList itemRef={itemRef} />
          ) : (
            <div className="flex flex-col gap-6">
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {details.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
                    <dd className="text-sm text-slate-900 dark:text-slate-100">{value}</dd>
                  </div>
                ))}
              </dl>

              <ItemCharacteristicList item={item} />

              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('items.photos')}{' '}
                  <span className="font-normal text-slate-500">
                    {item.images.length}/{MAX_ITEM_IMAGES}
                  </span>
                </h3>
                {crop || managed ? null : errorBox}
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {item.images.length === 0 ? (
                    <li>
                      <NoPhoto withLabel className="aspect-square w-full rounded-lg" />
                    </li>
                  ) : null}
                  {item.images.map((image) => (
                    <li key={image.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setViewing(image.fileId)}
                        aria-label={t('items.enlarge')}
                        className="relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800"
                      >
                        <ProgressiveImage
                          fileId={image.fileId}
                          variant="medium"
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                        {image.isMain ? (
                          <span className="absolute left-1 top-1 rounded-full bg-emerald-400 px-1.5 text-[10px] font-semibold leading-4 text-slate-950">
                            {t('items.main')}
                          </span>
                        ) : null}
                      </button>
                      <div className="flex items-center">
                        <span className="min-w-0 flex-1 truncate text-xs text-slate-500 dark:text-slate-400">
                          {t(`items.types.${image.type}`)}
                        </span>
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => {
                              setError(null);
                              setManagedId(image.id);
                            }}
                            aria-label={`${t('items.actions')}: ${t(`items.types.${image.type}`)}`}
                            className="flex h-11 w-8 flex-shrink-0 items-center justify-center rounded-lg text-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            ⋮
                          </button>
                        ) : (
                          <RecordInfoButton
                            tableName="item_images"
                            recordId={image.id}
                            title={`${item.code} · ${t(`items.types.${image.type}`)}`}
                          />
                        )}
                      </div>
                    </li>
                  ))}

                  {canEdit && item.images.length < MAX_ITEM_IMAGES ? (
                    <li>
                      <button
                        type="button"
                        onClick={() => chooseFile(null)}
                        disabled={change.isPending}
                        className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 px-1 text-center text-xs text-slate-500 transition hover:border-emerald-400 hover:text-emerald-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-400"
                      >
                        <span aria-hidden="true" className="text-2xl leading-none">
                          +
                        </span>
                        {t('items.addPhoto')}
                      </button>
                    </li>
                  ) : null}
                </ul>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    // Cleared so choosing the same file again still fires.
                    event.target.value = '';
                    if (file) {
                      setError(null);
                      setNewType('NORMAL');
                      setCrop({ src: URL.createObjectURL(file), replace: replaceRef.current });
                    }
                  }}
                />
              </section>
            </div>
          )}
        </div>
      )}

      <Modal
        open={crop !== null}
        onClose={() => setCrop(null)}
        title={crop?.replace ? t('items.replace') : t('items.addPhoto')}
        size="lg"
      >
        {crop ? (
          <div className="flex flex-col gap-3">
            {crop.replace ? null : (
              <label className="flex flex-col gap-1 text-sm">
                {t('items.type')}
                <select
                  value={newType}
                  onChange={(event) => setNewType(event.target.value as ItemImageType)}
                  className="h-11 rounded-lg border border-slate-300 bg-white px-2 text-base dark:border-slate-700 dark:bg-slate-900"
                >
                  {ITEM_IMAGE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(`items.types.${type}`)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {error ? (
              <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
                {error}
              </p>
            ) : null}
            <ImageCropper
              imageSrc={crop.src}
              shape="square"
              output={{
                maxSide: PHOTO_MAX_SIDE,
                maxBytes: PHOTO_MAX_BYTES,
              }}
              pending={change.isPending}
              onCancel={() => setCrop(null)}
              onCropped={(blob) => {
                const replace = crop.replace;
                change.mutate(() =>
                  replace
                    ? replaceItemImage(itemRef, replace.id, blob)
                    : addItemImage(itemRef, blob, newType),
                );
              }}
            />
          </div>
        ) : null}
      </Modal>

      <Modal
        open={managed !== null && item !== undefined}
        onClose={() => setManagedId(null)}
        title={managed ? t(`items.types.${managed.type}`) : ''}
        headerActions={
          managed && item ? (
            <RecordInfoButton
              tableName="item_images"
              recordId={managed.id}
              title={`${item.code} · ${t(`items.types.${managed.type}`)}`}
            />
          ) : null
        }
      >
        {managed ? (
          <div className="flex flex-col gap-2">
            {errorBox}
            <label className="flex flex-col gap-1 text-sm">
              {t('items.type')}
              <select
                value={managed.type}
                disabled={change.isPending}
                onChange={(event) => {
                  const type = event.target.value as ItemImageType;
                  change.mutate(() => updateItemImage(itemRef, managed.id, { type }));
                }}
                className="h-11 rounded-lg border border-slate-300 bg-white px-2 text-base dark:border-slate-700 dark:bg-slate-900"
              >
                {ITEM_IMAGE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`items.types.${type}`)}
                  </option>
                ))}
              </select>
            </label>
            {managed.isMain ? null : (
              <button
                type="button"
                disabled={change.isPending}
                onClick={() =>
                  change.mutate(() => updateItemImage(itemRef, managed.id, { isMain: true }))
                }
                className={actionButton}
              >
                {t('items.makeMain')}
              </button>
            )}
            <button
              type="button"
              disabled={change.isPending}
              onClick={() => chooseFile(managed)}
              className={actionButton}
            >
              {t('items.replace')}
            </button>
            <button
              type="button"
              disabled={change.isPending}
              onClick={() => void remove(managed)}
              className={`${actionButton} !text-red-500`}
            >
              {t('items.delete')}
            </button>
          </div>
        ) : null}
      </Modal>

      <ItemPhotoViewer
        target={viewing !== null && item ? { itemRef, name: item.name, fileId: viewing } : null}
        onClose={() => setViewing(null)}
      />
      <BarcodeScanner />
    </AppShell>
  );
}
