import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../notifications/notification.service';
import { ApiError, toApiError } from './api-error';
import { isApiRequest } from './is-api-request';
import { SKIP_ERROR_TOAST } from './http-context';
import { APP_CONFIG } from '../config/app-config';

/** The error code the API uses when an `If-Match` version is stale. */
export const CONCURRENCY_CONFLICT_CODE = 'common.concurrency_conflict';

/**
 * Normalizes HTTP failures into `ApiError` so features handle one error shape, and raises the toasts
 * that are the same everywhere: 403 (not allowed), 0/5xx (service unavailable) and stale-version 409
 * (reload). Validation (400), not-found (404) and other domain conflicts (409) are left to the caller,
 * which knows how to show them in context. Requests marked `SKIP_ERROR_TOAST` raise none. The error is
 * always re-thrown.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notifications = inject(NotificationService);
  const isApi = isApiRequest(req, inject(APP_CONFIG));
  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      const apiError = toApiError(error);
      if (isApi && !req.context.get(SKIP_ERROR_TOAST)) {
        notifyGlobalFailure(apiError, notifications);
      }
      return throwError(() => apiError);
    }),
  );
};

function notifyGlobalFailure(error: ApiError, notifications: NotificationService): void {
  if (error.status === 403) {
    notifications.error('errors.forbidden');
  } else if (error.status === 0 || error.status >= 500) {
    notifications.error('errors.unavailable');
  } else if (error.status === 409 && error.code === CONCURRENCY_CONFLICT_CODE) {
    notifications.warn('errors.concurrencyConflict');
  }
}
