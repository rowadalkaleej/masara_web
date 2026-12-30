import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, inBranch, silentErrors, toParams } from '@core';
import { Observable } from 'rxjs';
import { AuditPage } from '../ui/audit-table/audit-table';
import {
  DefinitionDetails,
  DefinitionInput,
  DefinitionListQuery,
  DefinitionPage,
  DefinitionRevision,
  DefinitionSummary,
  LookupQuery,
  UsageCount,
} from './definition.models';
import { DefinitionTypes } from './definition-types';

/**
 * The audit entity name of a definition type. Education's stages, grades, subjects and programs have their own
 * tables (and entity names); Catalog's definitions are rows of one generic table.
 */
const EDUCATION_ENTITIES: Readonly<Record<string, string>> = {
  'education.stage': 'Stage',
  'education.grade': 'Grade',
  'education.subject': 'Subject',
  'education.program': 'Program',
};

/** The audit entity of a definition that has no table of its own. */
export const GENERIC_ENTITY = 'ReferenceDefinition';

export function auditEntityOf(type: string): string {
  return EDUCATION_ENTITIES[type] ?? GENERIC_ENTITY;
}

/** HTTP for one definition type: the common resource shape every definition type shares. */
export class DefinitionApi {
  constructor(
    private readonly http: HttpClient,
    private readonly root: string,
    readonly type: string,
    private readonly path: string,
  ) {}

  private get base(): string {
    return `${this.root}${this.path}`;
  }

  /** @param branchId As in `lookup`. */
  list(query: DefinitionListQuery, branchId?: string): Observable<DefinitionPage> {
    return this.http.get<DefinitionPage>(this.base, {
      params: toParams(query),
      context: inBranch(branchId),
    });
  }

  /**
   * @param isSilent Raises no message: for the names of a history.
   * @param branchId Where the permission to read them is asked for, when that is not the active branch. The entries are those of the organization.
   */
  lookup(
    query: LookupQuery = {},
    isSilent = false,
    branchId?: string,
  ): Observable<DefinitionSummary[]> {
    const { ids, ...rest } = query;
    return this.http.get<DefinitionSummary[]>(`${this.base}/lookup`, {
      params: toParams({ ...rest, ids: ids?.length ? ids.join(',') : null }),
      context: inBranch(branchId, isSilent ? silentErrors() : undefined),
    });
  }

  get(id: string): Observable<DefinitionDetails> {
    return this.http.get<DefinitionDetails>(`${this.base}/${id}`);
  }

  create(input: DefinitionInput): Observable<DefinitionDetails> {
    return this.http.post<DefinitionDetails>(this.base, input);
  }

  update(id: string, input: DefinitionInput, version: number): Observable<DefinitionDetails> {
    return this.http.put<DefinitionDetails>(`${this.base}/${id}`, input, {
      headers: { 'If-Match': `"${version}"` },
    });
  }

  setActive(id: string, active: boolean): Observable<DefinitionDetails> {
    return this.http.post<DefinitionDetails>(
      `${this.base}/${id}/${active ? 'activate' : 'deactivate'}`,
      null,
    );
  }

  review(id: string): Observable<DefinitionDetails> {
    return this.http.post<DefinitionDetails>(`${this.base}/${id}/review`, null);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  usage(id: string): Observable<UsageCount[]> {
    return this.http.get<UsageCount[]>(`${this.base}/${id}/usage`);
  }

  order(parentId: string | null, ids: readonly string[]): Observable<void> {
    return this.http.put<void>(`${this.base}/order`, { parentId, ids });
  }

  revisions(id: string): Observable<DefinitionRevision[]> {
    return this.http.get<DefinitionRevision[]>(`${this.base}/${id}/revisions`);
  }

  revision(id: string, revision: number): Observable<DefinitionRevision> {
    return this.http.get<DefinitionRevision>(`${this.base}/${id}/revisions/${revision}`);
  }

  /** Raises no message of its own, as `AuditTable` says it. */
  history(id: string, page: number, pageSize: number): Observable<AuditPage> {
    const entity = auditEntityOf(this.type);
    // A generic definition is read by its id alone, so that what its module keeps about it in another table
    // (its place in the standard set) is part of its history.
    const source = entity === GENERIC_ENTITY ? { module: this.type.split('.')[0] } : { entity };
    return this.http.get<AuditPage>(`${this.root}/audit`, {
      params: toParams({ ...source, entityId: id, page, pageSize }),
      context: silentErrors(),
    });
  }
}

/** Hands out a `DefinitionApi` per registered type. */
@Injectable({ providedIn: 'root' })
export class DefinitionApis {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly types = inject(DefinitionTypes);
  private readonly cache = new Map<string, DefinitionApi>();

  /** Definitions of any type of a module, for the names of a history. For a module whose API has this lookup. */
  lookupIn(module: string, ids: readonly string[]): Observable<DefinitionSummary[]> {
    return this.http.get<DefinitionSummary[]>(`${this.root}/${module}/definitions/lookup`, {
      params: toParams({ ids: ids.join(',') }),
      context: silentErrors(),
    });
  }

  for(type: string): DefinitionApi {
    let api = this.cache.get(type);
    if (!api) {
      api = new DefinitionApi(this.http, this.root, type, this.types.get(type).api);
      this.cache.set(type, api);
    }
    return api;
  }
}
