import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { exportStoreDashboard, type StoreDashboardExportRequest } from '../api/store-dashboard';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation } from '../i18n/locale-store';
import { ApiError } from '../lib/api-client';
import { saveFile } from '../lib/save-file';
import { PasswordConfirmModal } from './PasswordConfirmModal';

function isPasswordProblem(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 429 || error.body?.code === 'AUTH_PASSWORD_CONFIRMATION_FAILED')
  );
}

/**
 * "Download Excel" for one store KPI: asks for the person's own password, then saves the file
 * the dashboard's current view describes (ADR-059, ADR-071).
 */
export function StoreKpiExportButton({ request }: { request: StoreDashboardExportRequest }) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const exportMutation = useMutation({
    mutationFn: (password: string) => exportStoreDashboard({ ...request, password, lang: locale }),
    onSuccess: (file) => {
      saveFile(file.blob, file.fileName ?? `${request.code}.xlsx`);
      setOpen(false);
    },
    onError: (error: unknown) => {
      if (isPasswordProblem(error)) {
        setPasswordError(
          error instanceof ApiError && error.status === 429
            ? localizeApiError(error, t)
            : t('passwordConfirm.wrong'),
        );
        return;
      }

      setOpen(false);
    },
  });

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPasswordError(null);
          setOpen(true);
        }}
        className="flex h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-emerald-300"
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t('storeDashboard.exportButton')}
      </button>

      {open ? (
        <PasswordConfirmModal
          title={t('storeDashboard.exportTitle')}
          message={t('storeDashboard.exportPasswordMessage')}
          confirmLabel={t('storeDashboard.exportConfirm')}
          tone="primary"
          pending={exportMutation.isPending}
          error={passwordError}
          onClose={() => setOpen(false)}
          onConfirm={(password) => {
            setPasswordError(null);
            return exportMutation.mutateAsync(password);
          }}
        />
      ) : null}

      {exportMutation.isError && !open ? (
        <p role="alert" className="text-xs text-red-500 dark:text-red-400">
          {localizeApiError(exportMutation.error, t, 'storeDashboard.exportError')}
        </p>
      ) : null}
    </>
  );
}
