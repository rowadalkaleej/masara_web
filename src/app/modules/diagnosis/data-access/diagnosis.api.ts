import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { AuditPage, toParams } from '@shared';
import { Observable } from 'rxjs';
import {
  CategoryInput,
  CategoryItem,
  CategoryNode,
  DiagnosisDetails,
  DiagnosisInput,
  DiagnosisListItem,
  DiagnosisQuery,
  Page,
  UsageItem,
} from './models';

const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

/** Typed access to `/api/v1/diagnosis` (Diagnosis v2 step 1, backend.md §4). */
@Injectable({ providedIn: 'root' })
export class DiagnosisApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/diagnosis`;

  // ---------------------------------------------------------------- categories

  tree(includeInactive = true, includeDiagnoses = false): Observable<CategoryNode[]> {
    return this.http.get<CategoryNode[]>(`${this.base}/categories/tree`, {
      params: toParams({ includeInactive, includeDiagnoses }),
    });
  }

  category(id: string): Observable<CategoryItem> {
    return this.http.get<CategoryItem>(`${this.base}/categories/${id}`);
  }

  categoryUsage(id: string): Observable<UsageItem[]> {
    return this.http.get<UsageItem[]>(`${this.base}/categories/${id}/usage`);
  }

  createCategory(input: CategoryInput): Observable<CategoryItem> {
    return this.http.post<CategoryItem>(`${this.base}/categories`, input);
  }

  updateCategory(c: CategoryItem, input: CategoryInput): Observable<CategoryItem> {
    return this.http.put<CategoryItem>(`${this.base}/categories/${c.id}`, input, {
      headers: ifMatch(c.version),
    });
  }

  moveCategory(c: CategoryItem, parentId: string | null): Observable<CategoryItem> {
    return this.http.post<CategoryItem>(
      `${this.base}/categories/${c.id}/move`,
      { parentId },
      { headers: ifMatch(c.version) },
    );
  }

  setCategoryStatus(id: string, active: boolean): Observable<CategoryItem> {
    return this.http.post<CategoryItem>(`${this.base}/categories/${id}/status`, { active });
  }

  orderCategories(parentId: string | null, ids: string[]): Observable<void> {
    return this.http.put<void>(`${this.base}/categories/order`, { parentId, ids });
  }

  deleteCategory(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/categories/${id}`);
  }

  // ---------------------------------------------------------------- diagnoses

  diagnoses(query: DiagnosisQuery): Observable<Page<DiagnosisListItem>> {
    return this.http.get<Page<DiagnosisListItem>>(`${this.base}/diagnoses`, {
      params: toParams({ ...query }),
    });
  }

  diagnosis(id: string): Observable<DiagnosisDetails> {
    return this.http.get<DiagnosisDetails>(`${this.base}/diagnoses/${id}`);
  }

  diagnosisUsage(id: string): Observable<UsageItem[]> {
    return this.http.get<UsageItem[]>(`${this.base}/diagnoses/${id}/usage`);
  }

  createDiagnosis(input: DiagnosisInput): Observable<DiagnosisDetails> {
    return this.http.post<DiagnosisDetails>(`${this.base}/diagnoses`, input);
  }

  updateDiagnosis(d: DiagnosisDetails, input: DiagnosisInput): Observable<DiagnosisDetails> {
    return this.http.put<DiagnosisDetails>(`${this.base}/diagnoses/${d.id}`, input, {
      headers: ifMatch(d.version),
    });
  }

  activate(d: { id: string; version: number }): Observable<DiagnosisDetails> {
    return this.http.post<DiagnosisDetails>(`${this.base}/diagnoses/${d.id}/activate`, null, {
      headers: ifMatch(d.version),
    });
  }

  deactivate(d: { id: string; version: number }): Observable<DiagnosisDetails> {
    return this.http.post<DiagnosisDetails>(`${this.base}/diagnoses/${d.id}/deactivate`, null, {
      headers: ifMatch(d.version),
    });
  }

  /** Activate or deactivate from the list, where the version is not known: no If-Match. */
  setDiagnosisStatus(id: string, active: boolean): Observable<DiagnosisDetails> {
    return this.http.post<DiagnosisDetails>(
      `${this.base}/diagnoses/${id}/${active ? 'activate' : 'deactivate'}`,
      null,
    );
  }

  deleteDiagnosis(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/diagnoses/${id}`);
  }

  history(id: string, page: number, pageSize: number): Observable<AuditPage> {
    return this.http.get<AuditPage>(`${this.root}/audit`, {
      params: toParams({ entity: 'DiagnosisDefinition', entityId: id, page, pageSize }),
    });
  }
}
