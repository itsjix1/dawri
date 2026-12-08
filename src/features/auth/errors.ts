import type { TFunction } from 'i18next';

type ErrorLike = { code?: string; message?: string; name?: string } | null;

/** Supabase error codes meaning "this email / Google account already has a Dawri account". */
const CONFLICT_CODES = ['email_exists', 'user_already_exists', 'identity_already_exists'];

/** True when an upgrade failed because the email or Google account is already used. */
export function isAccountConflict(error: unknown): boolean {
  const err = error as ErrorLike;
  const message = (err?.message ?? '').toLowerCase();
  return (
    CONFLICT_CODES.includes(err?.code ?? '') ||
    message.includes('already registered') ||
    message.includes('already been registered') ||
    message.includes('already linked') ||
    message.includes('already exists')
  );
}

/** Turns a Supabase auth error into a friendly, translated message. */
export function authErrorMessage(error: unknown, t: TFunction): string {
  const err = error as ErrorLike;
  const code = err?.code ?? '';
  const message = (err?.message ?? '').toLowerCase();

  if (code === 'invalid_credentials' || message.includes('invalid login')) {
    return t('auth.errors.invalidCredentials');
  }
  if (code === 'email_not_confirmed' || message.includes('not confirmed')) {
    return t('auth.errors.emailNotConfirmed');
  }
  if (code === 'identity_already_exists') return t('auth.errors.googleAlreadyLinked');
  if (code === 'timeout') return t('auth.errors.timeout');
  if (code === 'no_code' || code === 'bad_oauth_state' || code === 'flow_state_not_found' || code === 'flow_state_expired') {
    return t('auth.errors.googleRetry');
  }
  if (isAccountConflict(error)) {
    return t('auth.errors.userExists');
  }
  if (code === 'weak_password') return t('auth.errors.passwordShort');
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return t('auth.errors.tooManyRequests');
  }
  if (code === 'email_address_not_authorized') return t('auth.errors.emailNotAllowed');
  if (code === 'anonymous_provider_disabled') return t('auth.errors.guestDisabled');
  if (code === 'manual_linking_disabled') return t('auth.errors.linkingDisabled');
  if (err?.name === 'AuthRetryableFetchError' || message.includes('network')) {
    return t('auth.errors.network');
  }
  return err?.message || t('common.error');
}
