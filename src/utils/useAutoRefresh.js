import { useEffect, useRef } from 'react';

/**
 * Silently refreshes page data on an interval while the window is visible.
 * Never interrupts user interactions or shows disruptive full-page spinners.
 */
export function useAutoRefresh(callback, intervalMs = 45000, enabled = true) {
  const savedCb = useRef(callback);

  useEffect(() => {
    savedCb.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        savedCb.current?.();
      }
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, enabled]);
}
