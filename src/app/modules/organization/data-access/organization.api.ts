import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import {
  BranchDetails,
  BranchInput,
  BranchListItem,
  BranchListQuery,
  CompanyDetails,
  CompanyInput,
  Page,
} from './models';

/** Typed access to `/api/v1/organization`. */
@Injectable({ providedIn: 'root' })
export class OrganizationApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/organization`;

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
