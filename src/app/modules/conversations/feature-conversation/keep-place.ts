import { ElementRef, Injector, afterNextRender, inject } from '@angular/core';

/** The end of the messages may be this far below the edge of the screen and still count as in sight. */
const TOLERANCE_PX = 8;

export const isBelowScreen = (element: HTMLElement): boolean =>
  element.getBoundingClientRect().top >= window.innerHeight;

/**
 * Changes the page around what the person looks at, which stays where it is on the screen: the message they edit; what
 * follows the messages, for someone at their end; otherwise the first message in sight. Browsers do this only in part,
 * and some not at all. Call in an injection context.
 */
export function placeKeeper(
  messages: () => readonly HTMLElement[],
  /** What follows the messages. */
  end: () => HTMLElement | undefined,
): (change: () => void, then?: () => void) => void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);

  function anchor(): HTMLElement | undefined {
    const items = messages();
    const active = document.activeElement;
    const edited =
      active instanceof HTMLTextAreaElement && items.find((item) => item.contains(active));
    if (edited && !isBelowScreen(edited) && edited.getBoundingClientRect().bottom > 0) {
      return edited;
    }
    const last = items[items.length - 1];
    if (!last || last.getBoundingClientRect().bottom <= window.innerHeight + TOLERANCE_PX) {
      return end();
    }
    return items.find((item) => item.getBoundingClientRect().bottom > 0);
  }

  return (change, then) => {
    const kept = anchor();
    const before = kept?.getBoundingClientRect().top ?? 0;
    // What the browser does itself would come on top of this.
    host.style.setProperty('overflow-anchor', 'none');
    change();
    afterNextRender(
      () => {
        const moved = kept?.isConnected ? kept.getBoundingClientRect().top - before : 0;
        if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
        then?.();
        requestAnimationFrame(() => host.style.removeProperty('overflow-anchor'));
      },
      { injector },
    );
  };
}
