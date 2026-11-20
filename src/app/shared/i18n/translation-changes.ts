import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { asapScheduler, filter, map, merge, observeOn, startWith } from 'rxjs';

/**
 * A signal that changes when the language changes or a translation file (a module's scope) finishes
 * loading. Read it in a `computed` that calls `translate()`, such as table headers, so they are not built
 * from keys before the module's translations have arrived. Call in an injection context.
 */
export function translationChanges(): Signal<string> {
  const transloco = inject(TranslocoService);
  return toSignal(
    merge(
      transloco.langChanges$,
      transloco.events$.pipe(
        filter((e) => e.type === 'translationLoadSuccess'),
        map(() => transloco.getActiveLang()),
      ),
    ).pipe(
      // A pipe can finish loading a scope while a template renders; notify just after, never during.
      observeOn(asapScheduler),
      // A new string each time, so a reload of the same language still notifies.
      map((lang) => `${lang}:${Date.now()}:${Math.random()}`),
      startWith(`${transloco.getActiveLang()}:start`),
    ),
    { requireSync: true },
  );
}
