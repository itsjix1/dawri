import type { TFunction } from 'i18next';

type ErrorLike = { name?: string; message?: string; code?: string; details?: string | null; hint?: string | null };

/** Did a request fail because of the connection (or our 15 s timeout)? */
export function isNetworkError(error: unknown): boolean {
  const err = error as ErrorLike | null;
  const message = (err?.message ?? '').toLowerCase();
  return (
    err?.name === 'AbortError' ||
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('abort')
  );
}

/** Is the login token expired or invalid? (PostgREST code PGRST303 / "JWT expired".) */
export function isSessionError(error: unknown): boolean {
  const err = error as ErrorLike | null;
  return err?.code === 'PGRST303' || err?.code === 'PGRST301' || /jwt/i.test(err?.message ?? '');
}

/** A friendly, translated message for a failed load or save. */
export function friendlyError(error: unknown, t: TFunction): string {
  if (isNetworkError(error)) return t('errors.network');
  if (isSessionError(error)) return t('errors.session');
  return t('errors.generic');
}

/**
 * The raw error text, e.g. "permission denied for table profiles (42501)", plus the
 * database's details and hint when it sent them.
 */
export function errorDetail(error: unknown): string | undefined {
  const err = error as ErrorLike | null;
  if (!err?.message) return undefined;
  const parts = [err.code ? `${err.message} (${err.code})` : err.message];
  if (err.details) parts.push(err.details);
  if (err.hint) parts.push(`Hint: ${err.hint}`);
  return parts.join('\n');
}

/** The raw error text, in development builds only (never shown to real users). */
export function devErrorDetail(error: unknown): string | undefined {
  return __DEV__ ? errorDetail(error) : undefined;
}
