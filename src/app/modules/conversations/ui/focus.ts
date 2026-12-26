import { DestroyRef, ElementRef, Injector, afterNextRender, inject } from '@angular/core';

/**
 * Moves focus inside the calling component once the next render is done, for when the control that had it goes away.
 * Someone who has moved on to another part of the page keeps their place. Does nothing once the component is gone.
 */
export function focusMover(): (
  find: (host: HTMLElement) => HTMLElement | null | undefined,
  options?: FocusOptions,
) => void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  const destroyRef = inject(DestroyRef);
  return (find, options) => {
    if (destroyRef.destroyed) return;
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (!active || active === document.body || host.contains(active)) {
          find(host)?.focus(options);
        }
      },
      { injector },
    );
  };
}

/** Whether the focus is still on this control, or on nothing, as when the control was disabled or went away. */
export function isFocusLeftBy(control: HTMLElement | null): boolean {
  const active = document.activeElement;
  return !active || active === document.body || active === control;
}

/** For `focusMover`: back to a control that lost the focus while it was disabled, unless they moved on meanwhile. */
export function returnTo(selector: string): (host: HTMLElement) => HTMLElement | null {
  return (host) => {
    const control = host.querySelector<HTMLElement>(selector);
    return isFocusLeftBy(control) ? control : null;
  };
}
