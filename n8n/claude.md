# n8n Projeleri — Claude Kuralları

Bu klasör, Retail KPI Platform için yazılan n8n workflow'larının **kaynağını** tutar. Workflow'lar n8n'in `n8n_data` volume'ünde yaşar; buradaki dosyalar onların kaynağı ve yedeğidir. Genel proje kuralları için kök dizindeki `AGENTS.md` ve `docs/N8N.md` geçerlidir.

## Klasör yapısı

```
n8n/
├── claude.md                       ← bu dosya (n8n kuralları)
├── .mcp.json                       ← n8n MCP bağlantısı (git'e girmez, gizli olabilir)
└── workflows/
    ├── _template/                  ← yeni workflow için kopyalanacak iskelet
    │   ├── claude.md
    │   ├── project.json
    │   └── sql_scripts/
    └── <Proje Adı>/                ← her yeni workflow için bir klasör (İngilizce, Title Case)
        ├── claude.md               ← bu workflow'a özel notlar
        ├── project.json            ← n8n workflow export'u (tam JSON)
        └── sql_scripts/            ← workflow'un kullandığı SQL'ler (zorunlu)
```

### Kesin kurallar

- **Yeni workflow** `n8n/workflows/<Proje Adı>/` altında açılır.

### Adlandırma ve hata bildirimi kuralları (zorunlu)

- **Proje adı İngilizce ve Title Case**'tir, küçük harf ya da alt çizgi kullanılmaz: `Error Notifier`, `Send Employee KPI Results`. Aynı ad n8n'deki workflow adı ve klasör adı olur.
- **Her node anlaşılır bir ad alır** (ör. `Mail Gönder`, `KPI_DB Sorgusu`); `Set`, `HTTP Request`, `Code` gibi varsayılan adlar bırakılmaz.
- **Her projede bir "Proje Notu" (sticky note) bulunur**: projenin ne yaptığını, tetikleyicisini ve hata durumunda ne olduğunu anlatır.
- **Tüm projelerde hata bildirimi açıktır:** Settings → Error Workflow alanına `Error Notifier` seçilir. İstisna yalnız `Error Notifier`'ın kendisidir (kendi hatasında döngü olur).
- Yeni proje eklenirken bu dört kural `project.json` ve n8n'de birlikte uygulanır.
- **`sql_scripts/` her workflow'da zorunludur**, workflow SQL kullanmasa bile klasör bulunur (boşken `.gitkeep` ile tutulur). Workflow'un kullandığı her sorgu ayrı `.sql` dosyası olarak burada durur; n8n node'una metin olarak gömülmek zorunda değildir. Dosya adı, sorgunun ne yaptığını anlatır (`store_daily_sales.sql`).
- **`project.json`** her workflow'un n8n export'udur (Workflow → Download). Node'lar, bağlantılar, ayarlar ve credential **referansları** dahil tam JSON olur; credential değerleri ve parolalar hiçbir zaman bu dosyada bulunmaz.
- **Her workflow klasöründe `claude.md`** bulunur: workflow'un amacı, tetikleyici (cron/webhook), girdi/çıktı, kullandığı tablolar ve sorgular, bağımlılıklar ve bilinen sınırlar yazılır.
- **`n8n/` klasörü `docker/` altına taşınmaz.** Docker dosyaları `docker/n8n/` içinde kalır; `docker-compose.yml` yalnız onlara bakar.
- **`n8n/.mcp.json` git'e girmez** (`.gitignore`). Dosyada MCP sunucu adresi ve token olabilir; token'ı dosyaya gerçek değer olarak yazmak yerine ortam değişkeni kullanın.

## SQL ve veri erişimi

- n8n yalnız **KPI_DB** üzerinde okur/yazar; **TIGERDB salt okunurdur** (AGENTS.md). Tiger'a yazan hiçbir workflow veya SQL eklenmez.
- **İstisna (ADR-080):** `Tiger Data Guard` Tiger'ı `MSSQL Lorem` credential'ıyla doğrudan, yalnız SELECT ile okur. Başka bir workflow Tiger'a bağlanacaksa ayrı onay ve ADR gerekir.
- Tiger'dan KPI hesabı yapılmaz; hesap API worker'ında yapılır ve KPI_DB'ye yazılır. n8n yalnız KPI_DB'deki hazır sonuçları okur (ADR-063 — `kpi-mail-send` salt okunur). Dashboard isteklerinde ağır Tiger hesabı yoktur.
- Her SQL **parametreli** yazılır. Kullanıcı girdisi veya n8n ifadesi SQL metnine birleştirilmez (`@param` kullanılır).
- Tiger tablo adları yalnız `docs/TIGER_DATA.md`'de belgelenmiş olanlardır; belgede olmayan tablo/alan eklenmeden önce belge güncellenir.
- Şema değişikliği gerekiyorsa n8n'den yapılmaz; `apps/api` migration'ı ile yapılır (AGENTS.md "Veritabanı ve migration").

