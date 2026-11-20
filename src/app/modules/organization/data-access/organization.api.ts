import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import { CompanyDetails, CompanyInput } from './models';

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
}

function ifMatch(version: number): Record<string, string> {
  return { 'If-Match': `"${version}"` };
}

function imageForm(file: File): FormData {
  const form = new FormData();
  form.append('file', file, file.name);
  return form;
}
