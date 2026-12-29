import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { APP_CONFIG, ApiError, BranchContextService, silentErrors } from '@core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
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

/** Keeps a lookup's address well under the length a server accepts. */
const IDS_PER_REQUEST = 100;

/** Names from a list. One that is not in it is gone, unless the list leaves out what is `inactive`. */
export function namesOfList(
  list: () => Observable<readonly ({ id: string } & RecordName)[]>,
  { leavesOutInactive = false } = {},
): NameSource {
  return (ids) =>
    list().pipe(
      map((all) => named(ids, all)),
      map((found) => (leavesOutInactive ? withoutGone(found) : found)),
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
  return lookup((ids) => api.lookup({ ids }));
}

/** Names of definitions of any type of a module whose API looks them up at once. Call in an injection context. */
export function namesOfAnyType(module: string): NameSource {
  const apis = inject(DefinitionApis);
  return lookup((ids) => apis.lookupIn(module, ids));
}

function lookup(
  ask: (ids: readonly string[]) => Observable<readonly ({ id: string } & RecordName)[]>,
): NameSource {
  return (ids) =>
    forkJoin(
      Array.from({ length: Math.ceil(ids.length / IDS_PER_REQUEST) }, (_, i) =>
        ask(ids.slice(i * IDS_PER_REQUEST, (i + 1) * IDS_PER_REQUEST)),
      ),
    ).pipe(map((found) => named(ids, found.flat())));
}

/** Names of branches: those the person works in, and others as far as they may see them. Call in an injection context. */
export function namesOfBranches(): NameSource {
  const http = inject(HttpClient);
  const root = `${inject(APP_CONFIG).apiBaseUrl}/v1/organization/branches`;
  const context = inject(BranchContextService);
  return namesOneByOne((id) => {
    const own = context.branches().find((b) => b.id === id);
    return own
      ? of(own)
      : http.get<{ nameAr: string; nameEn: string }>(`${root}/${id}`, { context: silentErrors() });
  });
}

/**
 * Names of users. The API answers alike for an account that is gone and for one this person may not see, so neither is
 * said to be gone. Call in an injection context.
 */
export function namesOfUsers(): NameSource {
  const http = inject(HttpClient);
  const root = `${inject(APP_CONFIG).apiBaseUrl}/v1/identity/users`;
  const read = namesOneByOne((id) =>
    http
      .get<{ fullName: string; fullNameEn?: string | null }>(`${root}/${id}`, {
        context: silentErrors(),
      })
      .pipe(map((u) => ({ nameAr: u.fullName, nameEn: u.fullNameEn || u.fullName }))),
  );
  return (ids) => read(ids).pipe(map(withoutGone));
}

/** For an answer in which a missing name does not say that the record is gone. */
function withoutGone(found: RecordNames): RecordNames {
  return new Map([...found].filter(([, name]) => name !== null));
}

function named(ids: readonly string[], all: readonly ({ id: string } & RecordName)[]): RecordNames {
  const byId = new Map(all.map((one) => [one.id, one]));
  return new Map(ids.map((id) => [id, byId.get(id) ?? null]));
}
