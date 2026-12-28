import { ApiError, AUTH_ERROR } from '@core';

export interface SignInMessage {
  key: string;
  params?: Record<string, unknown>;
}

/** For a guardian whose access is paused, also when a session that was there could not go on. */
export const PAUSED: SignInMessage = { key: 'identity.signIn.errors.guardianAccessPaused' };

/**
 * The message shown under the sign-in form. Bad email and bad password are one message on purpose (the
 * API does not say which). Locked-out and rate-limited say how long to wait.
 */
export function signInError(error: ApiError): SignInMessage {
  if (error.status === 429) {
    return {
      key: 'identity.signIn.errors.tooManyAttempts',
      params: { minutes: minutes(error.retryAfterSeconds) },
    };
  }
  switch (error.code) {
    case AUTH_ERROR.lockedOut:
      return {
        key: 'identity.signIn.errors.lockedOut',
        params: { minutes: minutes(error.retryAfterSeconds) },
      };
    case AUTH_ERROR.inactive:
      return { key: 'identity.signIn.errors.inactive' };
    case AUTH_ERROR.guardianAccessPaused:
      return PAUSED;
    case AUTH_ERROR.guardianPortalClosed:
      return { key: 'identity.guardianPortalClosed.title' };
    case 'notifications.codes.rate_limited':
      return { key: 'identity.signIn.errors.tooManyCodes' };
    case AUTH_ERROR.invalidCredentials:
    case 'notifications.codes.phone_invalid':
    case 'validation.failed':
      return { key: 'identity.signIn.errors.invalidCredentials' };
    default:
      return { key: 'errors.unavailable' };
  }
}

function minutes(seconds: number | undefined): number {
  return Math.max(1, Math.ceil((seconds ?? 60) / 60));
}
