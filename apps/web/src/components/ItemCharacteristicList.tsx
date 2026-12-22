import { useTranslation } from '../i18n/locale-store';
import { useItemCharacteristics } from '../lib/use-item-characteristics';
import type { Item } from '../types/api';

/** The brand and every characteristic in use, with the card's value or "not selected". */
export function ItemCharacteristicList({
  item,
  onlyFilled = false,
}: {
  item: Item;
  /** Leave out what is not written on the card, instead of saying "not selected". */
  onlyFilled?: boolean;
}) {
  const { t } = useTranslation();
  const characteristics = useItemCharacteristics();

  const entries = [
    { key: 'mark', name: t('items.mark'), value: item.markName },
    ...characteristics.map(({ characteristicRef, name }) => ({
      key: String(characteristicRef),
      name,
      value: item.characteristics.find((entry) => entry.characteristicRef === characteristicRef)
        ?.label,
    })),
  ].filter((entry) => !onlyFilled || entry.value);

  if (entries.length === 0) {
    return null;
  }

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {entries.map(({ key, name, value }) => (
        <div key={key} className="min-w-0">
          <dt className="text-xs text-slate-500 dark:text-slate-400">{name}</dt>
          <dd
            className={`break-words text-sm ${
              value ? 'text-slate-900 dark:text-slate-100' : 'italic text-slate-400'
            }`}
          >
            {value || t('items.notSelected')}
          </dd>
        </div>
      ))}
    </dl>
  );
}
