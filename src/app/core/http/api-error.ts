import { HttpErrorResponse } from '@angular/common/http';

/** Client-side shape of an RFC 9457 problem details response. */
export interface ApiError {
  status: number;
  title: string;
  detail?: string;
  errors?: Record<string, string[]>;
}

export function toApiError(error: HttpErrorResponse): ApiError {
  const body = typeof error.error === 'object' && error.error !== null ? error.error : {};
  return {
    status: error.status,
    title: body.title ?? error.statusText ?? 'Unexpected error',
    detail: body.detail,
    errors: body.errors,
  };
}
