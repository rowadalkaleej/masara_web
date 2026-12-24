import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** Whether the tab is the one shown in its window. Call in an injection context. */
export function pageVisible(): Signal<boolean> {
  const visible = signal(document.visibilityState === 'visible');
  const update = () => visible.set(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', update);
  inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', update));
  return visible.asReadonly();
}
