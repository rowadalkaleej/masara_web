import { Router } from '@angular/router';

/**
 * Shows the page "Page not found" and keeps the address that was opened (AC-006): for a record that the API answers 404 for, which it also does for
 * one that this person may not see.
 */
export function openNotFound(router: Router): void {
  void router.navigateByUrl('/not-found', { skipLocationChange: true });
}
