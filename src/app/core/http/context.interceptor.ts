import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BranchContextService } from '../branch/branch-context.service';
import { APP_CONFIG } from '../config/app-config';
import { LanguageService } from '../i18n/language.service';
import { isApiRequest } from './is-api-request';

/**
 * The branch to send instead of the active one, or null for none: for questions about a portal that is not
 * open yet.
 */
export const REQUEST_BRANCH_ID = new HttpContextToken<string | null | undefined>(() => undefined);

/** Sends the active branch and UI language with every API call. */
export const contextInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req, inject(APP_CONFIG))) {
    return next(req);
  }
  const headers: Record<string, string> = {
    'Accept-Language': inject(LanguageService).code(),
  };
  const asked = req.context.get(REQUEST_BRANCH_ID);
  const branchId = asked === undefined ? inject(BranchContextService).activeBranchId() : asked;
  if (branchId) {
    headers['X-Branch-Id'] = branchId;
  }
  return next(req.clone({ setHeaders: headers }));
};
