import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

export type QueryResult<T> = {
  /** The last loaded data (kept while reloading, so the screen doesn't flash). */
  data: T | undefined;
  /** The error of the latest attempt, if it failed. */
  error: unknown;
  /** true while a load is running */
  loading: boolean;
  reload: () => void;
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

  useEffect(() => {
    let cancelled = false;
    loadRef.current().then(
      (data) => {
        if (!cancelled) setSettled({ key, version, data });
      },
      (error) => {
        if (cancelled) return;
        console.warn(`Could not load ${key}`, error);
        // Keep showing the previous data (if any) and remember the error.
        setSettled((prev) => ({ key, version, error, data: prev?.key === key ? prev.data : undefined }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  // Reload when the screen is focused again (skip the first focus: we just loaded).
  const seenFocus = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seenFocus.current) reload();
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
