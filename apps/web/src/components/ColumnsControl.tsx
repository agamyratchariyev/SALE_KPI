import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { saveTableColumns } from '../api/auth';
import { useTranslation } from '../i18n/locale-store';
import { chosenColumnIds, type ColumnChoice } from '../lib/use-table-columns';
import { useTableColumnsStore, type TableId } from '../store/table-columns-store';
import { Modal } from './Modal';

interface ColumnsControlProps {
  table: TableId;
  /** Every column the table can show. */
  columns: ColumnChoice[];
  defaults: string[];
  className?: string | undefined;
}

/**
 * The icon for a table header and the dialog it opens: which columns show and in what order.
 * A change shows at once and is saved to the signed-in person when the dialog closes.
 */
export function ColumnsControl({ table, columns, defaults, className = '' }: ColumnsControlProps) {
  const { t } = useTranslation();
  const saved = useTableColumnsStore((state) => state.tables[table]);
  const setColumns = useTableColumnsStore((state) => state.setColumns);
  const [open, setOpen] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const chosen = chosenColumnIds(saved, columns, defaults);
  const shown = chosen.map((id) => columns.find((column) => column.id === id)!);
  const hidden = columns.filter((column) => !chosen.includes(column.id));

  /** Sends the table's choice if it is waiting; false when that failed. */
  async function save(): Promise<boolean> {
    const { dirty, tables, markSaved } = useTableColumnsStore.getState();
    const latest = tables[table];

    if (!dirty.includes(table) || !latest) return true;

    try {
      await saveTableColumns(table, latest);
      markSaved(table);
      return true;
    } catch {
      return false;
    }
  }

  // A change left unsaved (the page was left or reloaded with the dialog open) goes up now.
  useEffect(() => {
    void save();
    // Only on showing the table: closing the dialog saves by itself.
  }, []);

  function move(id: string, over: string) {
    const to = chosen.indexOf(over);
    if (id === over || to < 0) return;

    const next = chosen.filter((other) => other !== id);
    next.splice(to, 0, id);
    setColumns(table, next);
  }

  // Pointer events rather than HTML drag and drop, which does nothing on a touch screen.
  function dragOver(event: PointerEvent) {
    if (!dragged) return;

    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-column]');
    const over = row?.getAttribute('data-column');
    if (over) move(dragged, over);
  }

  function step(event: KeyboardEvent, index: number) {
    const offset = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    const neighbour = shown[index + offset];
    if (!offset || !neighbour) return;

    event.preventDefault();
    move(shown[index]!.id, neighbour.id);
  }

  async function close() {
    setDragged(null);

    // Kept on this device; say so once, and the next close leaves anyway.
    if (!(await save()) && !failed) {
      setFailed(true);
      return;
    }

    setFailed(false);
    setOpen(false);
  }

  const row = 'flex min-h-[44px] items-center gap-2 text-sm text-slate-700 dark:text-slate-200';
  const label = 'flex min-h-[44px] flex-1 cursor-pointer items-center gap-2';
  const box = 'h-4 w-4 accent-emerald-400';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('common.columns')}
        title={t('common.columns')}
        className={`inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 ${className}`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16M15 4v16" />
        </svg>
      </button>

      {/* The header it sits in is uppercase and small; the dialog is neither. */}
      <div className="text-left normal-case tracking-normal">
        <Modal open={open} onClose={() => void close()} title={t('common.columns')} size="md">
          <div className="flex flex-col gap-3">
            {failed ? (
              <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">
                {t('common.columnsNotSaved')}
              </p>
            ) : null}
            <ul>
              {shown.map((column, index) => (
                <li
                  key={column.id}
                  data-column={column.id}
                  className={`${row} rounded-lg ${dragged === column.id ? 'bg-emerald-400/15' : ''}`}
                >
                  <label className={label}>
                    <input
                      type="checkbox"
                      checked
                      disabled={column.required}
                      onChange={() =>
                        setColumns(
                          table,
                          chosen.filter((id) => id !== column.id),
                        )
                      }
                      className={box}
                    />
                    {column.label}
                  </label>
                  <button
                    type="button"
                    aria-label={`${t('common.columnsMove')}: ${column.label}`}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setDragged(column.id);
                    }}
                    onPointerMove={dragOver}
                    onPointerUp={() => setDragged(null)}
                    onPointerCancel={() => setDragged(null)}
                    onKeyDown={(event) => step(event, index)}
                    className="flex h-11 w-11 flex-shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-lg text-slate-400 active:cursor-grabbing"
                  >
                    ≡
                  </button>
                </li>
              ))}
            </ul>
            {hidden.length > 0 ? (
              <ul className="border-t border-slate-200 pt-2 dark:border-slate-800">
                {hidden.map((column) => (
                  <li key={column.id} className={row}>
                    <label className={label}>
                      <input
                        type="checkbox"
                        checked={false}
                        onChange={() => setColumns(table, [...chosen, column.id])}
                        className={box}
                      />
                      {column.label}
                    </label>
                  </li>
                ))}
              </ul>
            ) : null}
            <button
              type="button"
              onClick={() => setColumns(table, defaults)}
              className="h-11 flex-shrink-0 rounded-lg border border-slate-300 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              {t('common.columnsReset')}
            </button>
          </div>
        </Modal>
      </div>
    </>
  );
}
