import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type TableId =
  | 'items'
  | 'employees'
  | 'kpi_plans'
  | 'kpi_templates'
  | 'visitor_counts'
  | 'leaderboard'
  | 'store_matrix';

export type TableColumns = Partial<Record<TableId, string[]>>;

interface TableColumnsState {
  /** Per table, the chosen columns in order; a table that is missing shows its defaults. */
  tables: TableColumns;
  /** Changed here and not saved yet: a server copy must not overwrite these. */
  dirty: TableId[];
  setColumns: (table: TableId, columns: string[]) => void;
  /** The signed-in person's saved choices. */
  applySaved: (saved: TableColumns | undefined) => void;
  markSaved: (table: TableId) => void;
  clear: () => void;
}

/**
 * Kept in storage as `table_columns` so tables are right at once; the database copy, sent with
 * sign-in and every token refresh, is what follows the person between devices.
 */
export const useTableColumnsStore = create<TableColumnsState>()(
  persist(
    (set) => ({
      tables: {},
      dirty: [],
      setColumns: (table, columns) =>
        set((state) => ({
          tables: { ...state.tables, [table]: columns },
          dirty: state.dirty.includes(table) ? state.dirty : [...state.dirty, table],
        })),
      applySaved: (saved) =>
        set((state) => {
          if (!saved) return state;

          const unsaved = Object.fromEntries(state.dirty.map((id) => [id, state.tables[id]]));
          return { tables: { ...saved, ...unsaved } };
        }),
      markSaved: (table) => set((state) => ({ dirty: state.dirty.filter((id) => id !== table) })),
      clear: () => set({ tables: {}, dirty: [] }),
    }),
    { name: 'table_columns' },
  ),
);
