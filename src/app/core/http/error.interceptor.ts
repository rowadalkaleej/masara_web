import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../notifications/notification.service';
import { ApiError, toApiError } from './api-error';
import { isApiRequest } from './is-api-request';
import { REQUEST_BRANCH_ID, SKIP_ERROR_TOAST } from './http-context';
import { APP_CONFIG } from '../config/app-config';
import { AUTH_ERROR } from '../auth/auth.models';
import { AuthService } from '../auth/auth.service';
import { BranchContextService } from '../branch/branch-context.service';

/** The API refused the `X-Branch-Id` the request carried. */
export const BRANCH_NOT_ACCESSIBLE_CODE = 'identity.scope.branch_not_accessible';

/** The error code the API uses when an `If-Match` version is stale. */
export const CONCURRENCY_CONFLICT_CODE = 'common.concurrency_conflict';

/**
 * Normalizes HTTP failures into `ApiError` so features handle one error shape, and raises the toasts
 * that are the same everywhere: 403 (not allowed), 0/5xx (service unavailable) and stale-version 409
 * (reload). Validation (400), not-found (404) and other domain conflicts (409) are left to the caller,
 * which knows how to show them in context. A refusal of the active branch moves the user to another of theirs. The closed Guardian portal has a page of its own. Requests marked `SKIP_ERROR_TOAST` raise none. The error is
 * always re-thrown.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notifications = inject(NotificationService);
  const injector = inject(Injector);
  const isApi = isApiRequest(req, inject(APP_CONFIG));
  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      const apiError = toApiError(error);
      if (
        isApi &&
        apiError.code === BRANCH_NOT_ACCESSIBLE_CODE &&
        isOfActiveBranch(req, injector)
      ) {
        // Not "you may not do this" but "the branch you work in is no longer yours": move to one that is.
        void injector.get(AuthService).recoverBranch();
        return throwError(() => apiError);
      }
      if (isApi && apiError.code === AUTH_ERROR.guardianPortalClosed) {
        void injector.get(AuthService).leaveGuardianPortal();
        return throwError(() => apiError);
      }
      if (isApi && !req.context.get(SKIP_ERROR_TOAST)) {
        notifyGlobalFailure(apiError, notifications);
      }
      return throwError(() => apiError);
    }),
  );
};

/** Not one that names another branch, as for a record of that branch: the user still works in the active one. */
function isOfActiveBranch(req: HttpRequest<unknown>, injector: Injector): boolean {
  const asked = req.context.get(REQUEST_BRANCH_ID);
  return asked === undefined || asked === injector.get(BranchContextService).activeBranchId();
}

function notifyGlobalFailure(error: ApiError, notifications: NotificationService): void {
  if (error.status === 403) {
    notifications.error('errors.forbidden');
  } else if (error.status === 0 || error.status >= 500) {
    notifications.error('errors.unavailable');
  } else if (error.status === 409 && error.code === CONCURRENCY_CONFLICT_CODE) {
    notifications.warn('errors.concurrencyConflict');
  }
}
