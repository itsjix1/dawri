import type { TFunction } from 'i18next';

import { authErrorMessage, isAccountConflict } from '../errors';

const t = ((key: string) => key) as unknown as TFunction;

describe('isAccountConflict', () => {
  it.each(['email_exists', 'user_already_exists', 'identity_already_exists'])('detects %s', (code) => {
    expect(isAccountConflict({ code, message: 'x' })).toBe(true);
  });

  it('detects the message when there is no code', () => {
    expect(isAccountConflict({ message: 'Identity is already linked to another user' })).toBe(true);
    expect(isAccountConflict({ message: 'A user with this email address has already been registered' })).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isAccountConflict({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(false);
    expect(isAccountConflict(null)).toBe(false);
    expect(isAccountConflict(new Error('Network request failed'))).toBe(false);
  });
});

describe('authErrorMessage', () => {
  it('maps guest-mode server settings to clear messages', () => {
    expect(authErrorMessage({ code: 'anonymous_provider_disabled' }, t)).toBe('auth.errors.guestDisabled');
    expect(authErrorMessage({ code: 'manual_linking_disabled' }, t)).toBe('auth.errors.linkingDisabled');
    expect(authErrorMessage({ code: 'email_exists' }, t)).toBe('auth.errors.userExists');
    expect(authErrorMessage({ code: 'over_email_send_rate_limit' }, t)).toBe('auth.errors.tooManyRequests');
  });

  it('falls back to the raw message, then to a generic one', () => {
    expect(authErrorMessage({ message: 'Something odd' }, t)).toBe('Something odd');
    expect(authErrorMessage(null, t)).toBe('common.error');
  });
});

describe('Google redirect errors', () => {
  it('explains each failure', () => {
    expect(authErrorMessage({ code: 'identity_already_exists' }, t)).toBe('auth.errors.googleAlreadyLinked');
    expect(authErrorMessage({ code: 'timeout' }, t)).toBe('auth.errors.timeout');
    expect(authErrorMessage({ code: 'flow_state_expired' }, t)).toBe('auth.errors.googleRetry');
  });
});
