import { Router } from '@angular/router';
import { ApiError, openNotFound } from '@core';

/** A record outside the caller's scope answers 404, the same as one that does not exist. */
export function showNotFoundOn404(router: Router, error: ApiError): void {
  if (error.status === 404) openNotFound(router);
}
