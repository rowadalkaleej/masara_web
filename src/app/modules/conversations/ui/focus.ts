import { ElementRef, Injector, afterNextRender, inject } from '@angular/core';

/**
 * Moves focus inside the calling component once the next render is done, for when the control that had it goes away.
 * Someone who has moved on to another part of the page keeps their place.
 */
export function focusMover(): (
  find: (host: HTMLElement) => HTMLElement | null | undefined,
  options?: FocusOptions,
) => void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  return (find, options) =>
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (!active || active === document.body || host.contains(active)) {
          find(host)?.focus(options);
        }
      },
      { injector },
    );
}
