import { Router } from '@angular/router';

/** The state of a navigation to a session that was started just before, on another page. The focus goes to the title then, which says that it runs. */
export const JUST_STARTED = { justStarted: true };

export const isJustStarted = (router: Router): boolean =>
  !!router.currentNavigation()?.extras.state?.['justStarted'];
