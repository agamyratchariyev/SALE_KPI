import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';

import { getItem, itemImagePath } from '../api/items';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation } from '../i18n/locale-store';
import { useScrollLock } from '../lib/use-scroll-lock';
import type { ItemImage } from '../types/api';
import { AuthenticatedImage } from './AuthenticatedImage';
import { ProgressiveImage } from './ItemImage';

export interface PhotoViewerTarget {
  itemRef: number;
  name: string;
  /** The photo that was clicked; the main photo without it. */
  fileId?: string | undefined;
}

const ZOOM = 2.5;

/**
 * The one way to look at an item photo (CLAUDE.md): full screen, every photo of that card,
 * swipe or arrows between them, thumbnails at the bottom, tap to zoom, Escape to close.
 */
export function ItemPhotoViewer({
  target,
  onClose,
}: {
  target: PhotoViewerTarget | null;
  onClose: () => void;
}) {
  return target ? createPortal(<Viewer target={target} onClose={onClose} />, document.body) : null;
}

function Viewer({ target, onClose }: { target: PhotoViewerTarget; onClose: () => void }) {
  const { t } = useTranslation();
  useScrollLock(true);

  const query = useQuery({
    queryKey: ['items', 'detail', target.itemRef],
    queryFn: () => getItem(target.itemRef),
  });
  const images = query.data?.images ?? [];
  const track = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const ready = images.length > 0;
  const current = images[Math.min(index, images.length - 1)];

  function show(next: number, behavior: ScrollBehavior = 'smooth') {
    const bounded = Math.max(0, Math.min(images.length - 1, next));
    setZoomed(false);
    setIndex(bounded);
    track.current?.scrollTo({ left: bounded * track.current.clientWidth, behavior });
  }

  // Opens on the clicked photo, without sliding past the ones before it.
  useLayoutEffect(() => {
    if (!ready) return;
    show(
      Math.max(
        0,
        images.findIndex((image) => image.fileId === target.fileId),
      ),
      'instant',
    );
    // Only when the photos arrive; later renders must not jump back.
  }, [ready]);

  useEffect(() => {
    closeButton.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') show(index - 1);
      if (event.key === 'ArrowRight') show(index + 1);
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const arrow =
    'absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-2xl text-white hover:bg-white/25 disabled:invisible sm:flex';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${t('items.photos')}: ${target.name}`}
      className="fixed inset-0 z-40 flex flex-col bg-black text-white"
    >
      <div className="flex items-center gap-3 px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{target.name}</p>
          {current ? (
            <p className="text-xs text-white/60">
              {index + 1} / {images.length} · {t(`items.types.${current.type}`)}
            </p>
          ) : null}
        </div>
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-2xl hover:bg-white/15"
        >
          ×
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        {query.isError ? (
          <p role="alert" className="p-6 text-center text-sm text-red-400">
            {localizeApiError(query.error, t, 'items.errorLoading')}
          </p>
        ) : !query.data ? (
          <p className="p-6 text-center text-sm text-white/60">{t('common.loading')}</p>
        ) : !ready ? (
          <p className="p-6 text-center text-sm text-white/60">{t('items.noPhotos')}</p>
        ) : null}

        <div
          ref={track}
          onScroll={(event) => {
            const element = event.currentTarget;
            if (zoomed || element.clientWidth === 0) return;
            setIndex(Math.round(element.scrollLeft / element.clientWidth));
          }}
          className={`flex h-full snap-x snap-mandatory [scrollbar-width:none] ${
            zoomed ? 'overflow-hidden' : 'overflow-x-auto overflow-y-hidden'
          }`}
        >
          {images.map((image, position) => (
            <Slide
              key={image.id}
              image={image}
              alt={target.name}
              // On a slow line only the photo in view and its neighbours are downloaded.
              load={Math.abs(position - index) <= 1}
              zoomed={zoomed && position === index}
              onToggleZoom={() => setZoomed((value) => !value)}
            />
          ))}
        </div>

        {images.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => show(index - 1)}
              disabled={index === 0}
              aria-label={t('items.previousPhoto')}
              className={`${arrow} left-3`}
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => show(index + 1)}
              disabled={index === images.length - 1}
              aria-label={t('items.nextPhoto')}
              className={`${arrow} right-3`}
            >
              ›
            </button>
          </>
        ) : null}
      </div>

      <div className="flex justify-center gap-2 overflow-x-auto px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {images.map((image, position) => (
          <button
            key={image.id}
            type="button"
            onClick={() => show(position)}
            aria-label={`${position + 1} / ${images.length}`}
            aria-current={position === index}
            className={`h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg border-2 ${
              position === index ? 'border-emerald-400' : 'border-transparent opacity-50'
            }`}
          >
            <AuthenticatedImage
              path={itemImagePath(image.fileId, 'small')}
              alt=""
              className="h-full w-full object-cover"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/** One photo. Zoomed it is larger than the screen: fingers pan it, a mouse steers it. */
function Slide({
  image,
  alt,
  load,
  zoomed,
  onToggleZoom,
}: {
  image: ItemImage;
  alt: string;
  load: boolean;
  zoomed: boolean;
  onToggleZoom: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const point = useRef({ x: 0.5, y: 0.5 });

  function remember(event: MouseEvent) {
    const bounds = box.current!.getBoundingClientRect();
    point.current = {
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
    };
  }

  function centre() {
    const element = box.current;
    if (!element) return;
    element.scrollLeft = point.current.x * (element.scrollWidth - element.clientWidth);
    element.scrollTop = point.current.y * (element.scrollHeight - element.clientHeight);
  }

  useLayoutEffect(() => {
    if (zoomed) centre();
  }, [zoomed]);

  return (
    <div
      ref={box}
      onClick={(event) => {
        remember(event);
        onToggleZoom();
      }}
      onMouseMove={(event) => {
        if (!zoomed) return;
        remember(event);
        centre();
      }}
      className={`h-full w-full flex-shrink-0 snap-center overscroll-contain [scrollbar-width:none] ${
        zoomed ? 'cursor-zoom-out overflow-auto' : 'cursor-zoom-in overflow-hidden'
      }`}
    >
      <div
        className="h-full w-full"
        // A square like the photo itself, so zooming never pans into empty bars.
        style={
          zoomed
            ? { width: `${ZOOM * 100}vmin`, height: `${ZOOM * 100}vmin`, margin: '0 auto' }
            : undefined
        }
      >
        {/* The big copy also when zoomed: the original has no watermark. */}
        <ProgressiveImage
          fileId={image.fileId}
          variant="big"
          load={load}
          alt={alt}
          className="h-full w-full object-contain"
        />
      </div>
    </div>
  );
}
