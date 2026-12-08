import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { logHandled } from './log';

export type QueryResult<T> = {
  /** The last loaded data (kept while reloading, so the screen doesn't flash). */
  data: T | undefined;
  /** The error of the latest attempt, if it failed. */
  error: unknown;
  /** true while a load is running */
  loading: boolean;
  /** Loads again; the promise settles when that load has finished (for pull-to-refresh). */
  reload: () => Promise<void>;
};

type Settled<T> = { key: string; version: number; data?: T; error?: unknown };

/**
 * Loads data for a screen and tracks loading / data / error.
 * - `key` identifies what is loaded (e.g. `asset:${id}`); a new key loads again.
 * - Reloads automatically when the screen comes back into focus (e.g. after
 *   marking a task done on another screen).
 * - `load` must throw on failure (all our api.ts functions do, and time out after 15 s),
 *   so `loading` always ends.
 */
export function useQuery<T>(key: string, load: () => Promise<T>): QueryResult<T> {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const [version, setVersion] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  // Callers of reload() waiting for the next load to finish.
  const waiters = useRef<(() => void)[]>([]);

  useEffect(() => {
    let cancelled = false;
    const wakeWaiters = () => {
      const waiting = waiters.current;
      waiters.current = [];
      waiting.forEach((resolve) => resolve());
    };
    loadRef.current().then(
      (data) => {
        if (cancelled) return;
        setSettled({ key, version, data });
        wakeWaiters();
      },
      (error) => {
        if (cancelled) return;
        wakeWaiters();
        logHandled(`Could not load ${key}`, error);
        // Keep showing the previous data (if any) and remember the error.
        setSettled((prev) => ({ key, version, error, data: prev?.key === key ? prev.data : undefined }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, version]);

  const reload = useCallback(
    () =>
      new Promise<void>((resolve) => {
        waiters.current.push(resolve);
        setVersion((v) => v + 1);
      }),
    [],
  );

  // Reload when the screen is focused again (skip the first focus: we just loaded).
  const seenFocus = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seenFocus.current) void reload();
      seenFocus.current = true;
    }, [reload]),
  );

  const current = settled?.key === key ? settled : null;
  const latest = current?.version === version ? current : null;
  return {
    data: current?.data,
    error: latest?.error,
    loading: !latest,
    reload,
  };
}
