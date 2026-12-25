import { inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { SpecialEducationScopeService } from '../auth/special-education-scope.service';
import { NavViewer } from './nav-item';

/** The signed-in user as `isNavVisible` sees them. Call it in an injection context. */
export function injectNavViewer(): NavViewer {
  const auth = inject(AuthService);
  return {
    hasPermission: (p) => auth.hasPermission(p),
    hasPermissionAny: (p) => auth.hasPermissionAny(p),
    isSupervisor: inject(SpecialEducationScopeService).isSupervisor,
    portal: () => (auth.hasBothPortals() ? auth.portal() : null),
  };
}
