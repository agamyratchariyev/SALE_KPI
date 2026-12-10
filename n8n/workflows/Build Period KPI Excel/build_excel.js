/*
  Build Period KPI Excel — "Excel Hazırla" Code düğümünün kaynağı (Mode: Run Once for All Items).

  Girdi : "KPI_DB Sorgusu" düğümünün tek satırı, { payload: '<JSON>' } (sql_scripts/period_kpi_query.sql).
          Dönemde plan yoksa payload NULL'dur; çıktı boş döner ve akış durur.
  Çıktı : TEK item.
    json   = { fileName, period, planCount, summary: { green, yellow, red, notCalculated } }
    binary = { data: <.xlsx> }
  Dosya BURADA gönderilmez; mail / Drive düğümü kullanıcı onayıyla sonradan eklenir.

  Sayfalar:
    1. Özet   — plan başına bir satır (ad, görev, mağaza, şablon, puan); puan hücresi renkli.
    2. Ayrıntı — her KPI satırı (hedef, gerçekleşen, başarı %, ağırlıklı puan); başarı hücresi renkli.
    3. Bilgi  — dönem, üretim zamanı, renk kuralları.

  Puanlar saklanmış sonuçlardır, yeniden hesaplanmaz (ADR-041). Başarı % 0–100 ölçeğindedir
  (kpi-result-rules.ts: capped = min(max(raw,0),100)).
  Maaş, kayıt izi ve şifre onayı olan API Excel'inde (ADR-059) vardır; burada varsayılan olarak YOKTUR.
*/
const ExcelJS = require('exceljs');

// ---- Ayarlar -----------------------------------------------------------------
const LANGUAGE = 'tr'; // 'tr' | 'en' | 'ru' | 'tk'  (KPI adları için)
const BRAND = 'Lorem';
// TODO: BUSINESS DECISION REQUIRED — renk eşikleri sahip kararıyla kesinleşir; aşağıdakiler geçici varsayımdır.
const GREEN_FROM = 100; // başarı/puan >= bu → yeşil (hedef tutturuldu)
const RED_BELOW = 70;   // başarı/puan <  bu → kırmızı; arası sarı
// TODO: BUSINESS DECISION REQUIRED — maaşlı dosyanın kime gideceği belli değil; varsayılan kapalı.
const INCLUDE_SALARY = false;

const FILL = {
  green: 'FFD1FAE5',
  yellow: 'FFFEF3C7',
  red: 'FFFEE2E2',
  head: 'FF1F2937',
};
const MONTHS = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  tk: ['Ýanwar', 'Fewral', 'Mart', 'Aprel', 'Maý', 'Iýun', 'Iýul', 'Awgust', 'Sentýabr', 'Oktýabr', 'Noýabr', 'Dekabr'],
};
const TEXT = {
  tr: {
    summary: 'Özet', detail: 'Ayrıntı', info: 'Bilgi',
    no: '#', name: 'Ad Soyad', jobTitle: 'Görev', store: 'Mağaza', template: 'Şablon', score: 'KPI puanı', scored: 'Puanlanan KPI',
    kpi: 'KPI', unit: 'Birim', weight: 'Ağırlık %', target: 'Hedef', actual: 'Gerçekleşen', achievement: 'Başarı %', weighted: 'Ağırlıklı puan',
    salary: 'Maaş', kpiShare: 'KPI payı', earned: 'Kazanılan',
    period: 'Dönem', status: 'Durum', open: 'Açık', closed: 'Kapalı', generated: 'Üretim zamanı',
    rules: 'Renk kuralı', green: 'Yeşil', yellow: 'Sarı', red: 'Kırmızı', none: 'Hesaplanmadı',
    greenText: (g) => 'Başarı/puan ' + g + ' ve üstü', redText: (r) => 'Başarı/puan ' + r + ' altı', yellowText: 'Arası',
    note: 'Puanlar saklanmış sonuçlardır; yeniden hesaplanmadı.',
  },
  en: {
    summary: 'Summary', detail: 'Details', info: 'Info',
    no: '#', name: 'Name', jobTitle: 'Job title', store: 'Store', template: 'Template', score: 'KPI score', scored: 'Scored KPIs',
    kpi: 'KPI', unit: 'Unit', weight: 'Weight %', target: 'Target', actual: 'Actual', achievement: 'Achievement %', weighted: 'Weighted score',
    salary: 'Salary', kpiShare: 'KPI share', earned: 'Earned',
    period: 'Period', status: 'Status', open: 'Open', closed: 'Closed', generated: 'Generated at',
    rules: 'Colour rule', green: 'Green', yellow: 'Yellow', red: 'Red', none: 'Not calculated',
    greenText: (g) => 'Achievement/score ' + g + ' and above', redText: (r) => 'Achievement/score below ' + r, yellowText: 'In between',
    note: 'Scores are the stored results; nothing was recalculated.',
  },
};
// ru ve tk için başlıklar henüz çevrilmedi; İngilizce kullanılır (KPI adları yine seçilen dilde gelir).
TEXT.ru = TEXT.en;
TEXT.tk = TEXT.en;
const L = TEXT[LANGUAGE] || TEXT.en;

// ---- Yardımcılar --------------------------------------------------------------
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const pad2 = (n) => String(n).padStart(2, '0');

function band(value) {
  if (value === null) return 'none';
  if (value >= GREEN_FROM) return 'green';
  if (value < RED_BELOW) return 'red';
  return 'yellow';
}
function paint(cell, b) {
  if (b === 'none') return;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[b] } };
}
function kpiName(item) {
  const n = item.name;
  if (n && typeof n === 'object') return n[LANGUAGE] || n.en || n.tr || item.code;
  return item.code;
}
function styleHeader(ws) {
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL.head } };
  head.alignment = { vertical: 'middle', wrapText: true };
  head.height = 28;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

