import type { TFunction } from 'i18next';

/** Turns a Supabase auth error into a friendly, translated message. */
export function authErrorMessage(error: unknown, t: TFunction): string {
  const err = error as { code?: string; message?: string; name?: string } | null;
  const code = err?.code ?? '';
  const message = (err?.message ?? '').toLowerCase();

  if (code === 'invalid_credentials' || message.includes('invalid login')) {
    return t('auth.errors.invalidCredentials');
  }
  if (code === 'email_not_confirmed' || message.includes('not confirmed')) {
    return t('auth.errors.emailNotConfirmed');
  }
  if (code === 'user_already_exists' || message.includes('already registered')) {
    return t('auth.errors.userExists');
  }
  if (err?.name === 'AuthRetryableFetchError' || message.includes('network')) {
    return t('auth.errors.network');
  }
  return err?.message || t('common.error');
}
