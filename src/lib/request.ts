import type { PostgrestError } from '@supabase/supabase-js';

/** Give up on any request after this long, so the UI never waits forever. */
export const REQUEST_TIMEOUT_MS = 15_000;

type Query<T> = PromiseLike<{ data: T | null; error: PostgrestError | null }> & {
  /** Most Supabase queries can be cancelled; after `.single()` they can't. */
  abortSignal?: (signal: AbortSignal) => unknown;
};

/**
 * Runs a Supabase query: throws its error (screens catch it and show a message)
 * and stops waiting after REQUEST_TIMEOUT_MS (cancelling the request when possible).
 *
 *   const assets = await run(supabase.from('assets').select('*'));
 */
export async function run<T>(query: Query<T>): Promise<T> {
  const controller = new AbortController();
  query.abortSignal?.(controller.signal);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const error = new Error('Request timed out');
      error.name = 'AbortError'; // shown as a connection problem
      reject(error);
    }, REQUEST_TIMEOUT_MS);
  });

  try {
    const { data, error } = await Promise.race([query, timeout]);
    if (error) throw error;
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}
