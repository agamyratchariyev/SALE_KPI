import assert from 'node:assert/strict';

import { test } from 'node:test';

import {
  monthlySheets,
  pickSeries,
  weeklySheets,
  type ExportKpiInput,
  type ExportSeries,
} from './store-dashboard-export-rows.js';

const INFO = { kpiName: 'Ciro', currency: 'TMT', exportedAt: '2026-11-30T00:00:00.000Z', exportedBy: 'admin' };

const months = (current: number | null, previous: number | null) =>
  Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    current: index === 0 ? current : null,
    previous: index === 0 ? previous : null,
    growthPercent: index === 0 ? 12.5 : null,
  }));

const series: ExportSeries = {
  currency: 'TMT',
  total: { storeNr: null, months: months(100, 80) },
  stores: [{ storeNr: 1, months: months(60, 50) }, { storeNr: 2, months: months(40, 30) }],
};

function valueOf(cell: unknown): unknown {
  return typeof cell === 'object' && cell !== null && 'value' in cell ? cell.value : cell;
}

void test('the monthly total sheet has the year, the previous year and the growth per month', () => {
  const [total] = monthlySheets({
    series,
    year: 2026,
    previousYear: 2025,
    storeNames: ['A', 'B'],
    lang: 'en',
    info: INFO,
  });
  const rows = total?.data as unknown[][];

  assert.equal(total?.sheet, 'Total');
  assert.deepEqual(rows[0]?.map(valueOf), ['Month', '2026', '2025', 'Change %']);
  assert.deepEqual(rows[1]?.map(valueOf), ['2026-01', 100, 80, 12.5]);
  assert.equal(rows.length, 13);
});

void test('the stores sheet has one row per store and year, and one column per month', () => {
  const stores = monthlySheets({
    series,
    year: 2026,
    previousYear: 2025,
    storeNames: ['A', 'B'],
    lang: 'en',
    info: INFO,
  })[1];
  const rows = stores?.data as unknown[][];

  assert.equal(rows[0]?.length, 13);
  assert.equal(valueOf(rows[0]?.[0]), 'Store');
  assert.equal(valueOf(rows[0]?.[1]), '2026-01');
  assert.equal(valueOf(rows[1]?.[0]), 'A 2026');
  assert.equal(valueOf(rows[1]?.[1]), 60);
  assert.equal(valueOf(rows[2]?.[0]), 'A 2025');
  assert.equal(valueOf(rows[2]?.[1]), 50);
  assert.equal(rows.length, 1 + 2 * 2);
});

void test('the info sheet says which KPI, view, period and currency the file holds', () => {
  const info = monthlySheets({
    series,
    year: 2026,
    previousYear: 2025,
    storeNames: [],
    lang: 'tr',
    info: INFO,
  })[2];
  const rows = info?.data as unknown[][];

  assert.equal(info?.sheet, 'Bilgi');
  assert.deepEqual(rows[0]?.map(valueOf), ['KPI', 'Ciro']);
  assert.deepEqual(rows[1]?.map(valueOf), ['Görünüm', 'Aylık']);
  assert.deepEqual(rows[2]?.map(valueOf), ['Dönem', '2026']);
  assert.deepEqual(rows[3]?.map(valueOf), ['Para birimi', 'TMT']);
});

void test('money KPIs pick the chosen currency; others take the series without one', () => {
  const money: ExportKpiInput = {
    unit: 'money',
    series: [
      { currency: 'TMT', total: { storeNr: null }, stores: [] },
      { currency: 'USD', total: { storeNr: null }, stores: [] },
    ],
  };
  const count: ExportKpiInput = {
    unit: 'count',
    series: [{ currency: null, total: { storeNr: null }, stores: [] }],
  };

  assert.equal(pickSeries(money, 'USD')?.currency, 'USD');
  assert.equal(pickSeries(count, 'USD')?.currency, null);
});

void test('the weekly sheets list each week with its value, change and store values', () => {
  const weekly: ExportSeries = {
    currency: null,
    total: {
      storeNr: null,
      weeks: [
        { weekStart: '2026-11-09', weekEnd: '2026-11-15', value: 500, previousWeek: 450, previousWeekGrowthPercent: 11.1, averageGrowthPercent: 2 },
      ],
    },
    stores: [{ storeNr: 1, weeks: [{ weekStart: '2026-11-09', weekEnd: '2026-11-15', value: 300, previousWeek: null, previousWeekGrowthPercent: null, averageGrowthPercent: null }] }],
  };
  const [total, stores, info] = weeklySheets({ series: weekly, storeNames: ['A'], lang: 'en', info: INFO });

  assert.deepEqual((total?.data as unknown[][])[1]?.map(valueOf), ['2026-11-09', '2026-11-15', 500, 450, 11.1, 2]);
  assert.deepEqual((stores?.data as unknown[][])[0]?.map(valueOf), ['Store', '2026-11-09']);
  assert.deepEqual((stores?.data as unknown[][])[1]?.map(valueOf), ['A', 300]);
  assert.deepEqual((info?.data as unknown[][])[2]?.map(valueOf), ['Period', '1']);
});
