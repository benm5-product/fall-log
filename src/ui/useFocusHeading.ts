import { useEffect, useRef } from 'react';

/**
 * Moves focus to a screen's heading when it appears (or `key` changes), so a
 * screen reader announces the new screen or question straight away.
 */
export function useFocusHeading<T extends HTMLElement>(key?: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [key]);
  return ref;
}
