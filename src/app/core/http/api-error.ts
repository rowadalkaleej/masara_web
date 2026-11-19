import { HttpErrorResponse } from '@angular/common/http';

export interface ApiFieldError {
  field: string;
  code: string;
  detail?: string;
  args?: Record<string, unknown>;
}

/** Client-side shape of the API's RFC 9457 problem details response. */
export interface ApiError {
  status: number;
  /** Stable error code, e.g. 'organization.branch.code_taken' or 'validation.failed'. */
  code: string;
  title: string;
  detail?: string;
  errors?: ApiFieldError[];
  traceId?: string;
}

export function toApiError(error: HttpErrorResponse): ApiError {
  const body = typeof error.error === 'object' && error.error !== null ? error.error : {};
  return {
    status: error.status,
    code: body.code ?? (error.status === 0 ? 'network.unreachable' : 'unexpected'),
    title: body.title ?? error.statusText ?? 'Unexpected error',
    detail: body.detail,
    errors: Array.isArray(body.errors) ? body.errors : undefined,
    traceId: body.traceId,
  };
}
