/*
  Tiger Data Guard — "Rapor Hazırla" Code düğümünün kaynağı (n8n Code node, Run Once for All Items).

  Girdi : beş kontrol sorgusunun çıktısı ($('Kontrol N Sorgusu').all()); sorgular sql_scripts/ altındadır.
  Çıktı : TEK item.
    json   = { subject, html, text, total, summary[], attachmentNames[], reportDate }
    binary = boş olmayan her kontrol için bir .xlsx (file1 … file5). Kayıt yoksa o kontrol için Excel YOKTUR.
  Mail BURADA gönderilmez; "Mail Gönder" düğümü kullanıcı onayıyla sonradan eklenir (alıcı n8n ayarında).

  Dil: LANG = 'tk' (Türkmence, sahibin kararı) ya da 'tr'. Metinler aşağıdaki T sözlüğündedir.
  Şüpheli kodları (BACKDATED, NEVER_SOLD, NOT_SOLD_30D, NEVER_PURCHASED) SQL'den gelir; açıklaması burada üretilir.
*/
const ExcelJS = require('exceljs');

const LANG = 'tk';
const BRAND = 'Tiger Data Guard';

// ---------------------------------------------------------------- metinler
const T = {
  tk: {
    title: 'Gündelik barlag',
    allOk: 'Hemme zat düzgün — şu gün üçin hiç hili ýalňyşlyk tapylmady.',
    someIssues: 'Üns beriň: aşakdaky ýalňyşlyklary düzetmek zerur.',
    hello: 'Salam!',
    intro: 'Logo Tiger maglumatlary awtomatiki barlandy. Jemleýji netije:',
    attached: 'Goşulan Excel faýllary',
    noAttach: 'Goşmaça faýl ýok — ähli barlaglar boş.',
    examples: 'Mysallar',
    footer: 'Bu hat awtomatiki iberildi. Maglumatlar diňe okalýar; Tiger-de hiç zat üýtgedilmeýär.',
    rows: 'ýazgy', docs: 'resminama', items: 'haryt', depots: 'ammar', suspicious: 'şübheli',
    worst: 'iň erbet',
    sheetData: 'Maglumat', sheetInfo: 'Düşündiriş',
    howToFix: 'Nädip düzetmeli', rule: 'Barlag düzgüni', cols: 'Sütünler', suspiciousNote: 'Gyzyl setirler — şübheli ýagdaý; hakyky barlag geçirmegiňizi maslahat berýäris.',
    c1: 'Bahasyz harytlar', c2: 'Minus galyndy', c3: 'Zyýanyna satuw', c4: 'Sanawda artykmaç/kemlik', c5: 'Yzyna gaýtarmalar',
    c1d: 'Ammarda galyndysy bar, ýöne şu gün güýçde bolan satuw bahasy ýok.',
    c2d: 'Ammar boýunça galyndy −1 ýa-da ondan az. Geçirilmedik transfer ýa-da artykmaç satuw bolup biler.',
    c3d: 'Satuw bahasy soňky satyn alyş bahasyndan pes — her satuwda zyýan.',
    c4d: 'Düýnki we şu günki ýazga alnan sanaw (artykmaç/kemlik) resminamalary.',
    c5d: 'Düýnki we şu günki ýazga alnan yzyna gaýtarmalar (iade).',
    reasons: {
      NO_PRICE: 'Baha hiç haçan girizilmändir.',
      PRICE_NOT_VALID_TODAY: 'Baha bar, ýöne şu gün güýçde däl (möhleti gutarypdyr ýa-da entek başlanmandyr).',
      BACKDATED: (n) => 'Resminamanyň senesi ýazga alnan senesinden ' + n + ' gün öň (yzky sene bilen girizilen).',
      NEVER_SOLD: () => 'Bu haryt hiç haçan satylmandyr, ýöne yzyna alnypdyr.',
      NOT_SOLD_30D: (d) => 'Bu haryt soňky 30+ gün satylmandyr (soňky satuw: ' + d + ').',
      NEVER_PURCHASED: () => 'Bu harydyň hiç hili satyn alnyşy ýok.',
    },
    types: {
      COUNT_SURPLUS: 'Sanaw artykmaçlygy', COUNT_SHORTAGE: 'Sanaw kemligi',
      RETURN_RETAIL_SALE: 'Bölek satuw iadesi', RETURN_WHOLESALE_SALE: 'Ujypsyz satuw iadesi', RETURN_PURCHASE: 'Satyn alyş iadesi',
    },
    info: {
      c1: { rule: 'Haryt kartynyň görnüşi "söwda harydy"; ähli ammarlardaky jemi galyndy ≥ 1; şu gün (Aşgabat) güýçde bolan satuw bahasy (TMT, > 0) ýok.', fix: 'Harydyň satuw bahasyny Logo Tiger-de giriziň ýa-da möhletini uzaldyň.' },
      c2: { rule: 'Islendik ammarda galyndy ≤ −1. Bir ammarda minus, başga ammarda artykmaç bolsa-da, minus ammar aýratyn görkezilýär.', fix: 'Transfer geçirilmedikmi ýa-da artyk satylmadykmy barlaň; sanaw ýa-da düzediş resminamasy giriziň.' },
      c3: { rule: 'Aktiw söwda harydy; şu gün güýçde bolan iň pes satuw bahasy < soňky satyn alyş bahasy (şol bir ölçeg birligi, TMT; KDV, gümrük we daşamak hasaba alynmaýar).', fix: 'Satuw bahasyny ýa-da ýalňyş girizilen satyn alyş bahasyny düzediň.' },
      c4: { rule: 'Ýazga alnan senesi düýn ýa-da şu gün. Resminamanyň senesi ýazga alnan senesinden 7+ gün öň bolsa — şübheli.', fix: 'Sanawy dogrylaň; yzky senelenen girizmeleri girizen adamdan soraň.' },
      c5: { rule: 'Ýazga alnan senesi düýn ýa-da şu gün. Şübheli: 7+ gün öňki sene; hiç haçan satylmadyk haryt; 30+ gün satylmadyk haryt; hiç haçan satyn alynmadyk haryt.', fix: 'Şübheli iadeleri resminamasy bilen deňeşdiriň; zerur bolsa girizen adamdan soraň.' },
    },
    col: {
      kart_kodu: 'Kart kody', malzeme: 'Haryt', grup: 'Topar', toplam_stok: 'Jemi galyndy', stoklu_depolar: 'Galyndyly ammarlar',
      neden: 'Sebäp', son_kayitli_fiyat: 'Soňky ýazylan baha', son_fiyat_baslangic: 'Bahanyň başlangyjy', son_fiyat_bitis: 'Bahanyň soňy',
      kart_olusturma_tarihi: 'Kart döredilen sene', karti_acan_kullanici: 'Kartyň döreden ulanyjysy', son_fiyati_giren_kullanici: 'Bahany giren ulanyjy',
      depo_no: 'Ammar №', depo_adi: 'Ammar', depo_stoku: 'Ammardaky galyndy', tum_depolar_toplami: 'Ähli ammarlaryň jemi', kart_durumu: 'Kartyň ýagdaýy',
      son_hareket_fis_no: 'Soňky hereket resminamasy', son_hareket_fis_turu: 'Resminama görnüşi (kod)', son_hareket_tarihi: 'Soňky hereket senesi', son_hareketi_yapan_kullanici: 'Soňky hereketi ýazan ulanyjy',
      son_alim_fiyati: 'Soňky satyn alyş bahasy', son_alim_tarihi: 'Satyn alyş senesi', son_alim_fis_no: 'Satyn alyş resminamasy', alim_fisini_yapan_kullanici: 'Satyn alyşy ýazan ulanyjy',
      satis_fiyati: 'Satuw bahasy', fiyat_baslangic: 'Bahanyň başlangyjy', fiyat_bitis: 'Bahanyň soňy', birim_zarar: 'Bir birlige zyýan', zarar_yuzdesi: 'Zyýan %',
      gecerli_fiyat_sayisi: 'Güýçdäki baha sany', fiyati_giren_kullanici: 'Bahany giren ulanyjy', fiyat_giris_tarihi: 'Baha girizilen sene',
      fiyati_son_degistiren_kullanici: 'Bahany soň üýtgeden ulanyjy', fiyat_degisiklik_tarihi: 'Baha üýtgedilen sene',
      fis_turu: 'Görnüşi', fis_no: 'Resminama №', fis_tarihi: 'Resminama senesi', kayit_tarihi: 'Ýazga alnan sene', kayit_saati: 'Wagty', geriye_tarih_gun: 'Yzky sene (gün)',
      miktar: 'Mukdar', kaydi_yapan_kullanici: 'Ýazgyny giren ulanyjy', supheli_aciklama: 'Şübheli düşündiriş',
      iade_turu: 'Iade görnüşi', fatura_no: 'Faktura №', is_yeri: 'Iş ýeri', cari: 'Müşderi / satyjy', birim_fiyat: 'Birlik bahasy', tutar: 'Jemi',
      iadeyi_kaydeden_kullanici: 'Iadäni girizen ulanyjy', son_satis_tarihi: 'Soňky satuw senesi',
    },
  },
  tr: {
    title: 'Günlük Kontrol',
    allOk: 'Her şey yolunda — bugün hiçbir hata bulunamadı.',
    someIssues: 'Dikkat: aşağıdaki hataların düzeltilmesi gerekiyor.',
    hello: 'Merhaba,',
    intro: 'Logo Tiger verileri otomatik kontrol edildi. Özet:',
    attached: 'Ekli Excel dosyaları',
    noAttach: 'Ek dosya yok — bütün kontroller boş.',
    examples: 'Örnekler',
    footer: 'Bu mail otomatik gönderildi. Veriler yalnız okunur; Tiger üzerinde hiçbir şey değiştirilmez.',
    rows: 'kayıt', docs: 'fiş', items: 'ürün', depots: 'depo', suspicious: 'şüpheli',
    worst: 'en kötü',
    sheetData: 'Veri', sheetInfo: 'Açıklama',
    howToFix: 'Nasıl düzeltilir', rule: 'Kontrol kuralı', cols: 'Sütunlar', suspiciousNote: 'Kırmızı satırlar şüpheli durumdur; gerçek bir kontrol yapmanızı öneririz.',
    c1: 'Satış fiyatı olmayan ürünler', c2: 'Eksi stok', c3: 'Zararına satış', c4: 'Sayım eksik/fazla fişleri', c5: 'İadeler',
    c1d: 'Stokta var ama bugün geçerli satış fiyatı yok.',
    c2d: 'Depo bazında stok −1 ve altı. Transfer yapılmamış ya da fazla satılmış olabilir.',
    c3d: 'Satış fiyatı son alım fiyatının altında — her satışta zarar.',
    c4d: 'Dün ve bugün kaydedilen sayım fazlası/eksiği fişleri.',
    c5d: 'Dün ve bugün kaydedilen iadeler.',
    reasons: {
      NO_PRICE: 'Hiç fiyat girilmemiş.',
      PRICE_NOT_VALID_TODAY: 'Fiyat var ama bugün geçerli değil (süresi dolmuş ya da henüz başlamamış).',
      BACKDATED: (n) => 'Fiş tarihi kayıt tarihinden ' + n + ' gün geride (geriye tarihli giriş).',
      NEVER_SOLD: () => 'Bu malzeme hiç satılmamış, yine de iade alınmış.',
      NOT_SOLD_30D: (d) => 'Bu malzeme son 30+ gündür satılmamış (son satış: ' + d + ').',
      NEVER_PURCHASED: () => 'Bu malzemeye hiç alım yapılmamış.',
    },
    types: {
      COUNT_SURPLUS: 'Sayım fazlası', COUNT_SHORTAGE: 'Sayım eksiği',
      RETURN_RETAIL_SALE: 'Perakende satış iadesi', RETURN_WHOLESALE_SALE: 'Toptan satış iadesi', RETURN_PURCHASE: 'Alım iadesi',
    },
    info: {
      c1: { rule: 'Kart türü ticari mal; bütün depoların toplam stoğu ≥ 1; bugün (Aşkabat) geçerli satış fiyatı (TMT, > 0) yok.', fix: 'Logo Tiger\'da ürüne satış fiyatı girin ya da süresini uzatın.' },
      c2: { rule: 'Herhangi bir depoda stok ≤ −1. Başka depoda fazla olsa bile eksi depo ayrıca gösterilir.', fix: 'Transfer yapılmamış ya da fazla satılmış mı bakın; sayım ya da düzeltme fişi girin.' },
      c3: { rule: 'Aktif ticari mal; bugün geçerli en düşük satış fiyatı < son alım fiyatı (aynı birim, TMT; KDV, gümrük, nakliye yok).', fix: 'Satış fiyatını ya da yanlış girilmiş alım fiyatını düzeltin.' },
      c4: { rule: 'Kayıt tarihi dün ya da bugün. Fiş tarihi kayıt tarihinden 7+ gün geride ise şüpheli.', fix: 'Sayımı doğrulayın; geriye tarihli girişi yapana sorun.' },
      c5: { rule: 'Kayıt tarihi dün ya da bugün. Şüpheli: 7+ gün geriye tarih; hiç satılmamış ürün; 30+ gündür satılmamış ürün; hiç alım yapılmamış ürün.', fix: 'Şüpheli iadeleri belgeyle karşılaştırın; gerekirse kaydeden kişiye sorun.' },
    },
    col: {
      kart_kodu: 'Kart kodu', malzeme: 'Malzeme', grup: 'Grup', toplam_stok: 'Toplam stok', stoklu_depolar: 'Stoklu depolar',
      neden: 'Neden', son_kayitli_fiyat: 'Son kayıtlı fiyat', son_fiyat_baslangic: 'Fiyat başlangıcı', son_fiyat_bitis: 'Fiyat bitişi',
      kart_olusturma_tarihi: 'Kart açılış tarihi', karti_acan_kullanici: 'Kartı açan kullanıcı', son_fiyati_giren_kullanici: 'Fiyatı giren kullanıcı',
      depo_no: 'Depo no', depo_adi: 'Depo', depo_stoku: 'Depo stoku', tum_depolar_toplami: 'Tüm depolar toplamı', kart_durumu: 'Kart durumu',
      son_hareket_fis_no: 'Son hareket fişi', son_hareket_fis_turu: 'Fiş türü (kod)', son_hareket_tarihi: 'Son hareket tarihi', son_hareketi_yapan_kullanici: 'Son hareketi kaydeden kullanıcı',
      son_alim_fiyati: 'Son alım fiyatı', son_alim_tarihi: 'Alım tarihi', son_alim_fis_no: 'Alım fişi', alim_fisini_yapan_kullanici: 'Alımı kaydeden kullanıcı',
      satis_fiyati: 'Satış fiyatı', fiyat_baslangic: 'Fiyat başlangıcı', fiyat_bitis: 'Fiyat bitişi', birim_zarar: 'Birim zarar', zarar_yuzdesi: 'Zarar %',
      gecerli_fiyat_sayisi: 'Geçerli fiyat sayısı', fiyati_giren_kullanici: 'Fiyatı giren kullanıcı', fiyat_giris_tarihi: 'Fiyat giriş tarihi',
      fiyati_son_degistiren_kullanici: 'Fiyatı son değiştiren kullanıcı', fiyat_degisiklik_tarihi: 'Fiyat değişiklik tarihi',
      fis_turu: 'Tür', fis_no: 'Fiş no', fis_tarihi: 'Fiş tarihi', kayit_tarihi: 'Kayıt tarihi', kayit_saati: 'Saat', geriye_tarih_gun: 'Geriye tarih (gün)',
      miktar: 'Miktar', kaydi_yapan_kullanici: 'Kaydı yapan kullanıcı', supheli_aciklama: 'Şüpheli açıklaması',
      iade_turu: 'İade türü', fatura_no: 'Fatura no', is_yeri: 'İş yeri', cari: 'Cari', birim_fiyat: 'Birim fiyat', tutar: 'Tutar',
      iadeyi_kaydeden_kullanici: 'İadeyi kaydeden kullanıcı', son_satis_tarihi: 'Son satış tarihi',
    },
  },
}[LANG];

