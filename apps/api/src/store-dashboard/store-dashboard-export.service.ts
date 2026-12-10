import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import writeXlsxFile from 'write-excel-file/node';

import type { LocalizedTextResponse } from '../kpi-definitions/kpi-definition-response.js';
import type { TemplateLanguage } from '../store-visitor-counts/visitor-count-template.js';
import type { ExportStoreDashboardDto } from './dto/export-store-dashboard.dto.js';
import {
  monthlySheets,
  pickSeries,
  weeklySheets,
  type ExportSheet,
} from './store-dashboard-export-rows.js';
import { StoreDashboardService } from './store-dashboard.service.js';

export interface StoreDashboardExportFile {
  content: Buffer;
  fileName: string;
}

/** The KPI name in the chosen language; Turkish when that language is missing. */
function localizedName(name: LocalizedTextResponse, lang: TemplateLanguage): string {
  const texts = name as unknown as Record<string, string | undefined>;

  return texts[lang] ?? name.tr;
}

/** Excel file of one store KPI, the same numbers the dashboard shows (ADR-061, ADR-071). */
@Injectable()
export class StoreDashboardExportService {
  constructor(@Inject(StoreDashboardService) private readonly dashboard: StoreDashboardService) {}

  async export(dto: ExportStoreDashboardDto, actor: { username: string }): Promise<StoreDashboardExportFile> {
    const lang = dto.lang ?? 'tr';
    const currency = dto.currency ?? 'TMT';
    const exportedAt = new Date().toISOString();
    let sheets: ExportSheet[];
    let periodPart: string;

    if (dto.view === 'monthly') {
      const data = await this.dashboard.get(dto.year === undefined ? {} : { year: dto.year });
      const kpi = data.kpis.find((entry) => entry.code === dto.code);
      const series = kpi ? pickSeries(kpi, currency) : null;

      if (!kpi || !series) {
        throw new NotFoundException('Store KPI not found.');
      }

      periodPart = String(data.year);
      sheets = monthlySheets({
        series,
        year: data.year,
        previousYear: data.previousYear,
        storeNames: data.stores.map((store) => store.name),
        lang,
        info: {
          kpiName: localizedName(kpi.name, lang),
          currency: kpi.unit === 'money' ? currency : null,
          exportedAt,
          exportedBy: actor.username,
        },
      });
    } else {
      const data = await this.dashboard.getWeekly(dto.weeks === undefined ? {} : { weeks: dto.weeks });
      const kpi = data.kpis.find((entry) => entry.code === dto.code);
      const series = kpi ? pickSeries(kpi, currency) : null;

      if (!kpi || !series) {
        throw new NotFoundException('Store KPI not found.');
      }

      periodPart = `${String(series.total.weeks?.length ?? 0)}w`;
      sheets = weeklySheets({
        series,
        storeNames: data.stores.map((store) => store.name),
        lang,
        info: {
          kpiName: localizedName(kpi.name, lang),
          currency: kpi.unit === 'money' ? currency : null,
          exportedAt,
          exportedBy: actor.username,
        },
      });
    }

    const content = await writeXlsxFile(sheets).toBuffer();
    const safe = (value: string) => value.replace(/[^A-Za-z0-9_.-]/g, '_');

    return {
      content,
      fileName: `${safe(dto.code)}_${dto.view}_${safe(periodPart)}_${safe(actor.username)}.xlsx`,
    };
  }
}
