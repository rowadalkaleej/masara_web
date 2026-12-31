import { DOCUMENT, DestroyRef, Injector, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { UNAVAILABLE_PATH } from '@core';
import { filter, fromEvent, merge } from 'rxjs';

/** Of `app-page-header`, or of a page outside the shell. It has `tabindex="-1"`. */
const TITLE = 'main h1';
/** Of the dialogs and the menus, which stand over the page. */
const OVERLAY = '.cdk-overlay-container';

/** What opened, until somebody puts the focus elsewhere. */
interface Opening {
  /** Whether what has the focus can keep it. What is gone, or gets hidden, never does. */
  keeps: (active: Element) => boolean;
  /** After "Back" the browser scrolls to where the page was. */
  isBack?: boolean;
}

/**
 * Gives the focus to the title of a page that opens, so that a screen reader says where the person is now and Tab goes on from
 * there. Call it once, in the constructor of the root component.
 *
 * - **A page opens** when the path changes. A filter, a tab or a page number in the query moves nothing, nor does the first page.
 * - **A title that comes later** gets the focus when it is there, and one that takes its place too, until somebody puts the focus
 *   elsewhere or presses on the page. So a page that puts the focus somewhere itself keeps it.
 * - **The same page at another address** keeps the focus where it is, as long as that is still there: when the address was only
 *   replaced (`replaceUrl`), as after a first save, or when the title is still the same element with the same text, as for the
 *   settings of another branch.
 * - **The same address opened again** (`openAgain`), as after a switch of the branch, does the same.
 * - **An open dialog** keeps the focus until it is gone.
 * - **The place on the page** is its top when it opens, except after "Back".
 */
export function focusNewPage(): void {
  const document = inject(DOCUMENT);
  const injector = inject(Injector);
  const router = inject(Router);

  /** Of the page that is open. Null until the first one is. */
  let path: string | null = null;
  let isOpenedAgain = false;
  let titleBefore: { element: Element; text: string } | null = null;
  let opening: Opening | null = null;

  const titleNow = () => {
    const element = document.querySelector<HTMLElement>(TITLE);
    const text = element?.textContent.trim();
    return element && text ? { element, text } : null;
  };
  const isSameTitle = () => {
    const now = titleNow();
    return now?.element === titleBefore?.element && now?.text === titleBefore?.text;
  };

  const settle = () => {
    const title = titleNow()?.element;
    const active = document.activeElement;
    if (!opening || !title || active === title) return;
    if (active?.closest(OVERLAY)) return;
    if (active && active !== document.body && opening.keeps(active)) return;
    title.focus({ preventScroll: opening.isBack });
  };
  // What a page reads comes long after the navigation, and a dialog goes away without one.
  const observer = new MutationObserver(settle);
  const stop = () => {
    opening = null;
    observer.disconnect();
  };

  function start(next: Opening): void {
    stop();
    const mine = (opening = next);
    // After the page is drawn, and what it does itself then.
    afterNextRender(
      () => {
        if (opening !== mine) return;
        observer.observe(document.body, { childList: true, characterData: true, subtree: true });
        queueMicrotask(settle);
      },
      { injector },
    );
  }

  // While Tab goes on from the title nothing has the focus for a moment, and the title must not take it back.
  const tab = fromEvent<KeyboardEvent>(document, 'keydown').pipe(
    filter(({ key }) => key === 'Tab'),
  );
  merge(fromEvent(document, 'focusin'), fromEvent(document, 'pointerdown'), tab)
    .pipe(takeUntilDestroyed())
    .subscribe(({ target, type }) => {
      const ours = type === 'keydown' ? OVERLAY : `${TITLE}, ${OVERLAY}`;
      if (!(target instanceof Element && target.closest(ours))) stop();
    });

  const events = router.events.pipe(takeUntilDestroyed());
  events.pipe(filter((event) => event instanceof NavigationStart)).subscribe(() => {
    titleBefore = titleNow();
  });
  events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => {
    const navigation = router.currentNavigation();
    const { replaceUrl, skipLocationChange } = navigation?.extras ?? {};
    const before = path;
    const now = router.url.split(/[?#]/)[0];
    // `openAgain` only passes through this page.
    if (skipLocationChange && now === UNAVAILABLE_PATH) {
      isOpenedAgain = true;
      return;
    }
    path = now;
    const isAgain = isOpenedAgain && now === before;
    isOpenedAgain = false;
    if (before === null || (now === before && !isAgain)) return;
    if (isAgain) return start({ keeps: () => true });
    // The router says `replaceUrl` of "Back" as well.
    const isBack = navigation?.trigger === 'popstate';
    if (replaceUrl && !isBack) return start({ keeps: (active) => !!active.closest('main') });
    // The router leaves the page where the one before was scrolled to. A title that is still there says that it is the same one.
    if (!isBack && !titleBefore?.element.isConnected) document.documentElement.scrollTop = 0;
    start({ keeps: isSameTitle, isBack });
  });
  inject(DestroyRef).onDestroy(stop);
}
