import { ApiError } from '@core';

/**
 * The translation key for an error shown next to a form or action, or null when the error interceptor has
 * already told the user (a generic 403, unavailable, stale version). Codes are nested keys under
 * `organization.errors`.
 */
export function inlineErrorKey(error: ApiError): string | null {
  const toasted =
    (error.status === 403 && !error.code.startsWith('organization.')) ||
    error.status === 0 ||
    error.status >= 500 ||
    error.code === 'common.concurrency_conflict';
  if (toasted) {
    return null;
  }
  return `organization.errors.${error.code}`;
}
