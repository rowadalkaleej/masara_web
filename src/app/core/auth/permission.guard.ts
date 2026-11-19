import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * Route guard: `canMatch: [permissionGuard('identity.users.view')]`.
 * Not applied to any route yet; enable once the Identity API issues permissions.
 */
export function permissionGuard(...permissions: string[]): CanMatchFn {
  return () => inject(AuthService).hasPermission(permissions);
}
