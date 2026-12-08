import type { TFunction } from 'i18next';

/** Did a request fail because of the connection (or our 15 s timeout)? */
export function isNetworkError(error: unknown): boolean {
  const err = error as { name?: string; message?: string } | null;
  const message = (err?.message ?? '').toLowerCase();
  return (
    err?.name === 'AbortError' ||
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('abort')
  );
}

/** A friendly, translated message for a failed load or save. */
export function friendlyError(error: unknown, t: TFunction): string {
  return isNetworkError(error) ? t('errors.network') : t('errors.generic');
}

/** The raw error text, e.g. "permission denied for table profiles (42501)". */
export function errorDetail(error: unknown): string | undefined {
  const err = error as { message?: string; code?: string } | null;
  if (!err?.message) return undefined;
  return err.code ? `${err.message} (${err.code})` : err.message;
}
