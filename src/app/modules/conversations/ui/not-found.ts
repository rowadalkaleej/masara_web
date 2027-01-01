import { Router } from '@angular/router';
import { ApiError, openNotFound } from '@core';

/** The API answers 404 to a user who takes no part. */
export function showNotFoundOn404(router: Router, error: ApiError): void {
  if (error.status === 404) openNotFound(router);
}
