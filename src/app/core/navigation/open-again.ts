import { Router } from '@angular/router';

/** The page "this could not be opened, try again". */
export const UNAVAILABLE_PATH = '/unavailable';

/**
 * Opens the current page again, at the same address, so that its guards run and it loads its data anew. The router keeps
 * a page that is already open, so this goes through another one: not "/", which leads to the home page and so keeps that
 * one, but a page that asks the API nothing.
 *
 * `url` is where to come back to, for a caller that wants the page without its query.
 */
export async function openAgain(router: Router, url = router.url): Promise<void> {
  // False: the person kept their unsaved edits, or went to another page meanwhile. They stay where they are. A guard that
  // leads elsewhere on the way answers true, and `url` is opened all the same.
  if (await router.navigateByUrl(UNAVAILABLE_PATH, { skipLocationChange: true })) {
    await router.navigateByUrl(url);
  }
}
