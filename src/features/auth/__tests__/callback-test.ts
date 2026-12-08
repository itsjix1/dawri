import { callbackParams, readCallback, withTimeout } from '../callback';

describe('readCallback', () => {
  it('finds the code in Expo Go and APK URLs', () => {
    expect(readCallback('exp://192.168.0.102:8082/--/auth/callback?code=abc-123')).toEqual({ kind: 'code', code: 'abc-123' });
    expect(readCallback('dawri://auth/callback?code=xyz')).toEqual({ kind: 'code', code: 'xyz' });
  });

  it('reads Supabase errors from the query or the fragment', () => {
    expect(
      readCallback(
        'dawri://auth/callback?error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked+to+another+user#',
      ),
    ).toEqual({ kind: 'error', code: 'identity_already_exists', message: 'Identity is already linked to another user' });
    expect(readCallback('dawri://auth/callback#error=access_denied&error_description=denied')).toEqual({
      kind: 'error',
      code: 'access_denied',
      message: 'denied',
    });
  });

  it('reports a missing code', () => {
    expect(readCallback('dawri://auth/callback')).toMatchObject({ kind: 'error', code: 'no_code' });
  });

  it('survives badly encoded values', () => {
    expect(callbackParams('dawri://x?code=a%ZZ&b=c=d')).toEqual({ code: 'a%ZZ', b: 'c=d' });
  });
});

describe('withTimeout', () => {
  it('passes results through and times out slow work', async () => {
    await expect(withTimeout(Promise.resolve(1), 50, () => new Error('timeout'))).resolves.toBe(1);
    await expect(withTimeout(new Promise(() => {}), 10, () => new Error('timeout'))).rejects.toThrow('timeout');
  });
});
