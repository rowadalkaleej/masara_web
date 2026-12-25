import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Portal } from './portal';
import { UNAVAILABLE_PATH } from './special-education-scope.service';

/**
 * For the pages of one portal: `canMatch: [portalGuard('guardian')]`. Someone who has both portals and is in the other
 * one is moved to `portal` first, so a bookmark or the Back button opens the page. Everyone else passes unchanged. Put it
 * before the permission guards: the permissions are those of the portal. When the portal cannot be opened, the user goes
 * to the "could not be opened" page, which can try the same address again. When they gave up the switch, they stay.
 */
export function portalGuard(portal: Portal): CanMatchFn {
  return () => {
    const auth = inject(AuthService);
    if (!auth.hasBothPortals() || auth.portal() === portal) {
      return true;
    }
    return switchFirst(auth, portal, inject(Router));
  };
}

async function switchFirst(auth: AuthService, portal: Portal, router: Router) {
  const returnUrl = router.currentNavigation()?.extractedUrl.toString() ?? router.url;
  const result = await auth.switchPortal(portal);
  if (result === 'dropped') {
    return router.parseUrl(router.url);
  }
  // With one portal left, the guards below decide, as for anyone who has one.
  return (
    result === 'switched' ||
    !auth.hasBothPortals() ||
    router.createUrlTree([UNAVAILABLE_PATH], { queryParams: { returnUrl } })
  );
}
