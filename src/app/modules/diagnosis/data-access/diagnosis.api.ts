import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
import { Observable, catchError, map, of } from 'rxjs';
import {
  CareTeamCandidate,
  CareTeamPage,
  EducationalDiagnosis,
  EducationalDiagnosisSummary,
  MedicalDiagnosisInput,
  MedicalDiagnosisItem,
  MyStudent,
  Page,
  Referral,
  ReferralQuery,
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

  /** The educational diagnoses of a student, the newest first. */
  educationalDiagnoses(studentId: string): Observable<EducationalDiagnosisSummary[]> {
    return this.http.get<EducationalDiagnosisSummary[]>(
      `${this.base}/students/${studentId}/educational-diagnoses`,
    );
  }

  careTeam(studentId: string): Observable<CareTeamPage> {
    return this.http.get<CareTeamPage>(this.careTeamUrl(studentId));
  }

  /** Whether the caller reads this student's diagnosis. Everyone who does may read the care team. */
  readsDiagnosisOf(studentId: string): Observable<boolean> {
    return this.http.get(this.careTeamUrl(studentId), { context: silentErrors() }).pipe(
      map(() => true),
      catchError(() => of(false)),
    );
  }

  /** The staff of the student's branch who can join the care team, matching first. At most `CANDIDATES_MAX`. */
  careTeamCandidates(studentId: string, search: string): Observable<CareTeamCandidate[]> {
    return this.http.get<CareTeamCandidate[]>(`${this.careTeamUrl(studentId)}/candidates`, {
      params: toParams({ search }),
    });
  }

  addToCareTeam(studentId: string, userId: string): Observable<CareTeamPage> {
    return this.http.post<CareTeamPage>(this.careTeamUrl(studentId), { userId });
  }

  removeFromCareTeam(studentId: string, userId: string): Observable<CareTeamPage> {
    return this.http.post<CareTeamPage>(`${this.careTeamUrl(studentId)}/${userId}/remove`, null);
  }

  /** The students whose care team the caller is on; an empty page for anyone else. */
  myStudents(query: { page: number; pageSize: number }): Observable<Page<MyStudent>> {
    return this.http.get<Page<MyStudent>>(`${this.base}/care-team/my-students`, {
      params: toParams(query),
    });
  }

  private careTeamUrl(studentId: string): string {
    return `${this.base}/students/${studentId}/care-team`;
  }
}
