import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { toParams } from '@shared';
import { Observable } from 'rxjs';
import { EducationalDiagnosis, Page, Referral, ReferralQuery } from './models';

const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

/** HTTP calls of the Diagnosis module. */
@Injectable({ providedIn: 'root' })
export class DiagnosisApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/diagnosis`;
  private readonly referralsUrl = `${this.base}/referrals`;
  private readonly diagnosesUrl = `${this.base}/educational-diagnoses`;

  sendReferral(studentId: string, report: string): Observable<Referral> {
    return this.http.post<Referral>(this.referralsUrl, { studentId, report });
  }

  /** The referrals of the branches the caller supervises; an empty page for anyone else. */
  referrals(query: ReferralQuery): Observable<Page<Referral>> {
    return this.http.get<Page<Referral>>(this.referralsUrl, { params: toParams(query) });
  }

  /** The referrals the caller sent. */
  myReferrals(query: Omit<ReferralQuery, 'branchId'>): Observable<Page<Referral>> {
    return this.http.get<Page<Referral>>(`${this.referralsUrl}/mine`, { params: toParams(query) });
  }

  referral(id: string): Observable<Referral> {
    return this.http.get<Referral>(`${this.referralsUrl}/${id}`);
  }

  acceptReferral(id: string): Observable<Referral> {
    return this.http.post<Referral>(`${this.referralsUrl}/${id}/accept`, null);
  }

  declineReferral(id: string, reason: string): Observable<Referral> {
    return this.http.post<Referral>(`${this.referralsUrl}/${id}/decline`, { reason });
  }

  diagnosis(id: string): Observable<EducationalDiagnosis> {
    return this.http.get<EducationalDiagnosis>(`${this.diagnosesUrl}/${id}`);
  }

  setTellGuardian(
    d: EducationalDiagnosis,
    tellGuardian: boolean,
  ): Observable<EducationalDiagnosis> {
    return this.http.put<EducationalDiagnosis>(
      `${this.diagnosesUrl}/${d.id}/tell-guardian`,
      { tellGuardian },
      { headers: ifMatch(d.version) },
    );
  }

  /** Saves the consent record; an earlier one is replaced. `consentDate` is `yyyy-MM-dd`. */
  saveConsent(
    d: EducationalDiagnosis,
    file: File,
    consentDate: string,
  ): Observable<EducationalDiagnosis> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('consentDate', consentDate);
    return this.http.put<EducationalDiagnosis>(`${this.diagnosesUrl}/${d.id}/consent`, form, {
      headers: ifMatch(d.version),
    });
  }

  consentFile(id: string): Observable<Blob> {
    return this.http.get(`${this.diagnosesUrl}/${id}/consent/file`, { responseType: 'blob' });
  }
}
