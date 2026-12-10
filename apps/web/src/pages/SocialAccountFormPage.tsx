import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { listEmployees } from '../api/employees';
import {
  createSocialAccount,
  deactivateSocialAccount,
  getSocialAccount,
  updateSocialAccount,
} from '../api/social-accounts';
import { AppShell } from '../components/AppShell';
import { FormField, formInputClassName } from '../components/FormField';
import { PlatformIcon } from '../components/PlatformIcon';
import { SearchableSelect } from '../components/SearchableSelect';
import { Spinner } from '../components/Spinner';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation, type TranslationKey } from '../i18n/locale-store';
import { useAuthStore } from '../store/auth-store';
import { useCan } from '../lib/permissions';
import type { SocialAccountInput, SocialPlatform } from '../types/api';

interface FormValues {
  platform: SocialPlatform;
  displayName: string;
  username: string;
  profileUrl: string;
  responsibleEmployeeId: string;
}

const EMPTY_FORM: FormValues = {
  platform: 'instagram',
  displayName: '',
  username: '',
  profileUrl: '',
  responsibleEmployeeId: '',
};

function validate(form: FormValues): TranslationKey | null {
  if (form.displayName.trim() === '') {
    return 'socialAccounts.displayNameRequired';
  }

  // The host needs a dot (e.g. instagram.com), as the API's URL check does.
  if (form.profileUrl.trim() !== '' && !/^https:\/\/[^\s/.]+\.\S+$/.test(form.profileUrl.trim())) {
    return 'socialAccounts.invalidUrl';
  }

  return null;
}