// ---------------------------------------------------------------- kontroller
const CHECKS = [
  { key: 'c1', node: 'Kontrol 1 Sorgusu', file: 'Tiger_Data_Guard_1_Missing_Sale_Price',
    cols: ['kart_kodu', 'malzeme', 'grup', 'toplam_stok', 'stoklu_depolar', 'neden', 'son_kayitli_fiyat', 'son_fiyat_baslangic', 'son_fiyat_bitis', 'kart_olusturma_tarihi', 'karti_acan_kullanici', 'son_fiyati_giren_kullanici'] },
  { key: 'c2', node: 'Kontrol 2 Sorgusu', file: 'Tiger_Data_Guard_2_Negative_Stock',
    cols: ['depo_no', 'depo_adi', 'kart_kodu', 'malzeme', 'grup', 'depo_stoku', 'tum_depolar_toplami', 'kart_durumu', 'son_hareket_fis_no', 'son_hareket_fis_turu', 'son_hareket_tarihi', 'son_hareketi_yapan_kullanici'] },
  { key: 'c3', node: 'Kontrol 3 Sorgusu', file: 'Tiger_Data_Guard_3_Selling_Below_Cost',
    cols: ['kart_kodu', 'malzeme', 'grup', 'toplam_stok', 'son_alim_fiyati', 'son_alim_tarihi', 'son_alim_fis_no', 'alim_fisini_yapan_kullanici', 'satis_fiyati', 'fiyat_baslangic', 'fiyat_bitis', 'birim_zarar', 'zarar_yuzdesi', 'gecerli_fiyat_sayisi', 'fiyati_giren_kullanici', 'fiyat_giris_tarihi', 'fiyati_son_degistiren_kullanici', 'fiyat_degisiklik_tarihi'] },
  { key: 'c4', node: 'Kontrol 4 Sorgusu', file: 'Tiger_Data_Guard_4_Stock_Count_Slips',
    cols: ['fis_turu', 'fis_no', 'fis_tarihi', 'kayit_tarihi', 'kayit_saati', 'geriye_tarih_gun', 'depo_no', 'depo_adi', 'kart_kodu', 'malzeme', 'grup', 'miktar', 'kaydi_yapan_kullanici', 'supheli_aciklama'] },
  { key: 'c5', node: 'Kontrol 5 Sorgusu', file: 'Tiger_Data_Guard_5_Returns',
    cols: ['iade_turu', 'fis_no', 'fatura_no', 'fis_tarihi', 'kayit_tarihi', 'kayit_saati', 'geriye_tarih_gun', 'is_yeri', 'depo_no', 'depo_adi', 'cari', 'kart_kodu', 'malzeme', 'grup', 'miktar', 'birim_fiyat', 'tutar', 'iadeyi_kaydeden_kullanici', 'son_satis_tarihi', 'supheli_aciklama'] },
];
const DATE_COLS = new Set(['son_fiyat_baslangic', 'son_fiyat_bitis', 'kart_olusturma_tarihi', 'son_hareket_tarihi', 'son_alim_tarihi', 'fiyat_baslangic', 'fiyat_bitis', 'fiyat_giris_tarihi', 'fiyat_degisiklik_tarihi', 'fis_tarihi', 'kayit_tarihi', 'son_satis_tarihi']);

