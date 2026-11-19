import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * Marks a request that must not trigger the refresh-and-retry on 401 (sign-in, refresh, sign-out):
 * a 401 there is the answer, not an expired access token.
 */
export const SKIP_AUTH_RETRY = new HttpContextToken<boolean>(() => false);

/**
 * Marks a background request whose failure the user did not cause and need not see (the start-up and
 * scheduled refresh, best-effort sign-out): the error interceptor raises no toast for it.
 */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

export function skipAuthRetry(options: { silent?: boolean } = {}): HttpContext {
  return new HttpContext()
    .set(SKIP_AUTH_RETRY, true)
    .set(SKIP_ERROR_TOAST, options.silent ?? false);
}
