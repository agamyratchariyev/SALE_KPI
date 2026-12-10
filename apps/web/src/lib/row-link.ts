import type { MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';

/** Things inside a row that do their own job; `data-no-row-click` marks a whole cell. */
const OWN_ACTION = 'a, button, input, select, textarea, label, [data-no-row-click]';

/**
 * Click handler for a table row that opens its record from anywhere in the row. The photo,
 * the checkbox and the action buttons keep their own behaviour. The row's name stays a real
 * link or button, which is what keyboards and screen readers use.
 */
export function onRowClick(open: (newTab: boolean) => void) {
  return (event: MouseEvent<HTMLElement>) => {
    const target = event.target as Element;

    // React also bubbles clicks from menus drawn outside the row; those are not row clicks.
    if (!event.currentTarget.contains(target) || target.closest(OWN_ACTION)) return;
    // Dragging over a cell to copy its text is not a click.
    if (window.getSelection()?.toString()) return;

    open(event.metaKey || event.ctrlKey);
  };
}

/** `onRowClick` for rows that lead to a page; Ctrl/⌘-click opens it in a new tab. */
export function useRowLink() {
  const navigate = useNavigate();

  return (to: string) =>
    onRowClick((newTab) => {
      if (newTab) {
        window.open(to, '_blank', 'noopener');
      } else {
        void navigate(to);
      }
    });
}
