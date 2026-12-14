import { useEffect, useRef } from 'react';

/**
 * Reliable silent auto-refresh hook for Electron & browser windows:
 * - Runs on a steady interval (default 30s)
 * - Also refreshes when the app window regains focus (with 8s cooldown)
 * - Uses a ref for callback so timers never reset or hold stale closures
 * - Prevents overlapping concurrent refreshes
 */
export function useAutoRefresh(callback, intervalMs = 30000, enabled = true) {
  const savedCb = useRef(callback);
  const runningRef = useRef(false);
  const lastRunRef = useRef(0);

  useEffect(() => {
    savedCb.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;

    const trigger = async (minGapMs = 0) => {
      if (runningRef.current) return;
      const now = Date.now();
      if (minGapMs > 0 && now - lastRunRef.current < minGapMs) return;
      runningRef.current = true;
      lastRunRef.current = now;
      try {
        await savedCb.current?.();
      } catch {
        // silent background refresh errors should never disrupt UI
      } finally {
        runningRef.current = false;
      }
    };

    const id = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        trigger(0);
      }
    }, intervalMs);

    const onFocus = () => trigger(8000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') trigger(8000);
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs, enabled]);
}
