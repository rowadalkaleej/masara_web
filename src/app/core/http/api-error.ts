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
  /**
   * Seconds to wait before trying again: the problem body's `retryAfterSeconds` (account locked) or the
   * `Retry-After` header (rate limited, 429).
   */
  retryAfterSeconds?: number;
  /** The problem body's extra members that messages interpolate (`min`, `max`, `allowed`, `key`, ...). */
  args?: Record<string, unknown>;
}

/** Problem members that are part of the standard shape, so not interpolation arguments. */
const STANDARD_MEMBERS = new Set([
  'type',
  'title',
  'status',
  'detail',
  'instance',
  'code',
  'errors',
  'traceId',
]);

export function toApiError(error: HttpErrorResponse): ApiError {
  const body = typeof error.error === 'object' && error.error !== null ? error.error : {};
  return {
    status: error.status,
    code: body.code ?? (error.status === 0 ? 'network.unreachable' : 'unexpected'),
    title: body.title ?? error.statusText ?? 'Unexpected error',
    detail: body.detail,
    errors: Array.isArray(body.errors) ? body.errors : undefined,
    traceId: body.traceId,
    retryAfterSeconds: retryAfter(body.retryAfterSeconds, error.headers?.get('Retry-After')),
    args: extraMembers(body),
  };
}

function retryAfter(fromBody: unknown, fromHeader: string | null | undefined): number | undefined {
  if (typeof fromBody === 'number' && fromBody > 0) {
    return fromBody;
  }
  const seconds = Number(fromHeader);
  return fromHeader && Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

function extraMembers(body: Record<string, unknown>): Record<string, unknown> | undefined {
  const entries = Object.entries(body).filter(([name]) => !STANDARD_MEMBERS.has(name));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function isApiError(value: unknown): value is ApiError {
  return typeof value === 'object' && value !== null && 'status' in value && 'code' in value;
}
