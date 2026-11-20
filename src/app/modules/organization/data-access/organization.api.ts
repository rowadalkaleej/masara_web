import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { AuditPage } from '@shared';
import { Observable } from 'rxjs';
import {
  BranchDetails,
  BranchInput,
  BranchListItem,
  BranchListQuery,
  BranchUser,
  CompanyDetails,
  CompanyInput,
  OrganizationOverview,
  Page,
  UserOption,
} from './models';

/** Typed access to `/api/v1/organization`. */
@Injectable({ providedIn: 'root' })
export class OrganizationApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/organization`;

  company(): Observable<CompanyDetails> {
    return this.http.get<CompanyDetails>(`${this.base}/company`);
  }

  updateCompany(input: CompanyInput, version: number): Observable<CompanyDetails> {
    return this.http.put<CompanyDetails>(`${this.base}/company`, input, {
      headers: ifMatch(version),
    });
  }

  setCompanyLogo(file: File): Observable<CompanyDetails> {
    return this.http.post<CompanyDetails>(`${this.base}/company/logo`, imageForm(file));
  }

  removeCompanyLogo(): Observable<CompanyDetails> {
    return this.http.delete<CompanyDetails>(`${this.base}/company/logo`);
  }

  setCompanyStatus(isActive: boolean): Observable<CompanyDetails> {
    return this.http.post<CompanyDetails>(`${this.base}/company/status`, { isActive });
  }

  branches(query: BranchListQuery): Observable<Page<BranchListItem>> {
    return this.http.get<Page<BranchListItem>>(`${this.base}/branches`, {
      params: toParams(query),
    });
  }

  cities(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/branches/cities`);
  }

  branch(id: string): Observable<BranchDetails> {
    return this.http.get<BranchDetails>(`${this.base}/branches/${id}`);
  }

  createBranch(input: BranchInput & { code: string }): Observable<BranchDetails> {
    return this.http.post<BranchDetails>(`${this.base}/branches`, input);
  }

  updateBranch(id: string, input: BranchInput, version: number): Observable<BranchDetails> {
    return this.http.put<BranchDetails>(`${this.base}/branches/${id}`, input, {
      headers: ifMatch(version),
    });
  }

  /** The logo needs the bearer token, so it is fetched as a blob and shown from an object URL. */
  branchLogo(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/branches/${id}/logo`, { responseType: 'blob' });
  }

  setBranchLogo(id: string, file: File): Observable<BranchDetails> {
    return this.http.post<BranchDetails>(`${this.base}/branches/${id}/logo`, imageForm(file));
  }

  removeBranchLogo(id: string): Observable<BranchDetails> {
    return this.http.delete<BranchDetails>(`${this.base}/branches/${id}/logo`);
  }

  deactivateBranch(id: string): Observable<BranchDetails> {
    return this.http.post<BranchDetails>(`${this.base}/branches/${id}/deactivate`, null);
  }

  activateBranch(id: string): Observable<BranchDetails> {
    return this.http.post<BranchDetails>(`${this.base}/branches/${id}/activate`, null);
  }

  /** Sets or clears (`null`) the branch manager. Grants no role (decision D1). */
  setManager(id: string, userId: string | null, version: number): Observable<BranchDetails> {
    return this.http.put<BranchDetails>(
      `${this.base}/branches/${id}/manager`,
      { userId },
      { headers: ifMatch(version) },
    );
  }

  branchUsers(
    id: string,
    query: { page: number; pageSize: number; search?: string },
  ): Observable<Page<BranchUser>> {
    return this.http.get<Page<BranchUser>>(`${this.base}/branches/${id}/users`, {
      params: toParams(query),
    });
  }

  branchHistory(id: string, page: number, pageSize: number): Observable<AuditPage> {
    return this.http.get<AuditPage>(`${this.base}/branches/${id}/history`, {
      params: toParams({ page, pageSize }),
    });
  }

  /** Answers 403 `organization.overview.company_wide_only` to branch-only users; the caller handles it. */
  overview(): Observable<OrganizationOverview> {
    return this.http.get<OrganizationOverview>(`${this.base}/overview`, {
      context: silentErrors(),
    });
  }

  /** Active users matching `search` (name or email), for pickers. Needs `identity.users.view`. */
  searchUsers(search: string, pageSize = 10): Observable<Page<UserOption>> {
    return this.http.get<Page<UserOption>>(`${this.root}/identity/users`, {
      params: toParams({ search, status: 'active', page: 1, pageSize }),
    });
  }
}

function toParams(query: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}

function ifMatch(version: number): Record<string, string> {
  return { 'If-Match': `"${version}"` };
}

function imageForm(file: File): FormData {
  const form = new FormData();
  form.append('file', file, file.name);
  return form;
}