// ---------------------------------------------------------------- yardımcılar
const reportDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ashgabat' }).format(new Date()); // yyyy-mm-dd
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (v) => (v == null || v === '' ? '' : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10));
const num = (v) => (typeof v === 'number' ? v : (v == null || v === '' ? '' : Number(v)));

const readRows = (name) => $(name).all().map((i) => i.json).filter((j) => j && Object.keys(j).length > 0);

function reasonText(row) {
  const parts = [];
  for (const code of String(row.supheli_nedenler || '').split(' ').filter(Boolean)) {
    const fn = T.reasons[code];
    if (typeof fn === 'function') parts.push(fn(code === 'BACKDATED' ? row.geriye_tarih_gun : day(row.son_satis_tarihi)));
  }
  return parts.join(' ');
}

function prepare(check, rows) {
  return rows.map((r) => {
    const o = Object.assign({}, r);
    if (check.key === 'c1') o.neden = T.reasons[r.neden] || r.neden;
    if (check.key === 'c4') o.fis_turu = T.types[r.fis_turu] || r.fis_turu;
    if (check.key === 'c5') o.iade_turu = T.types[r.iade_turu] || r.iade_turu;
    if (check.key === 'c4' || check.key === 'c5') { o.supheli_aciklama = reasonText(r); o._suspicious = o.supheli_aciklama !== ''; }
    for (const c of check.cols) if (DATE_COLS.has(c)) o[c] = day(o[c]);
    return o;
  });
}

