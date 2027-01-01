import { DOCUMENT, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';
import { UNAVAILABLE_PATH } from '@core';
import { filter, fromEvent, merge, take } from 'rxjs';
import { titleFocus } from './title-focus';

/**
 * Gives the focus to the title of a page that opens, so that a screen reader says where the person is now and Tab goes on from
 * there. Call it once, in the constructor of the root component. `titleFocus` says who keeps the focus, also while a title is
 * still to come.
 *
 * - **A page opens** when the path changes. A filter, a tab or a page number in the query moves nothing.
 * - **The first page** moves nothing either, with all that the app opens by itself before anybody does something, such as "Page not
 *   found" for an address that leads nowhere.
 * - **The same page at another address** keeps the focus where it is, as long as that is still there: when the address was only
 *   replaced (`replaceUrl`), as after a first save, or when the title is still the same element with the same text, as for the
 *   settings of another branch.
 * - **The same address opened again** (`openAgain`), as after a switch of the branch, does the same.
 * - **The place on the page** is its top when it opens, except after "Back".
 */
export function focusNewPage(): void {
  const document = inject(DOCUMENT);
  const router = inject(Router);
  const title = titleFocus();

  /** Of the page that is open. Null until the first one is. */
  let path: string | null = null;
  let isOpenedAgain = false;
  let titleBefore = title.shown();
  let hasInput = false;

  // A screen reader can press a link without a key or a pointer.
  merge(
    ...['keydown', 'pointerdown', 'click'].map((type) =>
      fromEvent(document, type, { capture: true }),
    ),
  )
    .pipe(take(1), takeUntilDestroyed())
    .subscribe(() => (hasInput = true));

  /** `openAgain` only passes through this page. */
  const isPass = (url: string) =>
    !!router.currentNavigation()?.extras.skipLocationChange &&
    url.split(/[?#]/)[0] === UNAVAILABLE_PATH;

  const isSameTitle = () => {
    const now = title.shown();
    return now?.element === titleBefore?.element && now?.text === titleBefore?.text;
  };

  const events = router.events.pipe(takeUntilDestroyed());
  events.pipe(filter((event) => event instanceof NavigationStart)).subscribe(({ url }) => {
    titleBefore = title.shown();
    if (isPass(url)) title.pass(true);
  });
  events
    .pipe(filter((event) => event instanceof NavigationCancel || event instanceof NavigationError))
    .subscribe((event) => {
      const isLedOn =
        event instanceof NavigationCancel &&
        (event.code === NavigationCancellationCode.Redirect ||
          event.code === NavigationCancellationCode.SupersededByNewNavigation);
      if (!isLedOn) title.pass(false);
    });
  events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => {
    const navigation = router.currentNavigation();
    const { replaceUrl } = navigation?.extras ?? {};
    const isBack = navigation?.trigger === 'popstate';
    const before = path;
    const now = router.url.split(/[?#]/)[0];
    if (isPass(router.url)) {
      isOpenedAgain = true;
      return;
    }
    title.pass(false);
    path = now;
    const isAgain = isOpenedAgain && now === before;
    isOpenedAgain = false;
    if (before === null || (now === before && !isAgain)) return;
    // The button of the browser for "Back" is no input of the page.
    if (!hasInput && !isBack) return;
    if (isAgain) return title.giveIt(() => true);
    // The router says `replaceUrl` of "Back" as well.
    if (replaceUrl && !isBack) return title.giveIt((active) => !!active.closest('main'));
    // The router leaves the page where the one before was scrolled to. A title that is still there says that it is the same one.
    if (!isBack && !titleBefore?.element.isConnected) document.documentElement.scrollTop = 0;
    title.giveIt(isSameTitle, { staysInPlace: isBack });
  });
}
