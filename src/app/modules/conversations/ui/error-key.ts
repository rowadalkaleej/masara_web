import { ApiError } from '@core';
import { ErrorKey, inlineApiErrorKey } from '@shared';
import { MAX_FILES_PER_MESSAGE, MB } from '../data-access/models';

/** This module's own message for a refusal about a message or its files, or null for any other code. */
export function messageErrorKey(code: string, args?: Record<string, unknown>): ErrorKey | null {
  const own = /^conversations\.((?:attachments|messages)\..+)$/.exec(code);
  if (!own) return null;
  const max =
    typeof args?.['maxBytes'] === 'number' ? args['maxBytes'] / MB : MAX_FILES_PER_MESSAGE;
  return { key: `conversations.errors.${own[1]}`, params: { max } };
}

/** The error shown beside a form, or null when the error interceptor has already told the user. */
export function formErrorKey(error: ApiError): ErrorKey | null {
  const own = messageErrorKey(error.code, error.args);
  if (own) return own;
  const key = inlineApiErrorKey(error);
  return key ? { key, params: {} } : null;
}

/** The error of a request that raises no toast (`silentErrors`): always something to show. */
export function silentErrorKey(error: ApiError): ErrorKey {
  return (
    formErrorKey(error) ?? {
      key: error.status === 403 ? 'errors.forbidden' : 'errors.unavailable',
      params: {},
    }
  );
}
