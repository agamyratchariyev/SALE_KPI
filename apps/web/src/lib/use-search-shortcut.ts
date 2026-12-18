import { useEffect } from 'react';

/**
 * ⌘F / Ctrl+F goes to the search box of what is on top (an open dialog, else the page) and
 * selects its text, so typing replaces it. Without a search box the browser's find stays.
 */
export function useSearchShortcut() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // `code`, not `key`: a Russian keyboard layout types another letter on the same key.
      if (event.code !== 'KeyF' || !(event.metaKey || event.ctrlKey)) return;
      if (event.shiftKey || event.altKey) return;

      const scope = [...document.querySelectorAll('[role="dialog"]')].pop() ?? document;
      const input = [...scope.querySelectorAll<HTMLInputElement>('input[type="search"]')].find(
        (candidate) => candidate.offsetParent !== null && !candidate.disabled,
      );

      if (!input) return;

      event.preventDefault();
      input.focus();
      input.select();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
