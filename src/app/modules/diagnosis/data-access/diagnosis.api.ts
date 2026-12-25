import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
import { Observable, map } from 'rxjs';
import {
  EducationalDiagnosis,
  MedicalDiagnosisInput,
  MedicalDiagnosisItem,
  MedicalFileKind,
  MedicalFileOpening,
  Page,
  Referral,
  ReferralQuery,
  ReportExpectation,
  StudentDiagnosisPage,
  StudentFacts,
  StudentFactsInput,
} from './models';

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

  /** The student-level facts and the medical diagnoses of a student. */
  studentDiagnosis(studentId: string): Observable<StudentDiagnosisPage> {
    return this.http.get<StudentDiagnosisPage>(
      `${this.base}/students/${studentId}/medical-diagnoses`,
    );
  }

  addMedicalDiagnosis(
    studentId: string,
    input: MedicalDiagnosisInput,
  ): Observable<MedicalDiagnosisItem> {
    return this.http.post<MedicalDiagnosisItem>(
      `${this.base}/students/${studentId}/medical-diagnoses`,
      input,
    );
  }

  markNoLongerApplies(d: MedicalDiagnosisItem): Observable<MedicalDiagnosisItem> {
    return this.http.post<MedicalDiagnosisItem>(
      `${this.base}/medical-diagnoses/${d.id}/no-longer-applies`,
      null,
      { headers: ifMatch(d.version) },
    );
  }

  /** Saves the student-level facts. `version` is null while nothing has been saved: there is none to match then. */
  saveFacts(
    studentId: string,
    facts: StudentFactsInput,
    version: number | null,
  ): Observable<StudentFacts> {
    return this.http.put<StudentFacts>(`${this.base}/students/${studentId}/facts`, facts, {
      headers: version === null ? {} : ifMatch(version),
    });
  }

  /** Attaches one file to a medical diagnosis, in either state. */
  attachMedicalFile(
    diagnosisId: string,
    file: File,
    kind: MedicalFileKind,
  ): Observable<MedicalDiagnosisItem> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('kind', kind);
    return this.http.post<MedicalDiagnosisItem>(
      `${this.base}/medical-diagnoses/${diagnosisId}/files`,
      form,
    );
  }

  /** The file itself. The API logs each opening, so ask only when the user does. */
  medicalFile(fileId: string): Observable<Blob> {
    return this.http.get(`${this.base}/medical-files/${fileId}`, { responseType: 'blob' });
  }

  /** Who opened a file and when, the newest first. For Supervisors only. */
  medicalFileOpenings(fileId: string): Observable<MedicalFileOpening[]> {
    return this.http.get<MedicalFileOpening[]>(`${this.base}/medical-files/${fileId}/openings`);
  }

  expectReport(
    d: MedicalDiagnosisItem,
    expectation: ReportExpectation,
  ): Observable<MedicalDiagnosisItem> {
    return this.http.put<MedicalDiagnosisItem>(
      `${this.base}/medical-diagnoses/${d.id}/report-expectation`,
      expectation,
      { headers: ifMatch(d.version) },
    );
  }

  /** The mark "Medical report missing" of a student. The profile asks in the background: a failure shows no toast. */
  medicalReportMissing(studentId: string): Observable<boolean> {
    return this.http
      .get<{ medicalReportMissing: boolean }>(`${this.base}/students/${studentId}/report-mark`, {
        context: silentErrors(),
      })
      .pipe(map((mark) => mark.medicalReportMissing));
  }
}
