import { Injector, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { OrganizationWidePermissions } from '../auth/organization-wide-permissions';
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
    // The API is asked only for a menu that has such an entry, and only when the active branch does not rule it out.
    holdsOrganizationWide: (p) =>
      auth.hasPermission(p) && injector.get(OrganizationWidePermissions).has(p),
    isSupervisor: inject(SpecialEducationScopeService).isSupervisor,
    // Looked up only by a menu that has an entry for a role.
    hasRole: (systemKeys) => injector.get(BranchContextService).holdsRole(systemKeys),
    portal: () => (auth.hasBothPortals() ? auth.portal() : null),
  };
}
