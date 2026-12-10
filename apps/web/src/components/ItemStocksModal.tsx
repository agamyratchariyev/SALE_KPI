import { useTranslation } from '../i18n/locale-store';
import type { Item } from '../types/api';
import { ItemStockList } from './ItemStockList';
import { Modal } from './Modal';

/** The quick look at a card's warehouses from the item list. */
export function ItemStocksModal({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const { t } = useTranslation();

  return (
    <Modal open={item !== null} onClose={onClose} title={t('items.stocks')} size="lg">
      {item ? (
        <>
          <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
            {item.code} · {item.name}
            {item.specode ? ` · ${item.specode}` : ''}
          </p>
          <ItemStockList itemRef={item.logicalRef} />
        </>
      ) : null}
    </Modal>
  );
}