## Kayıt izi (AuditedEntity kuralı)

- n8n bir KPI_DB tablosuna **yazıyorsa** (INSERT/UPDATE/DELETE) bu yazma kayıt izini bypass eder. Bu yüzden n8n'in KPI_DB'ye yazması yalnız açıkça onaylanmış durumlarda yapılır ve workflow'un `claude.md` dosyasında gerekçesi yazılır.
- Yazma gerekiyorsa tercih edilen yol: n8n → API endpoint'i (yetkili, `AuditService` üzerinden). Doğrudan SQL yazımı son çaredir.

## Gizlilik ve güvenlik

- Mail, telefon, maaş gibi kişisel veriler workflow JSON'unda, `sql_scripts/`'te veya `claude.md`'de **örnek olarak bile** gerçek değerle yazılmaz.
- Credential'lar yalnız n8n'in credential deposunda tutulur; `project.json` içinde yalnız ad/id referansı bulunur.
- Dış servise (e-posta, webhook, HTTP) giden veri, workflow `claude.md`'sinde listelenir.
- Yerel dışı ağa çıkan her HTTP çağrısı CSP ve "internetten hiçbir şey yüklenmez" kuralına (ADR-042) tabidir; yeni dış adres için kullanıcı onayı gerekir.

## project.json ve sürüm takibi

- Workflow değiştirildiğinde n8n'den yeniden export alınır ve `project.json` güncellenir. Dosyayı elle düzenlemek yerine n8n'den export almak tercih edilir.
- Export'ta `id`, `versionId`, `updatedAt` gibi ortama özgü alanlar değişir; diff okunurken bunlar gürültü sayılır.
- Export'a gerçek e-posta adresi, webhook URL'si içinde token veya tahsis edilmiş ID koymayın; ortama özgü değerler workflow `claude.md`'sinde açıklanır.

## Yeni workflow nasıl eklenir

1. `n8n/workflows/_template/` klasörünü `n8n/workflows/<workflow_adi>/` olarak kopyalayın.
2. `claude.md` dosyasını doldurun.
3. n8n'de workflow'u oluşturup Download ile `project.json`'a aktarın.
4. Kullanılan SQL'leri `sql_scripts/` altına ayrı dosyalar olarak yazın.
5. `docs/N8N.md`'ye kısa bir bölüm ekleyin (AGENTS.md dokümantasyon kuralı).

## Claude için notlar

- Bir workflow'a dokunmadan önce o workflow'un `claude.md`'sini ve `project.json`'ını okuyun.
- n8n MCP üzerinden değişiklik yapılırsa, sonucu `project.json` ve `sql_scripts/` ile eşitleyin; repo ile n8n'in ayrışmasına izin vermeyin.
- Kurallar belirsizse (ör. yeni bir tabloya yazım) tahmin etmeyin: `TODO: BUSINESS DECISION REQUIRED` diye işaretleyip kullanıcıya sorun.

## Çalıştırma, test ve yayın izni (zorunlu)

- Claude bir n8n workflow'unu **kendiliğinden çalıştırmaz, test etmez ve Publish/Activate yapmaz.** Testi yalnız kullanıcı başlatır.
- Claude workflow'u hazırlar ve test için ne yapılacağını önerir; "Publish'a alalım mı?" diye sormaz.
- Kullanıcı testi yaptıktan sonra sonucu bildirirse Claude `project.json` ve `sql_scripts/` tarafında gerekli düzeltmeleri yapar. Publish kararı kullanıcıdadır.
- Kullanıcının verdiği MCP ile n8n'de yalnız **okuma** ve **taslak oluşturma** dışında bir işlem yapılmaz; execute, activate ve publish çağrıları yapılmaz.

## Hata bildirim workflow'u (planlanan)

- Amaç: n8n workflow'larında oluşan hataları anlaşılır bir maille 1–2 kişiye bildirmek.
- Alıcılar (isim ve e-posta) **repo'ya yazılmaz**; n8n ortam değişkeni ya da credential ile verilir (gizlilik kuralı).
- Mail kısa ve özet olur: hangi workflow, hangi node, ne zaman, hata neden bir cümleyle, ve tıklanabilir bir n8n workflow bağlantısı (doğrudan o workflow'a açılır).
- Hata metni teknik yığın izi yerine insanın anlayacağı bir cümle olur; ham hata ayrıca bir satır olarak eklenir.
- Bu workflow'un tasarımı kullanıcı onayıyla kesinleşir; test ve yayın kullanıcıya aittir (yukarıdaki kural).
