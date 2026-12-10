-- Tiger Data Guard / Kontrol 5: iadeler (kayıt tarihine göre, dün ve bugün). Dört tür, hepsi malzeme fişi (STFICHE) üzerinden:
--   TRCODE 2 = perakende satış iadesi, 3 = toptan satış iadesi, 6 = alım iadesi.
--   Faturaya bağlı fişler (INVOICEREF > 0) ve tek başına iade irsaliyeleri aynı sorguda gelir; fatura no ayrı kolondadır.
-- Yalnız SELECT. "Kayıt tarihi" = CAPIBLOCK_CREADEDDATE.
-- ŞÜPHELİ NEDENLER (boşlukla ayrılmış kodlar):
--   BACKDATED       : fiş tarihi kayıt tarihinden 7+ gün eski
--   NEVER_SOLD      : malzeme hiç satılmamış (satış iadelerinde)
--   NOT_SOLD_30D    : son satışı, iade kaydından 30+ gün önce (satış iadelerinde)
--   NEVER_PURCHASED : malzemeye hiç alım yapılmamış
DECLARE @today date = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'West Asia Standard Time' AS date);

SELECT
  CASE f.TRCODE WHEN 2 THEN 'RETURN_RETAIL_SALE' WHEN 3 THEN 'RETURN_WHOLESALE_SALE' ELSE 'RETURN_PURCHASE' END AS iade_turu,
  f.FICHENO                                    AS fis_no,
  inv.FICHENO                                  AS fatura_no,
  f.DATE_                                      AS fis_tarihi,
  f.CAPIBLOCK_CREADEDDATE                      AS kayit_tarihi,
  CONCAT(RIGHT('0' + CAST(f.CAPIBLOCK_CREATEDHOUR AS varchar(2)), 2), ':',
         RIGHT('0' + CAST(f.CAPIBLOCK_CREATEDMIN  AS varchar(2)), 2)) AS kayit_saati,
  DATEDIFF(day, f.DATE_, f.CAPIBLOCK_CREADEDDATE) AS geriye_tarih_gun,
  RTRIM(div.NAME)                              AS is_yeri,
  IIF(l.DESTINDEX > 0 AND l.SOURCEINDEX = 0, l.DESTINDEX, l.SOURCEINDEX) AS depo_no,
  RTRIM(w.NAME)                                AS depo_adi,
  RTRIM(cl.DEFINITION_)                        AS cari,
  RTRIM(i.CODE)                                AS kart_kodu,
  RTRIM(i.NAME)                                AS malzeme,
  RTRIM(i.STGRPCODE)                           AS grup,
  CAST(l.AMOUNT AS decimal(18, 2))             AS miktar,
  CAST(l.PRICE AS decimal(18, 2))              AS birim_fiyat,
  CAST(l.LINENET AS decimal(18, 2))            AS tutar,
  RTRIM(u.NAME)                                AS iadeyi_kaydeden_kullanici,
  s.son_satis                                  AS son_satis_tarihi,
  RTRIM(CONCAT(
    CASE WHEN DATEDIFF(day, f.DATE_, f.CAPIBLOCK_CREADEDDATE) >= 7 THEN 'BACKDATED ' ELSE '' END,
    CASE WHEN f.TRCODE IN (2, 3) AND s.satis_sayisi = 0 THEN 'NEVER_SOLD ' ELSE '' END,
    CASE WHEN f.TRCODE IN (2, 3) AND s.satis_sayisi > 0 AND s.son_satis < DATEADD(day, -30, f.CAPIBLOCK_CREADEDDATE) THEN 'NOT_SOLD_30D ' ELSE '' END,
    CASE WHEN a.alim_sayisi = 0 THEN 'NEVER_PURCHASED ' ELSE '' END)) AS supheli_nedenler
FROM LG_003_01_STFICHE f
JOIN LG_003_01_STLINE l ON l.STFICHEREF = f.LOGICALREF AND l.LINETYPE = 0 AND l.CANCELLED = 0
JOIN LG_003_ITEMS i ON i.LOGICALREF = l.STOCKREF
LEFT JOIN LG_003_01_INVOICE inv ON inv.LOGICALREF = f.INVOICEREF AND f.INVOICEREF > 0
LEFT JOIN L_CAPIDIV div ON div.FIRMNR = 3 AND div.NR = f.BRANCH
LEFT JOIN L_CAPIWHOUSE w ON w.FIRMNR = 3 AND w.NR = IIF(l.DESTINDEX > 0 AND l.SOURCEINDEX = 0, l.DESTINDEX, l.SOURCEINDEX)
LEFT JOIN LG_003_CLCARD cl ON cl.LOGICALREF = f.CLIENTREF
LEFT JOIN L_CAPIUSER u ON u.NR = f.CAPIBLOCK_CREATEDBY
OUTER APPLY (
  SELECT COUNT(*) AS satis_sayisi, MAX(x.DATE_) AS son_satis
  FROM LG_003_01_STLINE x
  WHERE x.STOCKREF = l.STOCKREF AND x.TRCODE IN (7, 8) AND x.LINETYPE = 0 AND x.CANCELLED = 0
) s
OUTER APPLY (
  SELECT COUNT(*) AS alim_sayisi
  FROM LG_003_01_STLINE x
  WHERE x.STOCKREF = l.STOCKREF AND x.TRCODE = 1 AND x.LINETYPE = 0 AND x.CANCELLED = 0
) a
WHERE f.TRCODE IN (2, 3, 6) AND f.CANCELLED = 0
  AND f.CAPIBLOCK_CREADEDDATE >= DATEADD(day, -1, @today)
ORDER BY f.CAPIBLOCK_CREADEDDATE, f.CAPIBLOCK_CREATEDHOUR, f.CAPIBLOCK_CREATEDMIN, f.FICHENO, i.CODE;