/** Create and edit form for a social media account (ADR-077). */
export function SocialAccountFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fullAccess = useAuthStore((state) => state.employee?.fullAccess ?? false);
  const canCreate = useCan('social_accounts', 'create');
  const canUpdate = useCan('social_accounts', 'update');
  const canDelete = useCan('social_accounts', 'delete');
  const canReadEmployees = useCan('employees', 'read');
  const canPickEmployee = fullAccess || canReadEmployees;
  const canWrite = mode === 'create' ? canCreate : canUpdate;

  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [formErrorKey, setFormErrorKey] = useState<TranslationKey | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState('');

  const accountQuery = useQuery({
    queryKey: ['social-accounts', 'detail', id],
    queryFn: () => getSocialAccount(id as string),
    enabled: mode === 'edit' && Boolean(id),
  });

  const employeesQuery = useQuery({
    queryKey: ['social-accounts', 'employees', employeeSearch],
    queryFn: () => listEmployees(1, { search: employeeSearch, isActive: true }),
    enabled: canPickEmployee && canWrite,
  });

  const employeeOptions = useMemo(
    () =>
      (employeesQuery.data?.items ?? []).map((employee) => ({
        value: employee.id,
        label: `${employee.firstname} ${employee.lastname}`.trim(),
      })),
    [employeesQuery.data],
  );

  const account = accountQuery.data;

  useEffect(() => {
    if (account) {
      setForm({
        platform: account.platform,
        displayName: account.displayName,
        username: account.username ?? '',
        profileUrl: account.profileUrl ?? '',
        responsibleEmployeeId: account.responsibleEmployeeId ?? '',
      });
    }
  }, [account]);

  function toInput(values: FormValues): SocialAccountInput {
    return {
      platform: values.platform,
      displayName: values.displayName.trim(),
      username: values.username.trim() || null,
      profileUrl: values.profileUrl.trim() || null,
      responsibleEmployeeId: values.responsibleEmployeeId || null,
    };
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      mode === 'create'
        ? createSocialAccount(toInput(form))
        : updateSocialAccount(id as string, toInput(form)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['social-accounts'] });
      void navigate('/social-accounts', { replace: true });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: () => deactivateSocialAccount(id as string),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['social-accounts'] });
      void navigate('/social-accounts', { replace: true });
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: () => updateSocialAccount(id as string, { isActive: true }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['social-accounts'] });
      await queryClient.invalidateQueries({ queryKey: ['social-accounts', 'detail', id] });
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    saveMutation.reset();
    setFormErrorKey(validate(form));

    if (validate(form)) {
      return;
    }

    saveMutation.mutate();
  }

  const pageTitle = mode === 'create' ? t('socialAccounts.createTitle') : t('socialAccounts.editTitle');
  const formError = formErrorKey
    ? t(formErrorKey)
    : saveMutation.isError
      ? localizeApiError(saveMutation.error, t, 'socialAccounts.saveError', { 409: 'socialAccounts.conflictError' })
      : deactivateMutation.isError
        ? localizeApiError(deactivateMutation.error, t, 'socialAccounts.deactivateError')
        : reactivateMutation.isError
          ? localizeApiError(reactivateMutation.error, t, 'socialAccounts.reactivateError')
          : null;

  const isLoadingExisting = mode === 'edit' && accountQuery.isLoading;

  return (
    <AppShell
      title={pageTitle}
      breadcrumbs={[{ label: t('socialAccounts.title'), to: '/social-accounts' }, { label: pageTitle }]}
    >
      {isLoadingExisting ? (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{t('socialAccounts.loading')}</p>
      ) : accountQuery.isError ? (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500 dark:text-red-400">
          {localizeApiError(accountQuery.error, t, 'socialAccounts.notFound', { 404: 'socialAccounts.notFound' })}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pb-8" noValidate>
          {!canWrite ? <p className="text-sm text-slate-500 dark:text-slate-400">{t('socialAccounts.readOnlyHint')}</p> : null}

          <fieldset disabled={!canWrite} className="contents">
            <FormField label={t('socialAccounts.platform')} htmlFor="social-platform-group" required>
              <div id="social-platform-group" role="group" className="grid grid-cols-2 gap-2">
                {(['instagram', 'tiktok'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={form.platform === value}
                    onClick={() => setForm((prev) => ({ ...prev, platform: value }))}
                    className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-base font-medium transition ${
                      form.platform === value
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-slate-950'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <PlatformIcon platform={value} className="h-4 w-4" />
                    {value === 'instagram' ? t('socialAccounts.platformInstagram') : t('socialAccounts.platformTiktok')}
                  </button>
                ))}
              </div>
            </FormField>

            <FormField label={t('socialAccounts.displayName')} htmlFor="social-display-name" required>
              <input
                id="social-display-name"
                required
                maxLength={100}
                value={form.displayName}
                onChange={(event) => setForm((prev) => ({ ...prev, displayName: event.target.value }))}
                className={formInputClassName}
              />
            </FormField>

            <FormField label={t('socialAccounts.username')} htmlFor="social-username" hint={t('socialAccounts.usernameHint')}>
              <input
                id="social-username"
                autoCapitalize="none"
                autoCorrect="off"
                maxLength={100}
                value={form.username}
                onChange={(event) => setForm((prev) => ({ ...prev, username: event.target.value }))}
                className={formInputClassName}
              />
            </FormField>

            <FormField label={t('socialAccounts.profileUrl')} htmlFor="social-profile-url" hint={t('socialAccounts.profileUrlHint')}>
              <input
                id="social-profile-url"
                type="url"
                inputMode="url"
                autoCapitalize="none"
                maxLength={500}
                value={form.profileUrl}
                onChange={(event) => setForm((prev) => ({ ...prev, profileUrl: event.target.value }))}
                className={formInputClassName}
              />
            </FormField>

            <FormField label={t('socialAccounts.responsibleLabel')} htmlFor="social-responsible">
              {canPickEmployee ? (
                <SearchableSelect
                  id="social-responsible"
                  value={form.responsibleEmployeeId}
                  options={employeeOptions}
                  onChange={(value) => setForm((prev) => ({ ...prev, responsibleEmployeeId: value }))}
                  onSearchChange={setEmployeeSearch}
                  fallbackLabel={account?.responsibleEmployeeName ?? null}
                  noneLabel={t('socialAccounts.noResponsible')}
                  placeholder={t('socialAccounts.responsibleSearchPlaceholder')}
                  noResultsLabel={t('socialAccounts.searchNoResults')}
                  loadingLabel={t('socialAccounts.searchLoading')}
                  errorLabel={t('socialAccounts.searchError')}
                  isLoading={employeesQuery.isFetching}
                  isError={employeesQuery.isError}
                  className={formInputClassName}
                />
              ) : (
                <p className="rounded-xl border border-slate-200 px-4 py-3 text-base text-slate-700 dark:border-slate-800 dark:text-slate-300">
                  {account?.responsibleEmployeeName ?? t('socialAccounts.noResponsible')}
                </p>
              )}
            </FormField>

          </fieldset>

          {formError ? (
            <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
              {formError}
            </p>
          ) : null}

          {canWrite ? (
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="mt-2 h-12 w-full rounded-xl bg-emerald-400 text-base font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="flex items-center justify-center gap-2">
                {saveMutation.isPending ? <Spinner /> : null}
                {saveMutation.isPending ? t('socialAccounts.saving') : t('socialAccounts.save')}
              </span>
            </button>
          ) : null}

          {mode === 'edit' && account ? (
            <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              {account.isActive && canDelete ? (
                <button
                  type="button"
                  disabled={deactivateMutation.isPending}
                  onClick={() => {
                    setFormErrorKey(null);
                    deactivateMutation.mutate();
                  }}
                  className="h-12 w-full rounded-xl border border-red-500/30 text-base font-semibold text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {deactivateMutation.isPending ? t('socialAccounts.deactivating') : t('socialAccounts.deactivate')}
                </button>
              ) : null}
              {!account.isActive && canUpdate ? (
                <button
                  type="button"
                  disabled={reactivateMutation.isPending}
                  onClick={() => {
                    setFormErrorKey(null);
                    reactivateMutation.mutate();
                  }}
                  className="h-12 w-full rounded-xl border border-emerald-400/30 text-base font-semibold text-emerald-400 transition hover:bg-emerald-400/10"
                >
                  {reactivateMutation.isPending ? t('socialAccounts.reactivating') : t('socialAccounts.reactivate')}
                </button>
              ) : null}
            </div>
          ) : null}
        </form>
      )}
    </AppShell>
  );
}
