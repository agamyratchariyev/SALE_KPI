import type { Cell, SheetData } from 'write-excel-file/node';

import type { TemplateLanguage } from '../store-visitor-counts/visitor-count-template.js';
import type { StoreDashboardExportView } from './dto/export-store-dashboard.dto.js';

/**
 * Lays out one store KPI as Excel sheets (monthly or weekly). Pure: the service gathers the
 * dashboard values, this only arranges them. Nothing is computed again here; values are the
 * ones the dashboard shows.
 */

export interface ExportSheet {
  sheet: string;
  data: SheetData;
}

interface Labels {
  total: string;
  stores: string;
  info: string;
  month: string;
  store: string;
  weekStart: string;
  weekEnd: string;
  value: string;
  previousWeek: string;
  changeVsPrevious: string;
  changeVsAverage: string;
  growth: string;
  kpi: string;
  view: string;
  period: string;
  currency: string;
  exportedAt: string;
  exportedBy: string;
  monthly: string;
  weekly: string;
}

const LABELS: Record<TemplateLanguage, Labels> = {
  tr: { store: 'Mağaza', total: 'Toplam', stores: 'Mağazalar', info: 'Bilgi', month: 'Ay', weekStart: 'Hafta başı', weekEnd: 'Hafta sonu', value: 'Değer', previousWeek: 'Önceki hafta', changeVsPrevious: 'Önceki haftaya göre %', changeVsAverage: 'Ortalamaya göre %', growth: 'Değişim %', kpi: 'KPI', view: 'Görünüm', period: 'Dönem', currency: 'Para birimi', exportedAt: 'İndirme zamanı', exportedBy: 'İndiren', monthly: 'Aylık', weekly: 'Haftalık' },
  en: { store: 'Store', total: 'Total', stores: 'Stores', info: 'Info', month: 'Month', weekStart: 'Week start', weekEnd: 'Week end', value: 'Value', previousWeek: 'Previous week', changeVsPrevious: 'Change vs previous week %', changeVsAverage: 'Change vs average %', growth: 'Change %', kpi: 'KPI', view: 'View', period: 'Period', currency: 'Currency', exportedAt: 'Exported at', exportedBy: 'Exported by', monthly: 'Monthly', weekly: 'Weekly' },
  ru: { store: 'Магазин', total: 'Итого', stores: 'Магазины', info: 'Сведения', month: 'Месяц', weekStart: 'Начало недели', weekEnd: 'Конец недели', value: 'Значение', previousWeek: 'Предыдущая неделя', changeVsPrevious: 'Изменение к пред. неделе %', changeVsAverage: 'Изменение к среднему %', growth: 'Изменение %', kpi: 'KPI', view: 'Вид', period: 'Период', currency: 'Валюта', exportedAt: 'Выгружено', exportedBy: 'Выгрузил', monthly: 'Помесячно', weekly: 'Понедельно' },
  tk: { store: 'Dükan', total: 'Jemi', stores: 'Dükanlar', info: 'Maglumat', month: 'Aý', weekStart: 'Hepdäniň başy', weekEnd: 'Hepdäniň ahyry', value: 'Baha', previousWeek: 'Öňki hepde', changeVsPrevious: 'Öňki hepdä görä %', changeVsAverage: 'Ortaça görä %', growth: 'Üýtgeme %', kpi: 'KPI', view: 'Görnüş', period: 'Döwür', currency: 'Pul birligi', exportedAt: 'Ýüklenen wagty', exportedBy: 'Ýükleen', monthly: 'Aýlyk', weekly: 'Hepdelik' },
};

const HEADER = (value: string): Cell => ({ value, fontWeight: 'bold' });

/** A growth or change in percent, as the dashboard shows it; null when there is none. */
function percent(value: number | null | undefined): Cell {
  return value === null || value === undefined ? null : value;
}

export interface ExportKpiInput {
  unit: string;
  series: ExportSeries[];
}

/** The shape the dashboard returns for one currency: the total and each store, in the same order. */
export interface ExportSeries {
  currency: string | null;
  total: ExportComparison;
  stores: ExportComparison[];
}

export interface ExportComparison {
  storeNr: number | null;
  months?: ExportMonth[];
  weeks?: ExportWeek[];
}

export interface ExportMonth {
  month: number;
  current: number | null;
  previous: number | null;
  growthPercent: number | null;
}

