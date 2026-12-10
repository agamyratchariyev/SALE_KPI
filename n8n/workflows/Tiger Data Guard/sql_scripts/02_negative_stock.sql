-- Tiger Data Guard / Kontrol 2: eksi stok (depo bazında). Stok <= -1 olan her depo × malzeme.
-- Yalnız SELECT. Firma 3'ün tüm depoları (L_CAPIWHOUSE.FIRMNR = 3), tüm kart türleri.
-- Son hareket: o malzemenin o depoda yaptığı en son stok hareketi ve onu kaydeden kullanıcı.
SELECT
  w.NR                                         AS depo_no,
  RTRIM(w.NAME)                                AS depo_adi,
  RTRIM(i.CODE)                                AS kart_kodu,
  RTRIM(i.NAME)                                AS malzeme,
  RTRIM(i.STGRPCODE)                           AS grup,
  CAST(g.ONHAND AS decimal(18, 2))             AS depo_stoku,
  CAST(tot.ONHAND AS decimal(18, 2))           AS tum_depolar_toplami,
  CASE WHEN i.ACTIVE = 0 THEN 'Aktif' ELSE 'Pasif' END AS kart_durumu,
  lm.FICHENO                                   AS son_hareket_fis_no,
  lm.TRCODE                                    AS son_hareket_fis_turu,
  lm.DATE_                                     AS son_hareket_tarihi,
  RTRIM(lm.kullanici)                          AS son_hareketi_yapan_kullanici
FROM LG_003_01_GNTOTST g
JOIN L_CAPIWHOUSE w ON w.NR = g.INVENNO AND w.FIRMNR = 3
JOIN LG_003_ITEMS i ON i.LOGICALREF = g.STOCKREF
LEFT JOIN LG_003_01_GNTOTST tot ON tot.STOCKREF = g.STOCKREF AND tot.INVENNO = -1
OUTER APPLY (
  SELECT TOP 1 f.FICHENO, f.TRCODE, f.DATE_, u.NAME AS kullanici
  FROM LG_003_01_STLINE l
  JOIN LG_003_01_STFICHE f ON f.LOGICALREF = l.STFICHEREF
  LEFT JOIN L_CAPIUSER u ON u.NR = f.CAPIBLOCK_CREATEDBY
  WHERE l.STOCKREF = g.STOCKREF AND l.LINETYPE = 0 AND l.CANCELLED = 0
    AND (l.SOURCEINDEX = g.INVENNO OR l.DESTINDEX = g.INVENNO)
  ORDER BY l.DATE_ DESC, l.FTIME DESC, l.LOGICALREF DESC
) lm
WHERE g.INVENNO >= 0 AND g.ONHAND <= -1
ORDER BY g.ONHAND ASC, w.NR, i.CODE;
