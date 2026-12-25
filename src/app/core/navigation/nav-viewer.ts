import { Injector, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { SpecialEducationScopeService } from '../auth/special-education-scope.service';
import { BranchContextService } from '../branch/branch-context.service';
import { NavViewer } from './nav-item';

/** The signed-in user as `isNavVisible` sees them. Call it in an injection context. */
export function injectNavViewer(): NavViewer {
  const auth = inject(AuthService);
  const injector = inject(Injector);
  return {
    hasPermission: (p) => auth.hasPermission(p),
    hasPermissionAny: (p) => auth.hasPermissionAny(p),
    isSupervisor: inject(SpecialEducationScopeService).isSupervisor,
    // Looked up only by a menu that has an entry for a role.
    hasRole: (systemKeys) => injector.get(BranchContextService).holdsRole(systemKeys),
    portal: () => (auth.hasBothPortals() ? auth.portal() : null),
  };
}