export interface ExportWeek {
  weekStart: string;
  weekEnd: string;
  value: number | null;
  previousWeek: number | null;
  previousWeekGrowthPercent: number | null;
  averageGrowthPercent: number | null;
}

/** The series in the chosen currency; KPIs without currency have one series. */
export function pickSeries(kpi: ExportKpiInput, currency: string): ExportSeries | null {
  const series = kpi.series.find((entry) => entry.currency === (kpi.unit === 'money' ? currency : null));

  return series ?? kpi.series[0] ?? null;
}

export function monthlySheets(params: {
  series: ExportSeries;
  year: number;
  previousYear: number;
  storeNames: (string | null)[];
  lang: TemplateLanguage;
  info: Omit<InfoParams, 'view' | 'period'>;
}): ExportSheet[] {
  const labels = LABELS[params.lang];
  const { series, year, previousYear } = params;
  const monthLabel = (month: number) => `${String(year)}-${String(month).padStart(2, '0')}`;

  const total: SheetData = [
    [HEADER(labels.month), HEADER(String(year)), HEADER(String(previousYear)), HEADER(labels.growth)],
    ...Array.from({ length: 12 }, (_, index) => {
      const row = series.total.months?.[index];

      return [monthLabel(index + 1), row?.current ?? null, row?.previous ?? null, percent(row?.growthPercent)];
    }),
  ];

  // Stores as rows (one per year), months as columns.
  const stores: SheetData = [
    [HEADER(labels.store), ...Array.from({ length: 12 }, (_, index) => HEADER(monthLabel(index + 1)))],
    ...params.storeNames.flatMap((name, storeIndex) => [
      [
        `${name ?? ''} ${String(year)}`.trim(),
        ...Array.from({ length: 12 }, (_, index) => series.stores[storeIndex]?.months?.[index]?.current ?? null),
      ],
      [
        `${name ?? ''} ${String(previousYear)}`.trim(),
        ...Array.from({ length: 12 }, (_, index) => series.stores[storeIndex]?.months?.[index]?.previous ?? null),
      ],
    ]),
  ];

  return [
    { sheet: labels.total, data: total },
    { sheet: labels.stores, data: stores },
    { sheet: labels.info, data: infoRows(labels, { ...params.info, view: 'monthly', period: String(year) }) },
  ];
}

export function weeklySheets(params: {
  series: ExportSeries;
  storeNames: (string | null)[];
  lang: TemplateLanguage;
  info: Omit<InfoParams, 'view' | 'period'>;
}): ExportSheet[] {
  const labels = LABELS[params.lang];
  const { series } = params;
  const totalWeeks = series.total.weeks ?? [];

  const total: SheetData = [
    [HEADER(labels.weekStart), HEADER(labels.weekEnd), HEADER(labels.value), HEADER(labels.previousWeek), HEADER(labels.changeVsPrevious), HEADER(labels.changeVsAverage)],
    ...totalWeeks.map((week) => [
      week.weekStart,
      week.weekEnd,
      week.value,
      week.previousWeek,
      percent(week.previousWeekGrowthPercent),
      percent(week.averageGrowthPercent),
    ]),
  ];

  // Stores as rows, weeks as columns (the week's start date in the header).
  const stores: SheetData = [
    [HEADER(labels.store), ...totalWeeks.map((week) => HEADER(week.weekStart))],
    ...params.storeNames.map((name, storeIndex) => [
      name ?? '',
      ...totalWeeks.map((_, index) => series.stores[storeIndex]?.weeks?.[index]?.value ?? null),
    ]),
  ];

  return [
    { sheet: labels.total, data: total },
    { sheet: labels.stores, data: stores },
    { sheet: labels.info, data: infoRows(labels, { ...params.info, view: 'weekly', period: String(totalWeeks.length) }) },
  ];
}

interface InfoParams {
  kpiName: string;
  view: StoreDashboardExportView;
  period: string;
  currency: string | null;
  exportedAt: string;
  exportedBy: string;
}

function infoRows(labels: Labels, params: InfoParams): SheetData {
  return [
    [HEADER(labels.kpi), params.kpiName],
    [HEADER(labels.view), params.view === 'monthly' ? labels.monthly : labels.weekly],
    [HEADER(labels.period), params.period],
    ...(params.currency ? [[HEADER(labels.currency), params.currency]] : []),
    [HEADER(labels.exportedAt), params.exportedAt],
    [HEADER(labels.exportedBy), params.exportedBy],
  ];
}
