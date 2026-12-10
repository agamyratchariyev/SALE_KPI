-- Tiger Data Guard / Kontrol 1: stoğu olan ticari malın bugün geçerli satış fiyatı yok.
-- Yalnız SELECT. Parametre yok: "bugün" Aşkabat saatiyle SQL içinde hesaplanır.
-- Kural: kart türü 1 (ticari mal), tüm depoların toplam stoğu >= 1 (GNTOTST INVENNO = -1),
--        geçerli satış fiyatı = PRCLIST: PTYPE 2, ACTIVE 0, CURRENCY 158 (TMT), PRICE > 0,
--        BEGDATE <= bugün <= ENDDATE.
DECLARE @today date = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'West Asia Standard Time' AS date);

SELECT
  RTRIM(i.CODE)                                   AS kart_kodu,
  RTRIM(i.NAME)                                   AS malzeme,
  RTRIM(i.STGRPCODE)                              AS grup,
  CAST(tot.ONHAND AS decimal(18, 2))              AS toplam_stok,
  STUFF((
    SELECT ', ' + RTRIM(w.NAME) + ': ' + CAST(CAST(g.ONHAND AS decimal(18, 2)) AS varchar(30))
    FROM LG_003_01_GNTOTST g
    JOIN L_CAPIWHOUSE w ON w.NR = g.INVENNO AND w.FIRMNR = 3
    WHERE g.STOCKREF = i.LOGICALREF AND g.INVENNO >= 0 AND g.ONHAND > 0
    ORDER BY w.NR
    FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, '') AS stoklu_depolar,
  CASE WHEN last_p.CARDREF IS NULL THEN 'NO_PRICE' ELSE 'PRICE_NOT_VALID_TODAY' END AS neden,
  last_p.PRICE                                    AS son_kayitli_fiyat,
  last_p.BEGDATE                                  AS son_fiyat_baslangic,
  last_p.ENDDATE                                  AS son_fiyat_bitis,
  i.CAPIBLOCK_CREADEDDATE                         AS kart_olusturma_tarihi,
  RTRIM(cu.NAME)                                  AS karti_acan_kullanici,
  RTRIM(pu.NAME)                                  AS son_fiyati_giren_kullanici
FROM LG_003_ITEMS i
JOIN LG_003_01_GNTOTST tot ON tot.STOCKREF = i.LOGICALREF AND tot.INVENNO = -1 AND tot.ONHAND >= 1
LEFT JOIN L_CAPIUSER cu ON cu.NR = i.CAPIBLOCK_CREATEDBY
OUTER APPLY (
  SELECT TOP 1 p.CARDREF, p.PRICE, p.BEGDATE, p.ENDDATE, p.CAPIBLOCK_CREATEDBY
  FROM LG_003_PRCLIST p
  WHERE p.CARDREF = i.LOGICALREF AND p.PTYPE = 2 AND p.ACTIVE = 0
  ORDER BY p.ENDDATE DESC, p.LOGICALREF DESC
) last_p
LEFT JOIN L_CAPIUSER pu ON pu.NR = last_p.CAPIBLOCK_CREATEDBY
WHERE i.CARDTYPE = 1
  AND NOT EXISTS (
    SELECT 1 FROM LG_003_PRCLIST p
    WHERE p.CARDREF = i.LOGICALREF AND p.PTYPE = 2 AND p.ACTIVE = 0
      AND p.CURRENCY = 158 AND p.PRICE > 0
      AND p.BEGDATE <= @today AND p.ENDDATE >= @today)
ORDER BY tot.ONHAND DESC, i.CODE;
