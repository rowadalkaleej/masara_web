import { DOCUMENT, ElementRef, afterRenderEffect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, merge } from 'rxjs';

/** The class of the button that removes a row. */
const REMOVE = '.remove';

/**
 * Keeps the focus in a list when a row is gone once it was removed and the list is read again. Whoever had it on the button that removed
 * the row (class `remove`) gets it on that of the next row, else on the first of `others` that is there. Somebody who went elsewhere
 * meanwhile is left alone. Call it in the constructor of the component around the list.
 *
 * @param list Reads the signal of the rows.
 * @param others Selectors in the component, such as the button to add a row and the title, which needs `tabindex="-1"`.
 */
export function focusAfterRemoval(list: () => unknown, others: readonly string[]): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  /** The button that had the focus last, with those after it. Null once somebody is elsewhere. */
  let last: { button: HTMLElement; next: HTMLElement[] } | null = null;

  const withNext = (button: HTMLElement) => {
    const all = [...host.querySelectorAll<HTMLElement>(REMOVE)];
    return { button, next: all.slice(all.indexOf(button) + 1) };
  };
  // Not every browser gives the focus to what is pressed.
  merge(fromEvent(document, 'focusin'), fromEvent(document, 'click', { capture: true }))
    .pipe(takeUntilDestroyed())
    .subscribe(({ target }) => {
      // The question before a removal stands over the page.
      if (!(target instanceof Element) || target.closest('.cdk-overlay-container')) return;
      const button = target.closest<HTMLElement>(REMOVE);
      last = button && host.contains(button) ? withNext(button) : null;
    });

  afterRenderEffect(() => {
    list();
    if (!last) return;
    if (last.button.isConnected) {
      last = withNext(last.button);
      return;
    }
    const { next } = last;
    last = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target =
      next.find((button) => button.isConnected) ??
      others.map((other) => host.querySelector<HTMLElement>(other)).find((found) => found);
    target?.focus();
  });
}
