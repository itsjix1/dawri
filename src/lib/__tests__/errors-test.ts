import type { TFunction } from 'i18next';

import { devErrorDetail, errorDetail, friendlyError, isSessionError } from '../errors';

const t = ((key: string) => key) as unknown as TFunction;

describe('errorDetail', () => {
  it('shows message, code, details and hint', () => {
    expect(
      errorDetail({
        message: 'new row violates check constraint "bookings_phone_check"',
        code: '23514',
        details: 'Failing row contains (...)',
        hint: null,
      }),
    ).toBe('new row violates check constraint "bookings_phone_check" (23514)\nFailing row contains (...)');
    expect(errorDetail({ message: 'x', hint: 'Grant it' })).toBe('x\nHint: Grant it');
    expect(errorDetail(null)).toBeUndefined();
  });

  it('is shown in development builds (tests run with __DEV__ = true)', () => {
    expect(devErrorDetail({ message: 'boom', code: 'P0001' })).toBe('boom (P0001)');
  });
});

describe('friendlyError', () => {
  it('tells network, expired sign-in and other errors apart', () => {
    expect(friendlyError(new TypeError('Network request failed'), t)).toBe('errors.network');
    expect(friendlyError({ message: 'JWT expired', code: 'PGRST303' }, t)).toBe('errors.session');
    expect(friendlyError({ message: 'ASSET_NOT_FOUND', code: '42501' }, t)).toBe('errors.generic');
  });

  it('recognises an expired token', () => {
    expect(isSessionError({ message: 'JWT expired', code: 'PGRST303' })).toBe(true);
    expect(isSessionError({ message: 'permission denied', code: '42501' })).toBe(false);
  });
});
