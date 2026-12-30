import { inject } from '@angular/core';
import { BranchContextService } from '@core';
import { DefinitionApis, DefinitionSummary } from '@shared';
import { Observable, catchError, map, of } from 'rxjs';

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

/** The same, with no names when they cannot be read. */
export function definitionNames(
  apis: DefinitionApis,
  type: string,
): Observable<Map<string, DefinitionSummary>> {
  return readDefinitionNames(apis, type).pipe(
    catchError(() => of(new Map<string, DefinitionSummary>())),
  );
}

/** The active branch id; branch screens need one. */
export function activeBranchId(): () => string | null {
  const context = inject(BranchContextService);
  return () => context.activeBranchId();
}
