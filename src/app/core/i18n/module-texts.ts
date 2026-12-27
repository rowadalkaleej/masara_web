import { inject } from '@angular/core';
import { Route } from '@angular/router';
import { TranslocoService, provideTranslocoScope } from '@jsverse/transloco';
import { Observable, catchError, defaultIfEmpty, forkJoin, of } from 'rxjs';

/**
 * Loads the texts of a module (`public/i18n/<scope>`) in the current language, once. Until they are there the
 * `transloco` pipe answers with nothing, which leaves titles empty and buttons without a name.
 *
 * It gives one value also when they cannot be loaded, so that whoever waits goes on without them. Transloco then ends
 * with an error or with no value at all, and the router gives up a page whose resolver has no value.
 */
export function loadTexts(transloco: TranslocoService, scope: string): Observable<unknown> {
  return transloco.load(`${scope}/${transloco.getActiveLang()}`).pipe(
    catchError(() => of(null)),
    defaultIfEmpty(null),
  );
}

/**
 * For the route above the pages of a module: gives them its texts, and opens none before the texts are there. A module that
 * shows a screen of another module names that one's texts too, after its own.
 */
export function moduleTexts(...scopes: string[]): Pick<Route, 'providers' | 'resolve'> {
  return {
    providers: [provideTranslocoScope(...scopes)],
    resolve: {
      texts: () => {
        const transloco = inject(TranslocoService);
        return forkJoin(scopes.map((scope) => loadTexts(transloco, scope)));
      },
    },
  };
}
