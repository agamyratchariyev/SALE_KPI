# Send Employee KPI Results

> Bu klasör, eski `KPI mail send` (kaynak `n8n/kpi-mail-send/`, ADR-063) workflow'unun yeniden oluşturulmuş halidir. Mantık, SQL ve mail şablonu aynıdır; yalnız proje adı, node adları ve notlar yeni kurallara göre değiştirildi. Kurallar için `n8n/claude.md`'ye bakın.

## Amaç

Her akşam, açık ya da kapalı dönemdeki her çalışana kendi KPI sonucunu SMTP ile gönderir. Mail içeriği ve kurallar `docs/N8N.md` ve ADR-063'tedir. Sunucudaki n8n workflow'unun adı artık `Send Employee KPI Results`.

## Tetikleyici

- Tür: cron
- Zamanlama: n8n'de her gün 23:00 (Asia/Ashgabat); docs/N8N.md'deki 22:00 ile uyuşmuyor, karar kullanıcıda

## Girdi ve çıktı

- Girdi: KPI_DB'deki dönem planları, puanlar ve sıralama (`sql_scripts/kpi_mail_query.sql`, tek satır, JSON `[payload]`).
- Çıktı: her çalışana SMTP ile kişisel KPI maili (gönderen buckup.timar@gmail.com). Maaş yalnız kişinin kendi mailindedir (ADR-049).

## Veri erişimi

| Kaynak | Tablo / view | Okuma / yazma | Sorgu dosyası |
| ------ | ------------ | ------------- | ------------- |
| KPI_DB | dönem planları, kpi_results, employee_salaries ve ilgili tablolar | Yalnız okuma | `sql_scripts/kpi_mail_query.sql` |

- Tiger'a erişim yok.
- Düğüm "Mailleri Hazırla" (`code`) JSON'u mail gövdesine çevirir; gövde `workflow` içinde gömülüdür.

## Credential ve dış servisler

- KPI_DB: Microsoft SQL credential'ı (değeri repo'da yok).
- SMTP: credential adı "buckup.timar@gmail.com" (değeri repo'da yok).
- Giden dış çağrı: SMTP sunucusu.

## Hata bildirimi

- Settings → Error Workflow alanı `Error Notifier` (ID `b35EZIgEVTMPp4xN`) sunucuda ve `project.json`'da ayarlı.

## Durum farkı (önemli)

- Repo'daki `project.json` içinde `active: false` yazar; ayrıca `id` değeri `KpiMailSend00001`'dir.
- 2026-11-29 tarihinde n8n'de MCP ile yapılan sorguda aynı ada sahip workflow `active: true` olarak göründü (ID `EbBoKmEzkUW3Jhps`). Repo export'u ile sunucu arasında fark olabilir.
- Sunucudaki workflow MCP ile okundu; repo'daki `project.json` canlı export'a göre yazıldı (ID `EbBoKmEzkUW3Jhps`).
- Canlı workflow'da: zamanlama 23:00, gönderim SMTP, araya bir HTML düğümü girmiş.
- Proje Notu'ndaki güncel metin canlı tarafta henüz yok; workflow n8n editöründe açıkken güncellenemedi.

## Bilinen sınırlar ve açık kararlar

- Claude bu workflow'u **çalıştırmadı, test etmedi ve yayınlamadı.** Test ve yayın kararı kullanıcıya aittir.
- Node adları ve notlar güncellendi; proje içeriği (sorgu, kod, gönderim ayarları) değiştirilmedi.
- Mail metni ve sıralama kuralları değişirse önce `n8n/kpi-mail-send/` kaynağı yeniden oluşturulmalı; kaynak dosyalar (build-workflow.mjs, preview.mjs) şu an yok.

## Hata kaydı

- **2026-11-29, execution 73 (18:00 UTC, 23:00 Ashgabat):** `Mail Gönder (SMTP)` düğümü `$('Mailleri hazırla')` ifadesiyle Code düğümüne başvurdu; düğüm adı `Mailleri Hazırla`. n8n düğüm adlarını büyük/küçük harfe duyarlı çözer, "Referenced node doesn't exist" hatası verdi ve mail gönderilmedi. KPI_DB sorgusu ve Code düğümü başarılıydı.
- **Düzeltme:** Üç ifade `$('Mailleri Hazırla')` yapıldı (repo `project.json` ve n8n taslağı). Yayın kullanıcıdadır.
- **Kural:** Düğüm adı değişirse `$('…')` ifadeleri de aynı anda güncellenir; ad ile ifade birebir aynı yazılır.
