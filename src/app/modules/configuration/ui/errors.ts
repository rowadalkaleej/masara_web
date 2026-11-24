import { ApiError } from '@core';

/**
 * The translation key and parameters for an error shown in the editor, or null when the error interceptor has
 * already told the user (a generic 403, unavailable, stale version). Codes are nested keys under
 * `configuration.errors`; `min`, `max`, `allowed` and `key` come from the problem body.
 */
export function inlineError(
  error: ApiError,
): { key: string; params: Record<string, unknown> } | null {
  const toasted =
    (error.status === 403 && !error.code.startsWith('configuration.')) ||
    error.status === 0 ||
    error.status >= 500 ||
    error.code === 'common.concurrency_conflict';
  if (toasted) {
    return null;
  }
  const args = error.args ?? {};
  const params: Record<string, unknown> = { ...args };
  if (Array.isArray(args['allowed'])) {
    params['allowed'] = (args['allowed'] as unknown[]).join(', ');
  }
  return { key: `configuration.errors.${error.code}`, params };
}
