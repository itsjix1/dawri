/**
 * Reading the URL that Supabase sends the browser back to after Google sign-in.
 * Pure functions, unit-tested in ./__tests__/callback-test.ts.
 */

/** Reads `a=1&b=2` into an object. Used for both `?query` and `#fragment`. */
function parseParams(part: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!part) return out;
  for (const pair of part.split('&')) {
    const [key, ...rest] = pair.split('=');
    if (!key) continue;
    try {
      out[decodeURIComponent(key)] = decodeURIComponent(rest.join('=').replace(/\+/g, ' '));
    } catch {
      out[key] = rest.join('=');
    }
  }
  return out;
}

/** All `?query` and `#fragment` values of a callback URL. */
export function callbackParams(url: string): Record<string, string> {
  const [beforeHash, fragment] = url.split('#');
  return { ...parseParams(fragment), ...parseParams(beforeHash.split('?')[1]) };
}

export type CallbackResult =
  | { kind: 'code'; code: string }
  | { kind: 'error'; code: string; message: string };

/**
 * What the callback URL says: a one-time `code` to exchange, or an error.
 * Supabase reports errors (e.g. `identity_already_exists` when that Google account
 * already belongs to someone else) as `error`, `error_code`, `error_description`.
 */
export function readCallback(url: string): CallbackResult {
  const params = callbackParams(url);
  if (params.error || params.error_code) {
    return {
      kind: 'error',
      code: params.error_code || params.error,
      message: params.error_description || params.error || params.error_code,
    };
  }
  if (params.code) return { kind: 'code', code: params.code };
  return { kind: 'error', code: 'no_code', message: 'No authorization code returned' };
}

/** Rejects with `timeout` if `promise` takes longer than `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
