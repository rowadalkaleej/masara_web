import { FocusMonitor } from '@angular/cdk/a11y';
import { DOCUMENT, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';

/** What they give it to beside fields, which get it everywhere. */
const PRESSED = ':is(button, a[href], [type=checkbox], [type=radio])';

/**
 * Gives the focus to what somebody presses with a mouse or a finger, as all browsers but Safari do by themselves. Without it a
 * dialog cannot give the focus back to the button that opened it, and a button that waits has none to keep. Call it once, in the
 * constructor of the root component, before anything else that listens for a click.
 */
export function focusPressed(): void {
  const document = inject(DOCUMENT);
  const monitor = inject(FocusMonitor);
  fromEvent(document, 'click', { capture: true })
    .pipe(takeUntilDestroyed())
    .subscribe(({ target }) => {
      const pressed = target instanceof Element ? target.closest<HTMLElement>(PRESSED) : null;
      if (!pressed || pressed.contains(document.activeElement)) return;
      // As with a mouse, so that Material draws no mark of the keyboard.
      monitor.focusVia(pressed, 'mouse', { preventScroll: true });
    });
}
