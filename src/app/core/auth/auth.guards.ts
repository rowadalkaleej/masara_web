import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { BranchContextService } from '../branch/branch-context.service';
import { AuthService, GUARDIAN_PORTAL_CLOSED_PATH, SIGN_IN_PATH } from './auth.service';

/**
 * The app shell: signed-in users only. Others go to sign-in and come back to the page they asked for. A `canMatch`, so
 * that it answers before the permission guards of the pages, which would send a signed-out user to "forbidden" and lose
 * the address. Those whom the closed Guardian portal keeps out are told so instead.
 */
export const authGuard: CanMatchFn = () => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) {
    return true;
  }
  const router = inject(Router);
  if (auth.isKeptOut) {
    return router.parseUrl(GUARDIAN_PORTAL_CLOSED_PATH);
  }
  const url = router.currentNavigation()?.extractedUrl.toString();
  const returnUrl = url && url !== '/' ? { returnUrl: url } : undefined;
  return router.createUrlTree([SIGN_IN_PATH], { queryParams: returnUrl });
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
