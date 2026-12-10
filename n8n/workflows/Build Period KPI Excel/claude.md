# Build Period KPI Excel

## Amaç

Dönemin (ay) KPI sonuçlarını KPI_DB'den okuyup `exceljs` ile renkli bir Excel üretir: başarı/puan hücreleri yeşil, sarı ya da kırmızıdır. Timar'daki n8n Excel akışının KPI karşılığıdır. API'deki şifreli ve kayıt izli Excel'in (ADR-059) yerine geçmez; ondan ayrıdır.

## Durum

- **Taslak, pasif.** Akış `Excel Hazırla`'da biter; mail / Drive / Sheets düğümü **yoktur** (kullanıcı onayıyla eklenir). Çalıştırma, test ve Publish kullanıcıdadır (`n8n/CLAUDE.md`).

## Tetikleyici

- Cron: her gün 23:30 (Asia/Ashgabat). **Geçici varsayım**; asıl zaman sahibin kararı.
- Hata olursa Settings → Error Workflow = `Error Notifier` (`b35EZIgEVTMPp4xN`).

## Akış

```text
Zamanlayıcı → KPI_DB Sorgusu → Excel Hazırla (Code, exceljs)
```

- `sql_scripts/period_kpi_query.sql`, `Send Employee KPI Results` sorgusunun aynısıdır (tek satır, `[payload]` JSON). Biri değişirse öbürü aynı görevde güncellenir.
- Dönem: içinde bulunulan ay, planı yoksa planı olan en yeni ay. Dönemde plan yoksa `payload` NULL'dur ve çıktı boş kalır.
- `Excel Hazırla` (`build_excel.js`) tek item üretir: `json` = `{ fileName, period, planCount, summary }`, `binary.data` = `<yıl-ay>_KPI.xlsx`.
- Sayfalar: **Özet** (plan başına puan, puan hücresi renkli), **Ayrıntı** (KPI satırı başına hedef, gerçekleşen, başarı %, ağırlıklı puan; başarı hücresi renkli), **Bilgi** (dönem, durum, renk kuralları ve adetleri).
- Puanlar saklanmış sonuçlardır; yeniden hesaplanmaz (ADR-041). Başarı % 0–100'dür (`kpi-result-rules.ts`).

## Veri erişimi

| Kaynak | Tablo / view | Okuma / yazma | Sorgu dosyası |
| ------ | ------------ | ------------- | ------------- |
| KPI_DB | `kpi_periods`, `kpi_assignments`, `kpi_assignment_items`, `kpi_results`, `kpi_definitions`, `employees`, `employee_salaries`, `stores` | Yalnız okuma | `sql_scripts/period_kpi_query.sql` |

- Tiger'a erişim yok. KPI_DB'ye yazma yok (kayıt izi etkilenmez).

## Credential ve dış servisler

- `MSSQL KPI` (id `VHDhB6zZ3U2LjEGH`, değer repoda yok). Dış çağrı yok; veri çıkışı yok (mail henüz eklenmedi).

## Açık kararlar (`TODO: BUSINESS DECISION REQUIRED`)

1. **Renk eşikleri:** `GREEN_FROM = 100`, `RED_BELOW = 70`, arası sarı. Geçici varsayım; `build_excel.js` başında.
2. **Maaş:** SQL maaşı okur ama `INCLUDE_SALARY = false` olduğu için dosyaya yazılmaz. Maaşlı dosyanın kime gideceği ve şifre onayı/kayıt izi yerine geçecek bir önlem belirlenmeden açılmaz (ADR-049, ADR-059).
3. **Gönderim:** mail mi, Drive mı, Google Sheets mi? Dış adres onayı (ADR-042) ve alıcı kararı gerekir.
4. **Zamanlama:** 23:30 geçici.
5. **Dil:** KPI adları `LANGUAGE` ile gelir; başlıklar yalnız `tr` ve `en`'dir (`ru`/`tk` İngilizce'ye düşer).

## Değiştirme

1. `build_excel.js` ya da `sql_scripts/*.sql` düzenlenir.
2. Node'lar n8n'e aynı metinle yazılır; `project.json` yeniden export edilir.
3. Test ve Publish kullanıcıdadır.
