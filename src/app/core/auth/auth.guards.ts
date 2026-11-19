import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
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
