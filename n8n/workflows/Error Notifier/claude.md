# Error Notifier

> Diğer n8n workflow'larında oluşan hataları kısa bir maille alıcılara bildirir. Kurallar için `n8n/claude.md`'ye bakın.

## Amaç

Bir workflow hata verdiğinde, hatayı sade Türkçe bir cümleyle açıklayan ve doğrudan n8n'deki o çalıştırmaya götüren bir mail gönderir.

## Tetikleyici

- Tür: Error Trigger (n8n'nin "Error workflow" mekanizması). Zamanlama yok.
- Bu workflow, hata bildirimi istenen her workflow'un **Settings → Error Workflow** alanında seçilmelidir. Bu ayar diğer workflow'larda yapılır; bu workflow'un kendisinde yapılmaz.

## Akış

1. **Hata tetikleyici** — hatalı workflow'un ad, düğüm, hata mesajı ve çalıştırma bağlantısını verir.
2. **Mail metnini hazırla** (Code) — alıcı listesini, konuyu ve HTML gövdeyi üretir. Hata mesajını bilinen kalıplara göre sade Türkçe açıklar; eşleşmezse genel bir açıklama yazar. Ham hata mesajı mailin altında ayrıca yer alır.
3. **Mail gönder** (SMTP, n8n Send Email düğümü) — alıcılara HTML mail gönderir.

## Alıcılar

- `Mail metnini hazırla` düğümündeki `RECIPIENTS` listesinde yazılır.
- Alıcı: Agamyrat Chariyev (agamyrat.chariyev@gmail.com). Yeni alıcı eklemek için listeye yeni bir satır girilir.
- Kullanıcı isteği üzerine adlar ve adresler workflow içinde tutulur. Bu, `n8n/claude.md`'deki "alıcılar repo'ya yazılmaz" tercihinden farklıdır; kullanıcının kararıdır.

## Veri erişimi

- Veritabanı erişimi yok. SQL dosyası yoktur (`sql_scripts/` yalnız zorunlu klasör olarak duruyor).
- Tiger'a erişim yok.

## Credential ve dış servisler

- SMTP credential'ı: `smtp`, ad "SMTP (hata bildirimi)", id `REPLACE_IN_N8N`. Host, port, kullanıcı ve parola yalnız n8n credential deposunda tutulur; repo'da değeri yoktur.
- Gönderen adresi `fromEmail` alanındadır (şu an `TODO: gönderen adresi`).
- Giden dış çağrı: seçilen SMTP sunucusu.

## n8n durumu

- n8n'de oluşturuldu: ID `b35EZIgEVTMPp4xN`, proje: kişisel proje (Leyla Jumayewa). Durum: **pasif, taslak**; hiçbir çalıştırma yapılmadı.
- Mail düğümü Gmail'den SMTP'ye (Send Email) çevrildi; n8n taslağı buna göre güncellendi. SMTP credential'ı ve gönderen adresi kullanıcı tarafından bağlanmalı.
- Gönderen: buckup.timar@gmail.com (SMTP credential'ının hesabı). Taslakta alıcı ve gönderen güncel; **bu sürüm henüz publish edilmedi** (publish, güvenlik kontrolüne takıldığı için yapılmadı).
- Bağlantı değişikliği ve publish: kullanıcı onayıyla yapıldı.

## Bilinen sınırlar ve açık kararlar

- **Sonsuz döngü:** Bu workflow kendi hatasında kendisini tetiklememelidir; Settings → Error Workflow alanı bu workflow'a verilmez.
- **Ortam değişkeni:** n8n varsayılan olarak `$env` erişimini engeller; bu yüzden alıcılar kod içinde tutulur.
- **Bağlantı:** Mailin "Hatayı n8n'de aç" bağlantısı, `execution.url` alanındaki adresin sunucu kısmı `N8N_PUBLIC_URL` (`http://103.220.1.86:5678`) ile değiştirilerek üretilir; localhost kullanılmaz. Bu alan boşsa `N8N_PUBLIC_URL/workflow/<id>` kullanılır.
- **Mail tonu:** Mevcut metin sade ve nettir. İstenen sertlik seviyesi belirsiz (`TODO: BUSINESS DECISION REQUIRED`); karar verildiğinde metin buna göre düzenlenir.
- **Test ve yayın:** Claude bu workflow'u çalıştırmadı, test etmedi ve yayınlamadı. Test ve yayın kullanıcıya aittir.
- **n8n tarafı:** Workflow n8n'de taslak olarak oluşturuldu (yukarıdaki "n8n durumu"). Repo'daki `project.json` ile n8n'deki sürüm, alıcılar girilene kadar aynı kalmalıdır; alıcı değişince iki taraf da güncellenir.
