import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { MatrixBranchColumn, MatrixSelection, SelectionStatus } from '@shared/definitions-ui';
import { Observable } from 'rxjs';

export type ServiceKind =
  | 'AssessmentType'
  | 'PlanType'
  | 'InterventionType'
  | 'Specialization'
  | 'AssistiveToolCategory'
  | 'AssistiveTool';

export interface ServiceMatrix {
  kind: ServiceKind;
  branches: MatrixBranchColumn[];
  cells: MatrixSelection[];
}

export interface BranchServiceInput {
  kind: ServiceKind;
  definitionId: string;
  status: SelectionStatus;
  unavailableUntil?: string | null;
  noteAr?: string | null;
  noteEn?: string | null;
}

/** What the ratings `from` to `to` mean. */
export interface RatingMeaning {
  id: string;
  from: number;
  to: number;
  nameAr: string;
  nameEn: string;
  isReviewed: boolean;
  version: number;
}

export interface RatingScale {
  lowest: number;
  highest: number;
  meanings: RatingMeaning[];
}

/** An entry of the standard set, as its page lists it. */
export interface StandardEntry {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  parentId: string | null;
  isActive: boolean;
  isEffectivelyActive: boolean;
  isReviewed: boolean;
  attributes: Record<string, unknown>;
}

/** The marked entries of one entry kind. Every kind that can be marked is returned, the empty ones included. */
export interface StandardSetKind {
  type: string;
  segment: string;
  entries: StandardEntry[];
}

/** Catalog HTTP beyond the definition types: branch services (FR-SEC-150…153), rating scale, standard set. */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/catalog`;

  servicesMatrix(kind: ServiceKind): Observable<ServiceMatrix> {
    return this.http.get<ServiceMatrix>(`${this.base}/branch-services/matrix`, {
      params: { kind },
    });
  }

  setService(branchId: string, input: BranchServiceInput): Observable<unknown> {
    return this.http.put(`${this.base}/branches/${branchId}/services`, input);
  }

  /** The 0 to 10 scale with its meanings, which are edited as definitions of type `catalog.rating_meaning`. */
  ratingScale(): Observable<RatingScale> {
    return this.http.get<RatingScale>(`${this.base}/rating-scale`);
  }

  standardSet(): Observable<{ kinds: StandardSetKind[] }> {
    return this.http.get<{ kinds: StandardSetKind[] }>(`${this.base}/standard-set`);
  }

  addToStandardSet(entryId: string): Observable<unknown> {
    return this.http.put(`${this.base}/standard-set/${entryId}`, null);
  }

  removeFromStandardSet(entryId: string): Observable<unknown> {
    return this.http.delete(`${this.base}/standard-set/${entryId}`);
  }
}
