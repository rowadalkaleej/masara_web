import { Router } from '@angular/router';
import { ApiError } from '@core';

/** The API answers 404 to a user who takes no part. Show the not-found page and keep the URL that was opened. */
export function showNotFoundOn404(router: Router, error: ApiError): void {
  if (error.status === 404) {
    void router.navigateByUrl('/not-found', { skipLocationChange: true });
  }
}
