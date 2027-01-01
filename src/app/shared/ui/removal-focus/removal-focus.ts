import { DOCUMENT, ElementRef, afterRenderEffect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, merge } from 'rxjs';

/** On the button that removes a row, or that goes away once it is used. */
const REMOVE = '[data-removes]';
/** Where the focus goes when there is no next row, in this order. */
const OTHERS = ['add', 'title'];
/** A component that is a field, such as `app-date-field`, has its input inside. In a grid the first cells can be locked. */
const TAKES_FOCUS = ':is(button, input, [tabindex]):not(:disabled)';

/**
 * Keeps the focus when the button that had it goes away with what was done: a row that was removed, or an action that can
 * be used once. Whoever had it there gets it on the button of the next row, else on the button that adds one or took its
 * place, else on the title, else on the title of the page. Somebody who went elsewhere meanwhile is left alone. Call it in
 * the constructor of the component around it, and mark in its template:
 * - `data-removes`: the button of each row that removes it, or that opens the menu or the dialog that does so, or a form
 *   that closes. One that can be drawn again elsewhere, as in another part of the list, has an `id` to be found by;
 * - `data-after-removal="add"`: the button that adds a row, or what takes the place of the one that goes;
 * - `data-after-removal="title"`: the title, with `tabindex="-1"`.
 *
 * A component with several lists names each: `data-removes="schools"`, and `data-removal-list="schools"` beside
 * `data-after-removal`.
 *
 * @param list Reads the signal of the rows, or of what decides which buttons there are.
 */
export function focusAfterRemoval(list: () => unknown): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  /** The one that had the focus last, with those after it in its list. Null once somebody is elsewhere. */
  let last: { button: HTMLElement; name: string; next: HTMLElement[] } | null = null;

  const withNext = (button: HTMLElement) => {
    const name = button.dataset['removes']!;
    const all = [...host.querySelectorAll<HTMLElement>(REMOVE)].filter(
      ({ dataset }) => dataset['removes'] === name,
    );
    return { button, name, next: all.slice(all.indexOf(button) + 1) };
  };
  /** The same button, or the one drawn for its row in another place. */
  const standing = (button: HTMLElement) =>
    button.isConnected || !button.id
      ? button
      : host.querySelector<HTMLElement>(`${REMOVE}[id="${button.id}"]`);
  /** What stands there now for this list, else the title of the page. */
  const others = (name: string) => [
    ...OTHERS.flatMap((other) => [
      ...host.querySelectorAll<HTMLElement>(`[data-after-removal="${other}"]`),
    ])
      .filter(({ dataset }) => (dataset['removalList'] ?? '') === name)
      .map((found) =>
        found.matches(TAKES_FOCUS) ? found : found.querySelector<HTMLElement>(TAKES_FOCUS),
      ),
    document.querySelector<HTMLElement>('app-page-header h1'),
  ];
  // Not every browser gives the focus to what is pressed.
  merge(fromEvent(document, 'focusin'), fromEvent(document, 'click', { capture: true }))
    .pipe(takeUntilDestroyed())
    .subscribe(({ target }) => {
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLElement>(REMOVE);
      if (button && host.contains(button)) last = withNext(button);
      // The question before a removal stands over the page.
      else if (host.contains(target) || !target.closest('.cdk-overlay-container')) last = null;
    });

  afterRenderEffect(() => {
    list();
    if (!last) return;
    if (last.button.isConnected) {
      last = withNext(last.button);
      return;
    }
    const { button, name, next } = last;
    last = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target = [...[button, ...next].map(standing), ...others(name)].find(
      (found) => found?.isConnected && !found.matches(':disabled'),
    );
    target?.focus();
  });
}
