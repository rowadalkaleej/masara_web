import { ApiError } from '@core';
import { signInError } from './sign-in-error';

const error = (status: number, code: string, retryAfterSeconds?: number): ApiError => ({
  status,
  code,
  title: '',
  retryAfterSeconds,
});

describe('signInError', () => {
  it('uses one message for a wrong password and an unknown email', () => {
    expect(signInError(error(401, 'auth.invalid_credentials')).key).toBe(
      'identity.signIn.errors.invalidCredentials',
    );
  });

  it('says how many minutes a locked account must wait', () => {
    expect(signInError(error(401, 'auth.locked_out', 900))).toEqual({
      key: 'identity.signIn.errors.lockedOut',
      params: { minutes: 15 },
    });
    expect(signInError(error(401, 'auth.locked_out', 61)).params).toEqual({ minutes: 2 });
  });

  it('explains a deactivated account', () => {
    expect(signInError(error(401, 'auth.inactive')).key).toBe('identity.signIn.errors.inactive');
  });

  it('tells a guardian whose access is paused so, and not that the account is deactivated', () => {
    expect(signInError(error(401, 'auth.guardian_access_paused')).key).toBe(
      'identity.signIn.errors.guardianAccessPaused',
    );
  });

  it('says that the Guardian portal is closed', () => {
    expect(signInError(error(403, 'identity.guardian_portal.closed')).key).toBe(
      'identity.guardianPortalClosed.title',
    );
  });

  it('uses Retry-After when rate limited', () => {
    expect(signInError(error(429, 'unexpected', 30))).toEqual({
      key: 'identity.signIn.errors.tooManyAttempts',
      params: { minutes: 1 },
    });
  });

  it('falls back to the unavailable message', () => {
    expect(signInError(error(0, 'network.unreachable')).key).toBe('errors.unavailable');
  });

  it('explains too many SMS codes and treats a bad phone like bad credentials', () => {
    expect(signInError(error(409, 'notifications.codes.rate_limited')).key).toBe(
      'identity.signIn.errors.tooManyCodes',
    );
    expect(signInError(error(400, 'notifications.codes.phone_invalid')).key).toBe(
      'identity.signIn.errors.invalidCredentials',
    );
  });
});
