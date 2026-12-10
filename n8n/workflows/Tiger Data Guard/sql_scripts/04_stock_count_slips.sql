-- Tiger Data Guard / Kontrol 4: sayım fazlası / sayım eksiği fişleri (kayıt tarihine göre, dün ve bugün).
-- Yalnız SELECT. "Kayıt tarihi" = CAPIBLOCK_CREADEDDATE (fişin sisteme girildiği gün; fiş tarihi DATE_ değiştirilebilir).
-- ŞÜPHE: fiş tarihi, kayıt tarihinden 7 gün ya da daha eski (geriye tarihli giriş) -> BACKDATED.
-- TODO: DOĞRULANAMADI — 2026-12-11'de STFICHE'de sayım fişi yok (türler: 1, 2, 6, 7, 25). Logo standardına göre
--       sayım fazlası = 50, sayım eksiği = 51 varsayıldı; ilk gerçek fişle teyit edilecek.
DECLARE @today date = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'West Asia Standard Time' AS date);

SELECT
  CASE f.TRCODE WHEN 50 THEN 'COUNT_SURPLUS' ELSE 'COUNT_SHORTAGE' END AS fis_turu,
  f.FICHENO                                    AS fis_no,
  f.DATE_                                      AS fis_tarihi,
  f.CAPIBLOCK_CREADEDDATE                      AS kayit_tarihi,
  CONCAT(RIGHT('0' + CAST(f.CAPIBLOCK_CREATEDHOUR AS varchar(2)), 2), ':',
         RIGHT('0' + CAST(f.CAPIBLOCK_CREATEDMIN  AS varchar(2)), 2)) AS kayit_saati,
  DATEDIFF(day, f.DATE_, f.CAPIBLOCK_CREADEDDATE) AS geriye_tarih_gun,
  IIF(l.DESTINDEX > 0 AND l.SOURCEINDEX = 0, l.DESTINDEX, l.SOURCEINDEX) AS depo_no,
  RTRIM(w.NAME)                                AS depo_adi,
  RTRIM(i.CODE)                                AS kart_kodu,
  RTRIM(i.NAME)                                AS malzeme,
  RTRIM(i.STGRPCODE)                           AS grup,
  CAST(l.AMOUNT AS decimal(18, 2))             AS miktar,
  RTRIM(u.NAME)                                AS kaydi_yapan_kullanici,
  CASE WHEN DATEDIFF(day, f.DATE_, f.CAPIBLOCK_CREADEDDATE) >= 7 THEN 'BACKDATED' ELSE '' END AS supheli_nedenler
FROM LG_003_01_STFICHE f
JOIN LG_003_01_STLINE l ON l.STFICHEREF = f.LOGICALREF AND l.LINETYPE = 0 AND l.CANCELLED = 0
JOIN LG_003_ITEMS i ON i.LOGICALREF = l.STOCKREF
LEFT JOIN L_CAPIWHOUSE w ON w.FIRMNR = 3 AND w.NR = IIF(l.DESTINDEX > 0 AND l.SOURCEINDEX = 0, l.DESTINDEX, l.SOURCEINDEX)
LEFT JOIN L_CAPIUSER u ON u.NR = f.CAPIBLOCK_CREATEDBY
WHERE f.TRCODE IN (50, 51) AND f.CANCELLED = 0
  AND f.CAPIBLOCK_CREADEDDATE >= DATEADD(day, -1, @today)
ORDER BY f.CAPIBLOCK_CREADEDDATE, f.CAPIBLOCK_CREATEDHOUR, f.CAPIBLOCK_CREATEDMIN, f.FICHENO, i.CODE;
