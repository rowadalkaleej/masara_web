import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { APP_CONFIG, ApiError, BranchContextService, silentErrors } from '@core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { idBatches } from '../../data/id-batches';
import { DefinitionApis } from '../../definitions/definition.api';

/** What an id or a code stands for: its names, or the key of its name. */
export type RecordName = { nameAr: string; nameEn: string } | { labelKey: string };

export type RecordNames = ReadonlyMap<string, RecordName | null>;

/**
 * Looks up the names behind these ids. Null says that the record is gone. An id that the answer leaves out has a name
 * that this person cannot read here.
 */
export type NameSource = (ids: readonly string[]) => Observable<RecordNames>;

/** Where the names behind the ids of a history come from, by its column. */
export type AuditReferences = Readonly<Record<string, NameSource>>;

/** Names from a whole list. One that is not in it is gone. */
export function namesOfList(
  list: () => Observable<readonly ({ id: string } & RecordName)[]>,
): NameSource {
  return (ids) => list().pipe(map((all) => named(ids, all)));
}

/**
 * Names that the API looks up by ids, as many at once as it takes. One that the answer leaves out is gone, unless the API
 * also `leavesOutHidden` what this person may not see.
 */
export function namesByIds(
  ask: (ids: readonly string[]) => Observable<readonly ({ id: string } & RecordName)[]>,
  { leavesOutHidden = false } = {},
): NameSource {
  return (ids) =>
    forkJoin(idBatches(ids).map(ask)).pipe(
      map((found) => named(ids, found.flat())),
      map((found) => (leavesOutHidden ? withoutGone(found) : found)),
    );
}

/** Names that are read one by one. */
export function namesOneByOne(read: (id: string) => Observable<RecordName>): NameSource {
  return (ids) =>
    forkJoin(
      ids.map((id) =>
        read(id).pipe(
          map((name): [string, RecordName | null][] => [[id, name]]),
          catchError((error: ApiError) =>
            of<[string, RecordName | null][]>(error.status === 404 ? [[id, null]] : []),
          ),
        ),
      ),
    ).pipe(map((found) => new Map(found.flat())));
}

/** Names of the definitions of one type. Call in an injection context. */
export function namesOfType(type: string): NameSource {
  const api = inject(DefinitionApis).for(type);
  return namesByIds((ids) => api.lookup({ ids }, true));
}

/** Names of definitions of any type of a module whose API looks them up at once. Call in an injection context. */
export function namesOfAnyType(module: string): NameSource {
  const apis = inject(DefinitionApis);
  return namesByIds((ids) => apis.lookupIn(module, ids));
}

/**
 * Names of branches: those the person works in, and others as far as they may see them. A branch is never deleted, so when the API does not
 * find one, this person may not see it, and it is not gone. Call in an injection context.
 */
export function namesOfBranches(): NameSource {
  const http = inject(HttpClient);
  const root = `${inject(APP_CONFIG).apiBaseUrl}/v1/organization/branches`;
  const context = inject(BranchContextService);
  const names = namesOneByOne((id) => {
    const own = context.branches().find((b) => b.id === id);
    return own
      ? of(own)
      : http.get<{ nameAr: string; nameEn: string }>(`${root}/${id}`, { context: silentErrors() });
  });
  return (ids) => names(ids).pipe(map(withoutGone));
}

/**
 * Names of users. The API says which accounts were erased. About one that this person may not see it says nothing, and
 * neither does this. Call in an injection context.
 */
export function namesOfUsers(): NameSource {
  const http = inject(HttpClient);
  const url = `${inject(APP_CONFIG).apiBaseUrl}/v1/identity/users/names`;
  return (ids) =>
    forkJoin(
      idBatches(ids).map((batch) =>
        http.get<UserNames>(url, { params: { ids: batch }, context: silentErrors() }),
      ),
    ).pipe(
      map(
        (answers) =>
          new Map<string, RecordName | null>(
            answers.flatMap(({ names, gone }) => [
              ...names.map((u): [string, RecordName] => [
                u.id,
                { nameAr: u.fullName, nameEn: u.fullNameEn || u.fullName },
              ]),
              ...gone.map((id): [string, null] => [id, null]),
            ]),
          ),
      ),
    );
}

interface UserNames {
  names: { id: string; fullName: string; fullNameEn: string | null }[];
  gone: string[];
}

/** For an answer in which a missing name does not say that the record is gone. */
function withoutGone(found: RecordNames): RecordNames {
  return new Map([...found].filter(([, name]) => name !== null));
}

function named(ids: readonly string[], all: readonly ({ id: string } & RecordName)[]): RecordNames {
  const byId = new Map(all.map((one) => [one.id, one]));
  return new Map(ids.map((id) => [id, byId.get(id) ?? null]));
}
