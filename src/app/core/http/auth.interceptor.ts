import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService, RefreshDroppedError } from '../auth/auth.service';
import { APP_CONFIG } from '../config/app-config';
import { isApiError } from './api-error';
import { SKIP_AUTH_RETRY } from './http-context';
import { isApiRequest } from './is-api-request';

/**
 * Attaches the bearer token to API calls and sends cookies only to `auth/*` (the refresh cookie's path).
 * On a 401 from any other call made with a token, refreshes once (shared by concurrent failures) and
 * retries the call once with the new token. If the refresh fails, the session has ended. A call that outlives
 * its session (the user signed out meanwhile) only fails: it neither brings a session back nor ends the next one,
 * and it is not sent again as whoever signed in after them.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const config = inject(APP_CONFIG);
  if (!isApiRequest(req, config)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const base = req.url.startsWith(`${config.apiBaseUrl}/v1/identity/auth/`)
    ? req.clone({ withCredentials: true })
    : req;
  const send = (token: string | null) =>
    next(token ? base.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : base);

  const token = auth.accessToken();
  if (!token || req.context.get(SKIP_AUTH_RETRY)) {
    return send(token);
  }

  const session = auth.sessionNumber;
  return send(token).pipe(
    catchError((error: unknown) => {
      if (statusOf(error) !== 401 || auth.sessionNumber !== session) {
        return throwError(() => error);
      }
      return auth.refresh().pipe(
        catchError((failure: unknown) => {
          if (!(failure instanceof RefreshDroppedError)) {
            auth.endSession();
          }
          return throwError(() => error);
        }),
        switchMap((fresh) => send(fresh)),
      );
    }),
  );
};

/** The error interceptor runs inside this one and has already turned the response into an ApiError. */
function statusOf(error: unknown): number | undefined {
  if (error instanceof HttpErrorResponse) {
    return error.status;
  }
  return isApiError(error) ? error.status : undefined;
}
