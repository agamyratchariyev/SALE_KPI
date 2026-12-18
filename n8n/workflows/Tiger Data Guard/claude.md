# Tiger Data Guard

Karar: ADR-080. n8n workflow adı ve klasör adı aynıdır. n8n'de ID `khDLMEm59UaQH5UZ` (taslak, **pasif**).

## Amaç

Logo Tiger'daki veri hatalarını her gün yakalamak ve sahibine özet mail + konu başına Excel olarak bildirmek: fiyatsız stok, eksi stok, zararına satış, sayım fazla/eksik fişleri, iadeler. Tiger'da hiçbir şey değiştirilmez.

## Durum (2026-12-11)

- **Pasif taslak.** Akış `Mail Gönder (SMTP)` ile biter (eklendi 2026-12-11): `Rapor Hazırla`'nın konu/HTML/metni ve Excel'leri (`Object.keys($binary)`) tek alıcıya gider. Çalıştırma, test ve Publish kullanıcıdadır (`n8n/CLAUDE.md`).
- İlk deneme (yürütme 96) `this.helpers` hatasıyla düştü; binary artık elle kurulur (düzeltildi). Mail düğümü henüz denenmedi.
- Alıcı: Lorem Direktor. Adres yalnız n8n'deki `Mail Gönder (SMTP)` düğümündedir; `project.json`'da `<N8N_DE_TANIMLI>` olarak maskelidir (repoya yazılmaz).

## Tetikleyici

- Cron: her gün 11:00, saat dilimi `Asia/Ashgabat` (workflow ayarı).
- Hata olursa Settings → Error Workflow = `Error Notifier` (`b35EZIgEVTMPp4xN`).

## Akış

```text
Zamanlayıcı → Kontrol 1…5 Sorgusu (zincir; hepsi executeOnce + alwaysOutputData) → Rapor Hazırla (Code, exceljs) → Mail Gönder (SMTP)
```

- Sorgular `Lorem` Tiger veritabanını `MSSQL Lorem` credential'ıyla okur. Sorgu metinleri `sql_scripts/*.sql` ile node'larda aynıdır; biri değişirse öbürü aynı görevde güncellenir (node metni dosyadan üretildi).
- `alwaysOutputData`: kontrol boş dönse bile zincir sürsün diye. `Rapor Hazırla` boş (`{}`) item'ları eler.
- `Rapor Hazırla` (`build_report.js`): konu başına, **yalnız kayıt varsa**, bir `.xlsx` (sayfalar: `Maglumat` + `Düşündiriş`; şüpheli satırlar kırmızı) ve Türkmence HTML mail üretir. Kayıt yoksa o Excel yoktur; hepsi boşsa "Hemme zat düzgün" maili gider (sahip kararı).
- Dil `build_report.js` başındaki `LANG` ('tk' | 'tr'). **Türkmence metinler Türkçe'den benim çevirim; ana dili konuşan biri gözden geçirmelidir.**

## Kontroller ve kurallar (sahip kararları, 2026-12-11)

