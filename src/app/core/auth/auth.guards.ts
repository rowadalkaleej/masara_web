import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { BranchContextService } from '../branch/branch-context.service';
import { AuthService, SIGN_IN_PATH } from './auth.service';

/** The app shell: signed-in users only. Others go to sign-in and come back to the page they asked for. */
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isAuthenticated()) {
    return true;
  }
  const returnUrl = state.url && state.url !== '/' ? { returnUrl: state.url } : undefined;
  return inject(Router).createUrlTree([SIGN_IN_PATH], { queryParams: returnUrl });
};

/** Sign-in and the other auth pages: a signed-in user goes to the app instead. */
export const guestGuard: CanActivateFn = () =>
  inject(AuthService).isAuthenticated() ? inject(Router).createUrlTree(['/']) : true;

/**
 * Only same-app paths are followed after sign-in, so a crafted link cannot send the user to another site
 * (`//evil.example`, `https://...`).
 */
export function safeReturnUrl(value: string | null | undefined): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')
    ? value
    : '/';
}

export const NO_BRANCH_PATH = '/no-branch';

/**
 * A signed-in user with no branch to work in and no organization-wide role (decision D4: their only branch was
 * deactivated) sees the "no branch available" page instead of an empty shell. Their profile stays reachable.
 * Once access returns, the page sends them home.
 */
export const branchAvailableGuard: CanActivateChildFn = (_route, state) => {
  const auth = inject(AuthService);
  const stranded =
    !auth.user()?.mustChangePassword &&
    inject(BranchContextService).branches().length === 0 &&
    auth.permissions().size === 0;
  const onPage = state.url.startsWith(NO_BRANCH_PATH);
  if (!stranded) {
    return onPage ? inject(Router).parseUrl('/') : true;
  }
  return onPage || state.url.startsWith('/me') ? true : inject(Router).parseUrl(NO_BRANCH_PATH);
};
