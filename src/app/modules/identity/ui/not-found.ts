import { Router } from '@angular/router';
import { ApiError } from '@core';

/**
 * A record outside the caller's scope answers 404, the same as one that does not exist. Show the not-found
 * page and keep the URL that was typed (AC-006).
 */
export function showNotFoundOn404(router: Router, error: ApiError): void {
  if (error.status === 404) {
    void router.navigateByUrl('/not-found', { skipLocationChange: true });
  }
}
