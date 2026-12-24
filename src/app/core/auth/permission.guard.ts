import { inject } from '@angular/core';
import { CanActivateChildFn, CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const FORBIDDEN_PATH = '/forbidden';
export const CHANGE_PASSWORD_PATH = '/me/password';

/**
 * Route guard: `canMatch: [permissionGuard('identity.users.view')]`. Permissions are those of the active
 * branch, so switching branch re-runs it; without them the user lands on the forbidden page.
 */
export function permissionGuard(...permissions: string[]): CanMatchFn {
  return () =>
    inject(AuthService).hasPermission(permissions) || inject(Router).parseUrl(FORBIDDEN_PATH);
}

/** Like `permissionGuard`, for a page that any one of `permissions` opens. */
export function anyPermissionGuard(...permissions: string[]): CanMatchFn {
  return () =>
    inject(AuthService).hasPermissionAny(permissions) || inject(Router).parseUrl(FORBIDDEN_PATH);
}

/** While the user holds a temporary password, every page but "change password" sends them there. */
export const passwordChangeGuard: CanActivateChildFn = (_route, state) => {
  const user = inject(AuthService).user();
  return !user?.mustChangePassword || state.url.startsWith(CHANGE_PASSWORD_PATH)
    ? true
    : inject(Router).parseUrl(CHANGE_PASSWORD_PATH);
};
