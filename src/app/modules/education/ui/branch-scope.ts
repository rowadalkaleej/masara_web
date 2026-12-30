import { Signal, computed, inject } from '@angular/core';
import { AuthService, BranchContextService, LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionSummary,
  Loaded,
  LoadedView,
  localName,
  translationChanges,
} from '@shared';
import { Observable, map } from 'rxjs';

/** Names of definitions by id, for list cells (types, programs, grades). */
export function readDefinitionNames(
  apis: DefinitionApis,
  type: string,
): Observable<Map<string, DefinitionSummary>> {
  return apis
    .for(type)
    .lookup({ includeInactive: true, limit: 500 })
    .pipe(map((rows) => new Map(rows.map((r) => [r.id, r]))));
}

/** The names that a page reads once for its cells, by id. */
export type Names = LoadedView<ReadonlyMap<string, { nameAr: string; nameEn: string }>>;

/**
 * Writes the name behind an id. "—" says that nothing is recorded, so a name that could not be read says that, and one that loads is "…". The
 * lists stop at a number of entries, so an id that is not among them has a name that is not known here. Call it in an injection context.
 */
export function injectNameOf(): (names: Names, id: string | null) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  const translations = translationChanges();
  return (names, id) => {
    // For a `computed` that calls this: the texts of a language can come after the switch to it.
    translations();
    const code = language.code();
    if (!id) return '—';
    const found = names.value()?.get(id);
    if (found) return localName(code, found.nameAr, found.nameEn);
    return names.loading() ? '…' : transloco.translate<string>('audit.nameUnavailable');
  };
}

/**
 * Reads something for who holds this permission in the active branch. Nobody else asks, because the API would refuse them: a name of it "is not
 * available" then, and there is nothing to try again. Call it in an injection context.
 */
export function readIfAllowed<T>(permission: string, read: () => Observable<T>): Loaded<T> {
  const auth = inject(AuthService);
  const isAllowed = computed(() => auth.hasPermission(permission));
  return Loaded.following(() => (isAllowed() ? read() : null));
}

/** What a page reads beside its content, such as the names for its cells: one notice says that some of it failed, and reads that again. */
export interface Parts {
  readonly failed: Signal<boolean>;
  reload(): void;
}

export function partsOf(...parts: readonly LoadedView<unknown>[]): Parts {
  return {
    failed: computed(() => parts.some((part) => part.failed())),
    reload: () => {
      for (const part of parts) if (part.failed()) part.reload();
    },
  };
}

/** A group is called by its code and its name. */
export function groupNames(
  groups: readonly { id: string; code: string; nameAr: string; nameEn: string }[],
): Map<string, { nameAr: string; nameEn: string }> {
  return new Map(
    groups.map(({ id, code, nameAr, nameEn }) => [
      id,
      { nameAr: `${code} · ${nameAr}`, nameEn: `${code} · ${nameEn}` },
    ]),
  );
}

/** The active branch id; branch screens need one. */
export function activeBranchId(): () => string | null {
  const context = inject(BranchContextService);
  return () => context.activeBranchId();
}
