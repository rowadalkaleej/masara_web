import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
import { Observable, map } from 'rxjs';
import {
  EducationalDiagnosis,
  EducationalDiagnosisSummary,
  HideableKind,
  MedicalDiagnosisInput,
  MedicalDiagnosisItem,
  MedicalFileKind,
  MedicalFileOpening,
  Page,
  ReDiagnosis,
  ReDiagnosisOptions,
  Referral,
  ReferralQuery,
  ReportExpectation,
  StudentDiagnosisPage,
  StudentFacts,
  StudentFactsInput,
} from './models';
import { ApprovalInput, DiagnosisReview } from './review-models';

const HIDEABLE_URLS: Record<HideableKind, string> = {
  record: 'medical-diagnoses',
  file: 'medical-files',
  diagnosis: 'educational-diagnoses',
  section: 'sections',
};

export const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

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

  /** `useNewVersionOf` is for a referral that starts a re-diagnosis, and means the same as in `startReDiagnosis`. */
  acceptReferral(id: string, useNewVersionOf?: string[]): Observable<Referral> {
    return this.http.post<Referral>(
      `${this.referralsUrl}/${id}/accept`,
      useNewVersionOf ? { useNewVersionOf } : null,
    );
  }

  declineReferral(id: string, reason: string): Observable<Referral> {
    return this.http.post<Referral>(`${this.referralsUrl}/${id}/decline`, { reason });
  }

  diagnosis(id: string): Observable<EducationalDiagnosis> {
    return this.http.get<EducationalDiagnosis>(`${this.diagnosesUrl}/${id}`);
  }

  /**
   * Whether a later medical diagnosis links to something the educational diagnosis does not have yet. The student's page
   * asks in the background: a failure shows no toast.
   */
  hasNewlyLinked(id: string): Observable<boolean> {
    return this.http
      .get<EducationalDiagnosis>(`${this.diagnosesUrl}/${id}`, { context: silentErrors() })
      .pipe(map((d) => d.newlyLinked !== null));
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

  /** Changes the weak-point line for this diagnosis only. Null goes back to the school's line. */
  setWeakPointLine(d: EducationalDiagnosis, line: number | null): Observable<EducationalDiagnosis> {
    return this.http.put<EducationalDiagnosis>(
      `${this.diagnosesUrl}/${d.id}/weak-point-line`,
      { line },
      { headers: ifMatch(d.version) },
    );
  }

  /** What a Supervisor has to decide before approving. Only of a Submitted diagnosis. */
  review(id: string): Observable<DiagnosisReview> {
    return this.http.get<DiagnosisReview>(`${this.diagnosesUrl}/${id}/review`);
  }

  /** Final: the diagnosis does not change afterwards. */
  approve(
    review: Pick<DiagnosisReview, 'id' | 'version'>,
    input: ApprovalInput,
  ): Observable<EducationalDiagnosis> {
    return this.http.post<EducationalDiagnosis>(
      `${this.diagnosesUrl}/${review.id}/approve`,
      input,
      {
        headers: ifMatch(review.version),
      },
    );
  }

  cancelDiagnosis(
    diagnosis: Pick<EducationalDiagnosis, 'id' | 'version'>,
    reason: string | null,
  ): Observable<EducationalDiagnosis> {
    return this.http.post<EducationalDiagnosis>(
      `${this.diagnosesUrl}/${diagnosis.id}/cancel`,
      { reason },
      { headers: ifMatch(diagnosis.version) },
    );
  }

  /** Saves the consent record. One that is there is replaced and kept. `consentDate` is `yyyy-MM-dd`. */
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

  /** The file itself. The API logs each opening, so ask only when the user does. */
  consentFile(id: string, consentId: string): Observable<Blob> {
    return this.http.get(`${this.diagnosesUrl}/${id}/consents/${consentId}/file`, {
      responseType: 'blob',
    });
  }

  /** Who opened the file and when, the newest first. For Supervisors only. */
  consentOpenings(id: string, consentId: string): Observable<MedicalFileOpening[]> {
    return this.http.get<MedicalFileOpening[]>(
      `${this.diagnosesUrl}/${id}/consents/${consentId}/openings`,
    );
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

  /**
   * Hides a part of the diagnosis from the guardian, or shows it again. It goes without a version, so it never makes
   * someone else's open form out of date.
   */
  setGuardianVisibility(kind: HideableKind, id: string, isHidden: boolean): Observable<void> {
    return this.http.put<void>(`${this.base}/${HIDEABLE_URLS[kind]}/${id}/guardian-visibility`, {
      isHidden,
    });
  }

  /** The educational diagnoses of a student, the newest first. */
  educationalDiagnoses(studentId: string): Observable<EducationalDiagnosisSummary[]> {
    return this.http.get<EducationalDiagnosisSummary[]>(
      `${this.base}/students/${studentId}/educational-diagnoses`,
    );
  }

  /** What a re-diagnosis of the student would copy. For Supervisors only. */
  reDiagnosisOptions(studentId: string): Observable<ReDiagnosisOptions> {
    return this.http.get<ReDiagnosisOptions>(
      `${this.base}/students/${studentId}/re-diagnosis-options`,
    );
  }

  /** A checklist keeps its version of last time unless its id is in `useNewVersionOf`. */
  startReDiagnosis(studentId: string, useNewVersionOf: string[]): Observable<EducationalDiagnosis> {
    return this.http.post<EducationalDiagnosis>(`${this.base}/students/${studentId}/re-diagnoses`, {
      useNewVersionOf,
    });
  }

  /**
   * The day to be reminded of a re-diagnosis (`yyyy-MM-dd`); null clears it. `version` is null while none was ever set:
   * there is none to match then.
   */
  setReDiagnosisDueDate(
    studentId: string,
    dueOn: string | null,
    version: number | null,
  ): Observable<ReDiagnosis> {
    return this.http.put<ReDiagnosis>(
      `${this.base}/students/${studentId}/re-diagnosis-due-date`,
      { dueOn },
      { headers: version === null ? {} : ifMatch(version) },
    );
  }
}
