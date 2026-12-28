import { Router } from '@angular/router';

/** The state of a navigation to a session that was started just before, on another page. The focus goes to the title then, which says that it runs. */
export const JUST_STARTED = { justStarted: true };

/** The state of one from the Today list, or from the session that runs in its place. The way back leads there then. */
export const FROM_TODAY = { fromToday: true };

/** Opens the board of a session that was started just now. `from` is `FROM_TODAY` or nothing. */
export function openBoard(router: Router, id: string, from: object = {}): void {
  void router.navigate(['/iep/sessions', id], { state: { ...JUST_STARTED, ...from } });
}

export const isFromToday = (router: Router): boolean =>
  !!router.currentNavigation()?.extras.state?.['fromToday'];

export const isJustStarted = (router: Router): boolean =>
  !!router.currentNavigation()?.extras.state?.['justStarted'];
