import type { TFunction } from 'i18next';

/** Turns a profile-loading error into a friendly, translated message. */
export function profileErrorMessage(error: unknown, t: TFunction): string {
  const err = error as { name?: string; message?: string } | null;
  const message = (err?.message ?? '').toLowerCase();
  const isNetwork =
    err?.name === 'AbortError' || // our 15 s timeout fired
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('abort');
  return isNetwork ? t('profile.loadError.network') : t('profile.loadError.generic');
}

/** The raw error text, e.g. "permission denied for table profiles". */
export function errorDetail(error: unknown): string | undefined {
  const err = error as { message?: string; code?: string } | null;
  if (!err?.message) return undefined;
  return err.code ? `${err.message} (${err.code})` : err.message;
}
