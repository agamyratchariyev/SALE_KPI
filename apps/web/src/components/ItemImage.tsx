import { itemImagePath } from '../api/items';
import { useTranslation } from '../i18n/locale-store';
import { AuthenticatedImage } from './AuthenticatedImage';

/** Shown for a card without a photo. A picture of nothing: it is never clickable. */
export function NoPhoto({
  className = '',
  withLabel = false,
}: {
  className?: string;
  withLabel?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <span
      role="img"
      aria-label={t('items.noPhoto')}
      title={t('items.noPhoto')}
      className={`flex flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={withLabel ? 'h-8 w-8' : 'h-6 w-6'}
      >
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <circle cx="8.5" cy="10" r="1.5" />
        <path d="m21 16-5-5-6 6M3 3l18 18" />
      </svg>
      {withLabel ? <span className="px-1 text-center text-xs">{t('items.noPhoto')}</span> : null}
    </span>
  );
}

/**
 * A medium or big photo for slow connections: the small copy is shown first, stretched and
 * blurred, until the sharp one has arrived.
 */
export function ProgressiveImage({
  fileId,
  variant,
  alt,
  className,
  load = true,
}: {
  fileId: string;
  variant: 'medium' | 'big';
  alt: string;
  className: string;
  /** False keeps the blurred preview and does not download the large copy yet. */
  load?: boolean;
}) {
  const preview = (
    <AuthenticatedImage
      path={itemImagePath(fileId, 'small')}
      alt={alt}
      className={`${className} blur-md`}
      fallback={
        <span aria-hidden="true" className="block h-full w-full animate-pulse bg-slate-500/20" />
      }
    />
  );

  return load ? (
    <AuthenticatedImage
      path={itemImagePath(fileId, variant)}
      alt={alt}
      className={className}
      fallback={preview}
    />
  ) : (
    preview
  );
}
