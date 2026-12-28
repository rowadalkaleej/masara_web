import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { BranchContextService } from '../branch/branch-context.service';
import { UNAVAILABLE_PATH } from '../navigation/open-again';
import { AuthService } from './auth.service';
import { FORBIDDEN_PATH } from './permission.guard';

/**
 * For a page of the active branch that is linked to for another one: `?branchId=` makes that one active first. The address
 * loses it then, so that the branch switcher works on the page. Put it on a route above the permission guards: the
 * permissions are those of the branch. Someone who does not work in that branch goes to the forbidden page.
 */
export const linkedBranchGuard: CanMatchFn = async () => {
  const router = inject(Router);
  const auth = inject(AuthService);
  const context = inject(BranchContextService);
  const url = router.currentNavigation()?.extractedUrl;
  const branchId: unknown = url?.queryParams['branchId'];
  if (!url || typeof branchId !== 'string') return true;
  if (branchId !== context.activeBranchId()) {
    if (!context.branches().some((b) => b.id === branchId)) return router.parseUrl(FORBIDDEN_PATH);
    try {
      // Another portal opened meanwhile: that is where they are now.
      if (!(await auth.switchBranch(branchId))) return router.parseUrl(router.url);
    } catch {
      return router.createUrlTree([UNAVAILABLE_PATH], {
        queryParams: { returnUrl: url.toString() },
      });
    }
  }
  const page = router.parseUrl(url.toString());
  delete page.queryParams['branchId'];
  return page;
};
