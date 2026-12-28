import { FormGroup } from '@angular/forms';
import { ApiError } from '@core';
import { ErrorKey, applyApiErrors, inlineApiErrorKey } from '@shared';
import { MAX_FILES_PER_MESSAGE, MB } from '../data-access/models';

/** The refusals this module has its own message for. */
const OWN_CODE =
  /^conversations\.((?:attachments|messages|members|history|activity_requests|report_discussions|report_requests)\..+|conversations\.(?:read_only|closing_not_allowed)|response_time\.not_allowed)$/;

/** This module's own message for a refusal, or null for a code that it leaves to others. */
export function ownErrorKey(code: string, args?: Record<string, unknown>): ErrorKey | null {
  const own = OWN_CODE.exec(code)?.[1];
  if (!own) return null;
  const key = `conversations.errors.${own}`;
  if (own === 'attachments.too_many') return { key, params: { maxFiles: MAX_FILES_PER_MESSAGE } };
  if (own === 'attachments.too_large') {
    const maxBytes = args?.['maxBytes'];
    return typeof maxBytes === 'number'
      ? { key, params: { maxMb: maxBytes / MB } }
      : { key: `${key}_for_kind`, params: {} };
  }
  return { key, params: {} };
}

/** The error shown beside a form, or null when the error interceptor has already told the user. */
function formErrorKey(error: ApiError): ErrorKey | null {
  const own = ownErrorKey(error.code, error.args);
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

/** Puts the field errors on their controls and returns what is left to show beside the form, if anything. */
export function applyFormErrors(
  form: FormGroup,
  error: ApiError,
  toKey: (error: ApiError) => ErrorKey | null = formErrorKey,
): ErrorKey | null {
  const unmatched = applyApiErrors(form, error);
  return error.errors?.length && !unmatched.length ? null : toKey(error);
}
