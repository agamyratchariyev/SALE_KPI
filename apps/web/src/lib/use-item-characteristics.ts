import { useQuery } from '@tanstack/react-query';

import { getItemCharacteristics } from '../api/items';

/** The characteristics some card carries: their names, for showing a single card. */
export function useItemCharacteristics() {
  const query = useQuery({
    queryKey: ['items', 'characteristics', []],
    queryFn: () => getItemCharacteristics([]),
  });

  return query.data?.characteristics ?? [];
}
