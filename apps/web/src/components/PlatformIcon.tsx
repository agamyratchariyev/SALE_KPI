/** Instagram and TikTok marks, drawn inline (no external assets, ADR-042). */
export function PlatformIcon({
  platform,
  className = 'h-5 w-5',
}: {
  platform: 'instagram' | 'tiktok';
  className?: string;
}) {
  if (platform === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.59-1.16-2.59-2.59 0-1.42 1.16-2.59 2.59-2.59.27 0 .53.04.78.12V9.19a5.7 5.7 0 0 0-.78-.05A5.73 5.73 0 0 0 3.89 14.9a5.73 5.73 0 0 0 5.74 5.73 5.73 5.73 0 0 0 5.73-5.73V9.4a7.35 7.35 0 0 0 4.3 1.38V7.69a4.27 4.27 0 0 1-2.06-1.87z" />
    </svg>
  );
}

/** Round badge with the platform mark, in the place a profile photo takes on the employee list. */
export function PlatformBadge({ platform }: { platform: 'instagram' | 'tiktok' }) {
  const background =
    platform === 'instagram'
      ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 text-white'
      : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900';

  return (
    <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full ${background}`}>
      <PlatformIcon platform={platform} className="h-4 w-4" />
    </span>
  );
}
