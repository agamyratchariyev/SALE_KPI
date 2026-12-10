import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

import { useTranslation } from '../i18n/locale-store';

/** Where each list was left, so coming back from a row does not start at the top again. */
const positions = new Map<string, number>();

/**
 * The only scrolling part of a list page inside `AppShell fillHeight`: the breadcrumb and the
 * toolbar above it stay put, and a table's sticky header and action column stick to its edges.
 */
export function ListScroll({
  memoryKey,
  children,
}: {
  /** Names the list and its search, filters and order; a new key starts at the top. */
  memoryKey: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = positions.get(memoryKey) ?? 0;
  }, [memoryKey]);

  return (
    <div
      ref={ref}
      data-page-scroll
      data-list-scroll
      onScroll={(event) => positions.set(memoryKey, event.currentTarget.scrollTop)}
      // `relative` keeps absolute children (sr-only labels) from stretching the document.
      className="relative min-h-0 flex-1 overflow-auto overscroll-contain"
    >
      {children}
    </div>
  );
}

/** Asks for the next page shortly before the end of the list scrolls into view. */
export function LoadMore({
  hasNextPage,
  isFetching,
  isError,
  onLoadMore,
}: {
  hasNextPage: boolean;
  isFetching: boolean;
  /** The last request failed: wait for the user instead of asking again in a loop. */
  isError: boolean;
  onLoadMore: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = ref.current;
    if (!sentinel || !hasNextPage || isFetching || isError) return undefined;

    // Re-observed after every page, so a screen the page did not fill asks again.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMore();
      },
      { root: sentinel.closest('[data-list-scroll]'), rootMargin: '0px 0px 400px 0px' },
    );
    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [hasNextPage, isFetching, isError, onLoadMore]);

  return (
    <>
      <div ref={ref} className="h-1" />
      {isFetching ? (
        <p className="py-4 text-center text-xs text-slate-500">{t('common.loading')}</p>
      ) : isError && hasNextPage ? (
        <div className="flex justify-center py-3">
          <button
            type="button"
            onClick={onLoadMore}
            className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-medium dark:border-slate-700"
          >
            {t('common.retry')}
          </button>
        </div>
      ) : null}
    </>
  );
}
