import { Binding, DestroyRef, Type, ViewContainerRef, inject } from '@angular/core';
import { loadTexts } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

/**
 * Puts a part of the IEP module on the home page, once its code and its texts have loaded: only some users need them, and the rest of the
 * page does not wait. Rejects when they cannot be loaded. Call it in an injection context, for what it returns.
 */
export function iepPart() {
  const destroyRef = inject(DestroyRef);
  const transloco = inject(TranslocoService);
  return async (
    place: ViewContainerRef,
    load: () => Promise<Type<unknown>>,
    bindings: Binding[],
  ): Promise<void> => {
    const [part] = await Promise.all([load(), firstValueFrom(loadTexts(transloco, 'iep'))]);
    if (!destroyRef.destroyed) place.createComponent(part, { bindings });
  };
}
