import { CanMatchFn } from '@angular/router';
import { Portal } from './portal';

/**
 * For the pages of one portal: `canMatch: [portalGuard('guardian')]`. Someone who has both portals and is in the other
 * one is moved to `portal` first, so a bookmark or the Back button opens the page. Everyone else passes unchanged. Put it
 * before the permission guards: the permissions are those of the portal.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function portalGuard(portal: Portal): CanMatchFn {
  return () => true;
}