// ---- Girdi --------------------------------------------------------------------
const first = $input.first();
const raw = first && first.json ? first.json.payload : null;
if (!raw) return []; // dönemde plan yok

const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
const plans = data.plans || [];
if (plans.length === 0) return [];

const period = data.period;
const periodLabel = period.year + '-' + pad2(period.month);
const fileName = periodLabel + '_KPI.xlsx';

const wb = new ExcelJS.Workbook();
wb.creator = BRAND;

// ---- 1. Özet ------------------------------------------------------------------
const ws = wb.addWorksheet(L.summary);
const sumCols = [
  { header: L.no, key: 'no', width: 5 },
  { header: L.name, key: 'name', width: 28 },
  { header: L.jobTitle, key: 'jobTitle', width: 22 },
  { header: L.store, key: 'store', width: 22 },
  { header: L.template, key: 'template', width: 24 },
  { header: L.score, key: 'score', width: 12 },
  { header: L.scored, key: 'scored', width: 14 },
];
if (INCLUDE_SALARY) {
  sumCols.push(
    { header: L.salary, key: 'salary', width: 14 },
    { header: L.kpiShare, key: 'kpiShare', width: 14 },
    { header: L.earned, key: 'earned', width: 14 },
  );
}
ws.columns = sumCols;
styleHeader(ws);

const counts = { green: 0, yellow: 0, red: 0, none: 0 };
const scoreCol = sumCols.findIndex((c) => c.key === 'score') + 1;

plans.forEach((p, i) => {
  const e = p.employee || {};
  const score = num(p.totalScore);
  const b = band(score);
  counts[b] += 1;
  const row = { no: i + 1, name: ((e.firstname || '') + ' ' + (e.lastname || '')).trim(), jobTitle: e.jobTitle || '', store: e.storeName || '', template: p.templateName || '', score, scored: num(p.scoredItemCount) };
  if (INCLUDE_SALARY) {
    const s = p.salary;
    const amount = s ? num(s.amount) : null;
    const kpiAmount = amount === null ? null : Math.round((amount - Math.round(amount * s.fixedPercent) / 100) * 100) / 100;
    row.salary = amount;
    row.kpiShare = kpiAmount;
    row.earned = kpiAmount === null || score === null ? null : Math.round((kpiAmount * score)) / 100;
  }
  const r = ws.addRow(row);
  paint(r.getCell(scoreCol), b);
  r.getCell(scoreCol).numFmt = '0.00';
});
ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sumCols.length } };

// ---- 2. Ayrıntı ---------------------------------------------------------------
const wd = wb.addWorksheet(L.detail);
const detCols = [
  { header: L.name, key: 'name', width: 28 },
  { header: L.store, key: 'store', width: 22 },
  { header: L.kpi, key: 'kpi', width: 36 },
  { header: L.unit, key: 'unit', width: 10 },
  { header: L.weight, key: 'weight', width: 11 },
  { header: L.target, key: 'target', width: 14 },
  { header: L.actual, key: 'actual', width: 14 },
  { header: L.achievement, key: 'ach', width: 13 },
  { header: L.weighted, key: 'weighted', width: 14 },
];
wd.columns = detCols;
styleHeader(wd);
const achCol = detCols.findIndex((c) => c.key === 'ach') + 1;

for (const p of plans) {
  const e = p.employee || {};
  const name = ((e.firstname || '') + ' ' + (e.lastname || '')).trim();
  for (const it of p.items || []) {
    const ach = num(it.cappedAchievement);
    const r = wd.addRow({
      name, store: e.storeName || '', kpi: kpiName(it), unit: it.unit || '', weight: num(it.weight),
      target: num(it.target), actual: num(it.actual), ach, weighted: num(it.weightedScore),
    });
    paint(r.getCell(achCol), band(ach));
    r.getCell(achCol).numFmt = '0.00';
    r.getCell(achCol + 1).numFmt = '0.00';
  }
}
wd.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: detCols.length } };

// ---- 3. Bilgi -----------------------------------------------------------------
const wi = wb.addWorksheet(L.info);
wi.getColumn(1).width = 22;
wi.getColumn(2).width = 70;
const monthName = (MONTHS[LANGUAGE] || MONTHS.en)[period.month - 1];
const lines = [
  [BRAND + ' — KPI', ''],
  [L.period, monthName + ' ' + period.year],
  [L.status, period.status === 'closed' ? L.closed : L.open],
  [L.generated, data.generatedAt || ''],
  [L.green, L.greenText(GREEN_FROM) + ' (' + counts.green + ')'],
  [L.yellow, L.yellowText + ' (' + counts.yellow + ')'],
  [L.red, L.redText(RED_BELOW) + ' (' + counts.red + ')'],
  [L.none, String(counts.none)],
  ['', L.note],
];
lines.forEach((l) => wi.addRow(l));
wi.getRow(1).font = { bold: true, size: 14 };
wi.eachRow((row) => { row.alignment = { wrapText: true, vertical: 'top' }; row.getCell(1).font = { bold: true }; });
[[5, 'green'], [6, 'yellow'], [7, 'red']].forEach(([n, b]) => paint(wi.getRow(n).getCell(1), b));

const buffer = Buffer.from(await wb.xlsx.writeBuffer());
const binary = await this.helpers.prepareBinaryData(buffer, fileName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

return [{
  json: { fileName, period: periodLabel, planCount: plans.length, summary: { green: counts.green, yellow: counts.yellow, red: counts.red, notCalculated: counts.none } },
  binary: { data: binary },
}];
