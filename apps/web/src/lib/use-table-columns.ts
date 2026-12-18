import { useTableColumnsStore, type TableId } from '../store/table-columns-store';

export interface ColumnChoice {
  id: string;
  label: string;
  /** Cannot be switched off: it says what the row is. */
  required?: boolean;
}

/** The chosen ids that exist on this table, in order, with every required one among them. */
export function chosenColumnIds(
  saved: string[] | undefined,
  columns: ColumnChoice[],
  defaults: string[],
): string[] {
  const known = new Set(columns.map((column) => column.id));
  const chosen = (saved ?? defaults).filter((id) => known.has(id));

  columns.forEach((column, index) => {
    if (column.required && !chosen.includes(column.id)) {
      chosen.splice(Math.min(index, chosen.length), 0, column.id);
    }
  });

  return chosen;
}

/** The columns a table shows, in the signed-in person's order. */
export function useTableColumns<Column extends ColumnChoice>(
  table: TableId,
  columns: Column[],
  defaults: string[],
): Column[] {
  const saved = useTableColumnsStore((state) => state.tables[table]);

  return chosenColumnIds(saved, columns, defaults).map((id) =>
    columns.find((column) => column.id === id)!,
  );
}
