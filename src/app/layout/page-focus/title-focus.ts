import { DOCUMENT, DestroyRef, Injector, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';

/** Of `app-page-header`, or of a page outside the shell. It has `tabindex="-1"`. */
const TITLE = 'main h1';
/** Of the dialogs and the menus, which stand over the page. */
const OVERLAY = '.cdk-overlay-container';
const SCROLL_KEYS = ['PageDown', 'PageUp', 'End', 'Home', ' ', 'ArrowDown', 'ArrowUp'];

/** Whether what has the focus can keep it. What is gone, or gets hidden, never does. */
type Keeps = (active: Element) => boolean;

/** What the title waits for. */
interface Waiting {
  keeps: Keeps;
  /** Whether the page stays where it is scrolled to. */
  staysInPlace: boolean;
  /** For somebody who is on a part of the page: the title gets the focus once that is gone, and when it is another one then. */
  from?: { part: Element; title: Element | undefined };
}

/**
 * Holds the focus for the title of the page, which can come long after the page does. Call it in an injection context.
 *
 * - **`giveIt`** gives it to the title of a page that opened, and to one that takes its place, until somebody puts the focus
 *   elsewhere, goes on with Tab or presses on the page. An open dialog keeps it until it is gone.
 * - **Somebody who is on a part of the page** keeps it there. When that part goes away together with the title, or on a page that
 *   had none, as with "Try again", the title that then comes gets it.
 * - **`pass`** lets it give nothing while the app passes through a page, until it is at the next one.
 * - **Somebody who has scrolled** meanwhile stays at that place of the page.
 */
export function titleFocus() {
  const document = inject(DOCUMENT);
  const injector = inject(Injector);
  let waiting: Waiting | null = null;
  /** A page that opens is drawn first, and can put the focus somewhere itself then. */
  let isDrawing = false;
  /** A page that is only passed through shows its title too. */
  let isPassing = false;

  const shown = () => {
    const element = document.querySelector<HTMLElement>(TITLE);
    const text = element?.textContent.trim();
    return element && text ? { element, text } : null;
  };

  const settle = () => {
    const title = shown()?.element;
    const active = document.activeElement;
    if (!waiting || isDrawing || isPassing || !title || active === title) return;
    const { keeps, staysInPlace, from } = waiting;
    if (from && (from.part.isConnected || from.title === title)) return;
    if (active?.closest(OVERLAY)) return;
    if (active && active !== document.body && keeps(active)) return;
    title.focus({ preventScroll: staysInPlace });
  };
  // What a page reads comes long after the navigation, and a dialog goes away without one.
  const observer = new MutationObserver(settle);
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  inject(DestroyRef).onDestroy(() => observer.disconnect());

  const on = <T extends Event>(type: string, act: (event: T, target: Element | null) => void) =>
    fromEvent<T>(document, type)
      .pipe(takeUntilDestroyed())
      .subscribe((event) => act(event, event.target instanceof Element ? event.target : null));
  const isOurs = (target: Element | null) => !!target?.closest(`${TITLE}, ${OVERLAY}`);

  on('focusin', (_, target) => {
    if (isOurs(target)) return;
    waiting = target?.closest('main')
      ? {
          keeps: () => true,
          staysInPlace: false,
          from: { part: target, title: shown()?.element },
        }
      : null;
  });
  on('pointerdown', (_, target) => {
    // Who presses on the part that has the focus is still there.
    if (!isOurs(target) && !waiting?.from?.part.contains(target)) waiting = null;
  });
  on<KeyboardEvent>('keydown', ({ key }, target) => {
    if (waiting && SCROLL_KEYS.includes(key)) waiting.staysInPlace = true;
    // While Tab goes on from the title nothing has the focus for a moment, and the title must not take it back.
    if (key === 'Tab' && !waiting?.from && !target?.closest(OVERLAY)) waiting = null;
  });
  on('wheel', () => {
    if (waiting) waiting.staysInPlace = true;
  });

  return {
    shown,
    pass(passes: boolean): void {
      isPassing = passes;
    },
    giveIt(keeps: Keeps, { staysInPlace = false } = {}): void {
      waiting = { keeps, staysInPlace };
      isDrawing = true;
      afterNextRender(
        () => {
          isDrawing = false;
          queueMicrotask(settle);
        },
        { injector },
      );
    },
  };
}
