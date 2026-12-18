import { useTranslation } from '../i18n/locale-store';
import { useItemCharacteristics } from '../lib/use-item-characteristics';
import type { Item } from '../types/api';

/** Every characteristic in use, with the card's value or "not selected". */
export function ItemCharacteristicList({ item }: { item: Item }) {
  const { t } = useTranslation();
  const characteristics = useItemCharacteristics();

  if (characteristics.length === 0) {
    return null;
  }

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {characteristics.map(({ characteristicRef, name }) => {
        const value = item.characteristics.find(
          (entry) => entry.characteristicRef === characteristicRef,
        )?.label;

        return (
          <div key={characteristicRef} className="min-w-0">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{name}</dt>
            <dd
              className={`break-words text-sm ${
                value ? 'text-slate-900 dark:text-slate-100' : 'italic text-slate-400'
              }`}
            >
              {value ?? t('items.notSelected')}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