async function buildWorkbook(check, prepared) {
  const wb = new ExcelJS.Workbook();
  wb.creator = BRAND;
  const ws = wb.addWorksheet(T.sheetData, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = check.cols.map((c) => ({ header: T.col[c] || c, key: c, width: Math.min(40, Math.max(12, (T.col[c] || c).length + 4)) }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  head.alignment = { vertical: 'middle', wrapText: true };
  head.height = 28;
  for (const r of prepared) {
    const row = ws.addRow(check.cols.map((c) => (DATE_COLS.has(c) ? r[c] : (typeof r[c] === 'number' ? r[c] : (r[c] == null ? '' : r[c])))));
    if (r._suspicious) row.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } }; });
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: check.cols.length } };
  const si = wb.addWorksheet(T.sheetInfo);
  si.getColumn(1).width = 24; si.getColumn(2).width = 110;
  const info = T.info[check.key];
  const lines = [
    [BRAND + ' — ' + reportDate, ''],
    [T[check.key], T[check.key + 'd']],
    [T.rule, info.rule],
    [T.howToFix, info.fix],
  ];
  if (check.key === 'c4' || check.key === 'c5') lines.push(['', T.suspiciousNote]);
  lines.push([T.cols, check.cols.map((c) => T.col[c] || c).join(' | ')]);
  lines.forEach((l) => si.addRow(l));
  si.getRow(1).font = { bold: true, size: 14 };
  si.eachRow((row) => { row.alignment = { wrapText: true, vertical: 'top' }; row.getCell(1).font = { bold: true }; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------------------------------------------------------- hesap
const summary = [];
const binary = {};
const attachmentNames = [];
let n = 0;

for (const check of CHECKS) {
  const raw = readRows(check.node);
  const prepared = prepare(check, raw);
  const distinct = (k) => new Set(raw.map((r) => r[k])).size;
  const s = { key: check.key, title: T[check.key], desc: T[check.key + 'd'], count: raw.length, lines: [], examples: [] };
  if (check.key === 'c1') {
    s.lines.push(raw.length + ' ' + T.items);
  } else if (check.key === 'c2') {
    s.lines.push(raw.length + ' ' + T.rows + ' · ' + distinct('kart_kodu') + ' ' + T.items + ' · ' + distinct('depo_no') + ' ' + T.depots);
  } else if (check.key === 'c3') {
    const worst = raw.reduce((m, r) => (m == null || Number(r.zarar_yuzdesi) > Number(m.zarar_yuzdesi) ? r : m), null);
    s.lines.push(raw.length + ' ' + T.items + (worst ? ' · ' + T.worst + ': ' + worst.zarar_yuzdesi + ' %' : ''));
  } else {
    const docs = distinct('fis_no');
    const susp = new Set(prepared.filter((p) => p._suspicious).map((p) => p.fis_no)).size;
    s.count = docs;
    s.suspicious = susp;
    s.lines.push(docs + ' ' + T.docs + ' · ' + susp + ' ' + T.suspicious);
  }
  s.examples = prepared.slice(0, 3).map((p) => (p.kart_kodu || '') + ' ' + (p.malzeme || '') + (p.depo_adi ? ' · ' + p.depo_adi : '') + (p.kaydi_yapan_kullanici || p.iadeyi_kaydeden_kullanici ? ' · ' + (p.kaydi_yapan_kullanici || p.iadeyi_kaydeden_kullanici) : ''));
  summary.push(s);
  if (raw.length > 0) {
    n += 1;
    const filename = check.file + '_' + reportDate + '.xlsx';
    const buf = await buildWorkbook(check, prepared);
    // task runner'da `this.helpers` yoktur (execution 96 hatası); binary elle kurulur.
    binary['file' + n] = {
      data: buf.toString('base64'),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: filename,
      fileExtension: 'xlsx',
    };
    attachmentNames.push(filename);
    s.file = filename;
  }
}

const total = summary.reduce((a, s) => a + s.count, 0);
const suspiciousTotal = summary.reduce((a, s) => a + (s.suspicious || 0), 0);

// ---------------------------------------------------------------- mail
const ok = total === 0;
const subject = BRAND + ' · ' + reportDate + ' · ' + (ok ? T.allOk.split(' —')[0] : T.someIssues.split(':')[0] + ': ' + total);
const color = ok ? '#15803d' : (suspiciousTotal > 0 ? '#b91c1c' : '#b45309');
const bg = ok ? '#f0fdf4' : (suspiciousTotal > 0 ? '#fef2f2' : '#fffbeb');

const cards = summary.map((s) => {
  const has = s.count > 0;
  const badge = has ? '#b91c1c' : '#15803d';
  const ex = has && s.examples.length ? '<div style="margin-top:6px;font-size:12px;color:#6b7280">' + T.examples + ': ' + s.examples.map(esc).join(' &nbsp;|&nbsp; ') + '</div>' : '';
  return '<tr><td style="padding:12px 14px;border:1px solid #e5e7eb;border-radius:8px">'
    + '<div style="font-size:15px;font-weight:700;color:#111827">' + esc(s.title) + '</div>'
    + '<div style="font-size:12px;color:#6b7280;margin:2px 0 6px">' + esc(s.desc) + '</div>'
    + '<div style="font-size:18px;font-weight:700;color:' + badge + '">' + (has ? esc(s.lines.join('')) : '0 ✓') + '</div>'
    + ex + '</td></tr><tr><td style="height:8px"></td></tr>';
}).join('');

const files = attachmentNames.length
  ? '<ul style="margin:6px 0 0 18px;padding:0;font-size:13px;color:#374151">' + attachmentNames.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>'
  : '<div style="font-size:13px;color:#374151">' + T.noAttach + '</div>';

const html = '<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif">'
  + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px">'
  + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden">'
  + '<tr><td style="background:#111827;color:#ffffff;padding:18px 20px"><div style="font-size:20px;font-weight:700">🐯 ' + BRAND + '</div>'
  + '<div style="font-size:13px;opacity:.8">' + esc(T.title) + ' · ' + reportDate + '</div></td></tr>'
  + '<tr><td style="padding:16px 20px"><div style="background:' + bg + ';color:' + color + ';border-radius:8px;padding:12px 14px;font-size:15px;font-weight:700">' + esc(ok ? T.allOk : T.someIssues) + '</div>'
  + '<p style="font-size:14px;color:#374151;margin:14px 0 10px">' + esc(T.hello) + ' ' + esc(T.intro) + '</p>'
  + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + cards + '</table>'
  + '<div style="margin-top:6px;font-size:14px;font-weight:700;color:#111827">📎 ' + esc(T.attached) + '</div>' + files
  + '</td></tr><tr><td style="padding:12px 20px;background:#f9fafb;font-size:11px;color:#6b7280">' + esc(T.footer) + '</td></tr>'
  + '</table></td></tr></table></body></html>';

const text = BRAND + ' · ' + reportDate + '\n' + (ok ? T.allOk : T.someIssues) + '\n\n'
  + summary.map((s) => s.title + ': ' + (s.count > 0 ? s.lines.join('') : '0')).join('\n');

return [{ json: { subject, html, text, total, suspiciousTotal, summary, attachmentNames, reportDate }, binary }];
