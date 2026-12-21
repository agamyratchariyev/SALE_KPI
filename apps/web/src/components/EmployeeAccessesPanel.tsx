import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { fetchEmployeeAccesses, replaceEmployeeAccesses, type ModuleAccessInput } from '../api/employee-accesses';
import { localizeApiError } from '../i18n/api-errors';
import { useTranslation } from '../i18n/locale-store';
import { MODULE_ACTIONS } from '../lib/permissions';
import type { EmployeeAccessModule, ModulePermission, PermissionAction } from '../types/api';

/** Areas grouped by subject, in the order the screen shows them. */
const GROUPS: { key: 'people' | 'kpi' | 'store' | 'items' | 'social' | 'system'; modules: EmployeeAccessModule[] }[] = [
  { key: 'people', modules: ['employees', 'employee_salaries'] },
  { key: 'kpi', modules: ['kpi'] },
  { key: 'store', modules: ['store_dashboard', 'store_visitor_counts'] },
  { key: 'items', modules: ['item_images', 'item_prices'] },
  { key: 'social', modules: ['social_accounts', 'social_posts', 'social_dashboard'] },
  { key: 'system', modules: ['audit_logs'] },
];

const MODULES = GROUPS.flatMap((group) => group.modules);
const ACTIONS: PermissionAction[] = ['read', 'create', 'update', 'delete'];

type Matrix = Record<EmployeeAccessModule, Record<PermissionAction, boolean>>;

function toMatrix(permissions: ModulePermission[]): Matrix {
  const matrix = {} as Matrix;

  for (const module of MODULES) {
    const entry = permissions.find((item) => item.module === module);
    matrix[module] = {
      create: entry?.create ?? false,
      read: entry?.read ?? false,
      update: entry?.update ?? false,
      delete: entry?.delete ?? false,
    };
  }

  return matrix;
}

function toPayload(matrix: Matrix): ModuleAccessInput[] {
  return MODULES.filter((module) => ACTIONS.some((action) => matrix[module][action])).map((module) => {
    const flags = matrix[module];
    const write = flags.create || flags.update || flags.delete;

    return {
      module,
      create: flags.create,
      read: flags.read || write,
      update: flags.update,
      delete: flags.delete,
    };
  });
}

/**
 * The areas one employee may use (ADR-075, ADR-077). Only full access employees open this panel.
 * Each area shows only the actions it supports. Choosing create, update or delete turns on view
 * as well, so view is shown on and locked.
 */
export function EmployeeAccessesPanel({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [matrix, setMatrix] = useState<Matrix | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const accessesQuery = useQuery({
    queryKey: ['employee-accesses', employeeId],
    queryFn: () => fetchEmployeeAccesses(employeeId),
  });

  useEffect(() => {
    if (accessesQuery.data) {
      setMatrix(toMatrix(accessesQuery.data.accesses));
    }
  }, [accessesQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: ModuleAccessInput[]) => replaceEmployeeAccesses(employeeId, payload),
    onSuccess: (response) => {
      setMatrix(toMatrix(response.accesses));
      setNotice({ kind: 'ok', text: t('employeeAccesses.saved') });
      void queryClient.invalidateQueries({ queryKey: ['employee-accesses', employeeId] });
    },
    onError: (error: unknown) => {
      setNotice({ kind: 'error', text: localizeApiError(error, t, 'employeeAccesses.error') });
    },
  });

  function setFlag(module: EmployeeAccessModule, action: PermissionAction, value: boolean) {
    setMatrix((prev) => (prev ? { ...prev, [module]: { ...prev[module], [action]: value } } : prev));
    setNotice(null);
  }

  if (accessesQuery.isPending || !matrix) {
    return <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">…</p>;
  }

  return (
    <section className="flex flex-col gap-5 pb-8">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t('employeeAccesses.title')}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('employeeAccesses.hint')}</p>
        <details className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <summary className="cursor-pointer font-medium">ⓘ {t('employeeAccesses.columnsLabel')}</summary>
          <p className="mt-2">{t('employeeAccesses.columnsInfo')}</p>
        </details>
      </div>

      {GROUPS.map((group) => (
        <div key={group.key} className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t(`employeeAccesses.groups.${group.key}`)}
          </h3>
          <ul className="flex flex-col gap-2">
            {group.modules.map((module) => {
              const writes = matrix[module].create || matrix[module].update || matrix[module].delete;

              return (
                <li
                  key={module}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900"
                >
                  <details>
                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      <span>{t(`employeeAccesses.modules.${module}`)}</span>
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">ⓘ</span>
                    </summary>
                    <p className="mb-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {t(`employeeAccesses.info.${module}`)}
                    </p>
                  </details>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ACTIONS.filter((action) => MODULE_ACTIONS[module].includes(action)).map((action) => {
                      const locked = action === 'read' && writes;
                      return (
                        <label
                          key={action}
                          className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300"
                        >
                          <input
                            type="checkbox"
                            checked={matrix[module][action] || locked}
                            disabled={locked || saveMutation.isPending}
                            onChange={(event) => setFlag(module, action, event.target.checked)}
                            className="h-5 w-5 accent-emerald-400"
                          />
                          {t(`employeeAccesses.columns.${action}`)}
                        </label>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {notice ? (
        <p
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={
            notice.kind === 'error'
              ? 'rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400'
              : 'rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400'
          }
        >
          {notice.text}
        </p>
      ) : null}

      <button
        type="button"
        disabled={saveMutation.isPending}
        onClick={() => saveMutation.mutate(toPayload(matrix))}
        className="h-12 w-full rounded-xl bg-emerald-400 text-base font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {t('employeeAccesses.save')}
      </button>
    </section>
  );
}
