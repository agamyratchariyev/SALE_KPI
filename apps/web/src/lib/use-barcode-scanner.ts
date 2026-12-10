import { useEffect, useRef } from 'react';

/** Shorter bursts are ignored. */
export const BARCODE_MIN_LENGTH = 3;
/** A scanner types much faster than this between two keys; a person does not. */
const MAX_GAP_MS = 60;

type TextField = HTMLInputElement | HTMLTextAreaElement;

function asTextField(target: EventTarget | null): TextField | null {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
    ? target
    : null;
}

/** Puts a field back to its text from before the scan, telling React about it. */
function restore(field: TextField, value: string): void {
  const prototype = Object.getPrototypeOf(field) as object;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Listens for a barcode scanner anywhere on the page, wherever the focus is. Scanners act as
 * keyboards: the characters arrive in one fast burst that ends with Enter. Such a burst is
 * handed to `onScan`, its Enter does nothing else, and a field it was typed into gets its
 * previous text back.
 */
export function useBarcodeScanner(onScan: (code: string) => void): void {
  const handler = useRef(onScan);
  handler.current = onScan;

  useEffect(() => {
    let code = '';
    let lastKeyAt = 0;
    let field: TextField | null = null;
    let textBefore = '';

    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
        code = '';
        return;
      }

      const fast = event.timeStamp - lastKeyAt <= MAX_GAP_MS;

      if (event.key === 'Enter') {
        if (fast && code.length >= BARCODE_MIN_LENGTH) {
          event.preventDefault();
          event.stopPropagation();
          if (field) restore(field, textBefore);
          handler.current(code);
        }
        code = '';
        return;
      }

      if (event.key.length !== 1) {
        // Scanners hold Shift for capital letters; any other key ends the burst.
        if (event.key !== 'Shift' && event.key !== 'CapsLock') code = '';
        return;
      }

      if (!fast || code === '') {
        code = '';
        field = asTextField(event.target);
        textBefore = field?.value ?? '';
      }
      code += event.key;
      lastKeyAt = event.timeStamp;
    }

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
