/** The tables whose columns a person can choose. */
export const TABLE_IDS = [
  'items',
  'employees',
  'kpi_plans',
  'kpi_templates',
  'visitor_counts',
  'leaderboard',
  'store_matrix',
] as const;

export type TableId = (typeof TABLE_IDS)[number];

export type TableColumns = Partial<Record<TableId, string[]>>;
