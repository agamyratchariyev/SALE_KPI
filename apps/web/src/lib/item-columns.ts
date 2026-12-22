import type { TranslationKey } from '../i18n/locale-store';
import type { Item, ItemCharacteristic } from '../types/api';

export interface ItemColumn {
  id: string;
  label: string;
  numeric?: boolean;
  /** Null: nothing written on the card. */
  value: (item: Item) => string | null;
  /** Shown for a null value; empty cells stay empty otherwise. */
  missing?: string;
}

/** Every column that can be chosen, in the order the table shows them. */
export function itemColumns(
  t: (key: TranslationKey) => string,
  number: Intl.NumberFormat,
  characteristics: ItemCharacteristic[],
  canSeePrice: boolean,
): ItemColumn[] {
  const field = (id: 'code' | 'name2' | 'specode', label: TranslationKey): ItemColumn => ({
    id,
    label: t(label),
    value: (item) => item[id],
  });

  return [
    field('code', 'items.code'),
    field('name2', 'items.name2'),
    { id: 'group', label: t('items.group'), value: (item) => item.groupCode },
    {
      id: 'mark',
      label: t('items.mark'),
      value: (item) => item.markName,
      missing: t('items.notSelected'),
    },
    ...characteristics.map(({ characteristicRef, name }): ItemColumn => ({
      id: `characteristic:${characteristicRef}`,
      label: name,
      value: (item) =>
        item.characteristics.find((entry) => entry.characteristicRef === characteristicRef)
          ?.label ?? null,
      missing: t('items.notSelected'),
    })),
    field('specode', 'items.specode'),
    ...([2, 3, 4, 5] as const).map((nr): ItemColumn => ({
      id: `specode${nr}`,
      label: t(`items.specode${nr}`),
      value: (item) => item[`specode${nr}`],
    })),
    ...(canSeePrice
      ? [
          {
            id: 'price',
            label: t('items.priceTmt'),
            numeric: true,
            value: (item: Item) => (item.price === null ? null : number.format(item.price)),
          },
        ]
      : []),
    {
      id: 'stock',
      label: t('items.stock'),
      numeric: true,
      value: (item) => number.format(item.generalOnhand),
    },
  ];
}
