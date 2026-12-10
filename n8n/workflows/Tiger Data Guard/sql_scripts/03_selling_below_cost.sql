-- Tiger Data Guard / Kontrol 3: zararına satış fiyatı. Bugün geçerli satış fiyatı, SON alım fiyatından düşük.
-- Yalnız SELECT. Kural (sahip kararı): alım fiyatı = o malzemenin en son alım irsaliye/fatura satırının PRICE'ı
-- (TRCODE 1, aynı birim; KDV, gümrük, nakliye yok; hepsi TMT). Kıyas: satış < alım.
-- Bir kartın birden çok geçerli satış fiyatı varsa EN DÜŞÜK olan alınır; sayısı "gecerli_fiyat_sayisi"nda görünür.
-- Yalnız aktif ticari mal kartları (CARDTYPE 1, ACTIVE 0).
DECLARE @today date = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'West Asia Standard Time' AS date);

SELECT
  RTRIM(i.CODE)                          AS kart_kodu,
  RTRIM(i.NAME)                          AS malzeme,
  RTRIM(i.STGRPCODE)                     AS grup,
  CAST(ISNULL(tot.ONHAND, 0) AS decimal(18, 2)) AS toplam_stok,
  CAST(c.PRICE AS decimal(18, 2))        AS son_alim_fiyati,
  c.DATE_                                AS son_alim_tarihi,
  c.FICHENO                              AS son_alim_fis_no,
  RTRIM(cu.NAME)                         AS alim_fisini_yapan_kullanici,
  CAST(p.PRICE AS decimal(18, 2))        AS satis_fiyati,
  p.BEGDATE                              AS fiyat_baslangic,
  p.ENDDATE                              AS fiyat_bitis,
  CAST(c.PRICE - p.PRICE AS decimal(18, 2)) AS birim_zarar,
  CAST(100.0 * (c.PRICE - p.PRICE) / c.PRICE AS decimal(9, 2)) AS zarar_yuzdesi,
  p.cnt                                  AS gecerli_fiyat_sayisi,
  RTRIM(pcu.NAME)                        AS fiyati_giren_kullanici,
  p.CAPIBLOCK_CREADEDDATE                AS fiyat_giris_tarihi,
  RTRIM(pmu.NAME)                        AS fiyati_son_degistiren_kullanici,
  p.CAPIBLOCK_MODIFIEDDATE               AS fiyat_degisiklik_tarihi
FROM LG_003_ITEMS i
CROSS APPLY (
  SELECT TOP 1 x.PRICE, x.UOMREF, x.BEGDATE, x.ENDDATE, x.CAPIBLOCK_CREATEDBY, x.CAPIBLOCK_CREADEDDATE,
         x.CAPIBLOCK_MODIFIEDBY, x.CAPIBLOCK_MODIFIEDDATE, COUNT(*) OVER () AS cnt
  FROM LG_003_PRCLIST x
  WHERE x.CARDREF = i.LOGICALREF AND x.PTYPE = 2 AND x.ACTIVE = 0 AND x.CURRENCY = 158 AND x.PRICE > 0
    AND x.BEGDATE <= @today AND x.ENDDATE >= @today
  ORDER BY x.PRICE ASC, x.LOGICALREF DESC
) p
CROSS APPLY (
  SELECT TOP 1 l.PRICE, l.DATE_, f.FICHENO, f.CAPIBLOCK_CREATEDBY
  FROM LG_003_01_STLINE l
  JOIN LG_003_01_STFICHE f ON f.LOGICALREF = l.STFICHEREF
  WHERE l.STOCKREF = i.LOGICALREF AND l.TRCODE = 1 AND l.LINETYPE = 0 AND l.CANCELLED = 0
    AND l.PRICE > 0 AND l.UOMREF = p.UOMREF
  ORDER BY l.DATE_ DESC, l.FTIME DESC, l.LOGICALREF DESC
) c
LEFT JOIN LG_003_01_GNTOTST tot ON tot.STOCKREF = i.LOGICALREF AND tot.INVENNO = -1
LEFT JOIN L_CAPIUSER cu  ON cu.NR  = c.CAPIBLOCK_CREATEDBY
LEFT JOIN L_CAPIUSER pcu ON pcu.NR = p.CAPIBLOCK_CREATEDBY
LEFT JOIN L_CAPIUSER pmu ON pmu.NR = p.CAPIBLOCK_MODIFIEDBY
WHERE i.CARDTYPE = 1 AND i.ACTIVE = 0 AND p.PRICE < c.PRICE
ORDER BY 100.0 * (c.PRICE - p.PRICE) / c.PRICE DESC, i.CODE;