| # | Dosya | Kural |
| - | ----- | ----- |
| 1 | `01_missing_sale_price.sql` | Kart türü 1 (ticari mal), toplam stok ≥ 1, bugün geçerli satış fiyatı yok. Fiyat = `PRCLIST` `PTYPE 2`, `ACTIVE 0`, `CURRENCY 158` (TMT), `PRICE > 0`, `BEGDATE ≤ bugün ≤ ENDDATE`. Mağazaya göre liste yok. |
| 2 | `02_negative_stock.sql` | Her depoda (firma 3'ün tüm depoları) stok ≤ −1; depo adı/no, ürün, son hareketi yapan kullanıcı. Bir depo eksi, başkası fazla olsa da eksi depo gösterilir. |
| 3 | `03_selling_below_cost.sql` | Satış fiyatı < son alım fiyatı (`STLINE.TRCODE = 1`, aynı birim; KDV/gümrük/nakliye yok; TMT). Birden çok geçerli fiyat varsa en düşüğü. Yalnız aktif ticari mal. |
| 4 | `04_stock_count_slips.sql` | Sayım fazlası/eksiği fişleri, **kayıt tarihi** (`CAPIBLOCK_CREADEDDATE`) dün ve bugün. Fiş tarihi kayıttan 7+ gün eski → `BACKDATED` (şüpheli). |
| 5 | `05_returns.sql` | `STFICHE.TRCODE` 2 (perakende satış iadesi), 3 (toptan satış iadesi), 6 (alım iadesi); faturalı ve irsaliyeli birlikte; kayıt tarihi dün+bugün. Şüpheli: `BACKDATED` (7+ gün), `NEVER_SOLD`, `NOT_SOLD_30D`, `NEVER_PURCHASED`. |

- Her satırda kaydı yapan **kullanıcı adı** vardır (`CAPIBLOCK_CREATEDBY` → `L_CAPIUSER.NAME`). Eksi stokta "son hareketi kaydeden"; fiyatta "fiyatı giren/değiştiren" ve "alım fişini yapan".
- "Bugün" SQL'de `SYSDATETIMEOFFSET() AT TIME ZONE 'West Asia Standard Time'` ile Aşkabat'a göre hesaplanır; parametre yoktur, n8n ifadesi SQL'e eklenmez.
- Doğrulanan Tiger alanları `docs/TIGER_DATA.md` "Tiger Data Guard" bölümündedir.

## Veri erişimi

| Kaynak | Tablo / view | Okuma / yazma | Sorgu dosyası |
| ------ | ------------ | ------------- | ------------- |
| TIGERDB (`Lorem`) | `LG_003_ITEMS`, `LG_003_PRCLIST`, `LG_003_01_GNTOTST`, `LG_003_01_STFICHE`, `LG_003_01_STLINE`, `LG_003_01_INVOICE`, `LG_003_CLCARD`, `L_CAPIWHOUSE`, `L_CAPIDIV`, `L_CAPIUSER` | Yalnız SELECT | `sql_scripts/01…05` |

- KPI_DB'ye erişim ve yazma yoktur (kayıt izi kuralı etkilenmez). Tiger'a doğrudan okuma bu workflow için ADR-080 ile onaylanmış bir istisnadır.
- `sql_scripts/00_verify_tiger_schema.sql`: şema doğrulama (bir kez çalıştırıldı); `L_CAPIUSER`'dan yalnız `NR, NAME` okunur (tabloda parola özetleri vardır).

## Credential ve dış servisler

- `MSSQL Lorem` (id `OVWJfd9XToou7SZm`, Tiger). SMTP credential'ı `buckup.timar@gmail.com` (gönderen).
- Dış çağrı yok. Veri çıkışı yalnız mail: Excel'ler ve özet tek alıcıya gider.

## Bilinen sınırlar ve açık kararlar

- **Sayım fişi kodları doğrulanamadı.** Tiger'da bugün hiç sayım fişi yok (`STFICHE` türleri 1, 2, 6, 7, 25). Logo standardı `50` = sayım fazlası, `51` = sayım eksiği varsaylandı. İlk gerçek fişte teyit edin; yanlışsa `04_stock_count_slips.sql` ve `build_report.js` değişir.
- **Fiyat seçimi:** 434 kartın birden çok geçerli satış fiyatı satırı var (öncelik farkı). Zarar kontrolü en düşüğü alır; Logo'nun hangisini uyguladığı teyit edilmedi.
- **Alım fiyatı = satır `PRICE`** (iskonto sonrası değil). İskontolu alımlarda zarar fazla raporlanabilir. Ayrıca bazı kartlarda alım ile satış arasında ~10 kat fark var (örn. 13200 / 1100); veri hatası mı birim mi, bakılmalı.
- Dün + bugün penceresi nedeniyle 11:00'dan önce girilen kayıtlar iki ardışık mailde görünür (kopya kasıtlı: kayıt kaçmasın).
- Her gün aynı eksi stok/fiyatsız/zararlı satırlar düzelene kadar tam liste gelir (sahip kararı); "yeni/eski" ayrımı yoktur.
- Firma 3 / dönem 01 SQL'e gömülüdür (`LG_003_01_*`). Yeni mali dönemde (`LG_003_02_*`) sorgular güncellenir (docs/TIGER_DATA.md, ADR-054 ile aynı konu).
- Excel dosya adları İngilizce, sayfa ve sütun adları `LANG`'a göredir. 1000'lerce satırlı eksi stok listesi (bugün 911) Gmail'in 25 MB sınırının çok altındadır.
- `KEY_` gibi parola özetleri içeren `L_CAPIUSER` sütunları hiçbir sorguda seçilmez.

## Değiştirme

1. `sql_scripts/*.sql` ya da `build_report.js` düzenlenir.
2. Node'lar n8n'e MCP/UI ile aynı metinle yazılır; `project.json` yeniden export edilir.
3. Test ve Publish kullanıcıdadır.
