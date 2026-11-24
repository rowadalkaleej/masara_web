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

/** Catalog HTTP beyond the definition types: branch services (FR-SEC-150…153). */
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
}
