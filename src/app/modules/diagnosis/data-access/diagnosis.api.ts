import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
import { Observable, catchError, finalize, map, of, share } from 'rxjs';
import {
  CareTeamCandidate,
  CareTeamPage,
  EducationalDiagnosis,
  EducationalDiagnosisSummary,
  GuardianUpload,
  HideableKind,
  MedicalDiagnosisInput,
  MedicalDiagnosisItem,
  MedicalFileKind,
  MedicalFileOpening,
  MyStudent,
  Page,
  ReDiagnosis,
  ReDiagnosisOptions,
  Referral,
  ReferralQuery,
  ReportExpectation,
  StudentDiagnosisPage,
  StudentFacts,
  StudentFactsInput,
  UploadAcceptance,
  WaitingUpload,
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
  /** The answers `readsDiagnosisOf` still waits for, by student. */
  private readonly readsAsked = new Map<string, Observable<boolean>>();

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

  careTeam(studentId: string): Observable<CareTeamPage> {
    return this.http.get<CareTeamPage>(this.careTeamUrl(studentId));
  }

  /**
   * Whether the caller reads this student's diagnosis. Everyone who does may read the care team. The link and the mark on
   * the student file ask at the same time and share one request. No answer is kept: a care team changes.
   */
  readsDiagnosisOf(studentId: string): Observable<boolean> {
    const asked = this.readsAsked.get(studentId);
    if (asked) return asked;
    const answer = this.http.get(this.careTeamUrl(studentId), { context: silentErrors() }).pipe(
      map(() => true),
      catchError(() => of(false)),
      finalize(() => this.readsAsked.delete(studentId)),
      share(),
    );
    this.readsAsked.set(studentId, answer);
    return answer;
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

  /** What the caller, a guardian, sent for their child, the newest first. */
  myReportUploads(studentId: string): Observable<GuardianUpload[]> {
    return this.http.get<GuardianUpload[]>(this.myReportUploadsUrl(studentId));
  }

  sendReportUpload(studentId: string, file: File): Observable<GuardianUpload> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<GuardianUpload>(this.myReportUploadsUrl(studentId), form);
  }

  /** The uploads of the student's guardians that wait, the oldest first. For Supervisors only. */
  waitingUploads(studentId: string): Observable<WaitingUpload[]> {
    return this.http.get<WaitingUpload[]>(`${this.base}/students/${studentId}/report-uploads`);
  }

  /** The file itself. The API logs each opening, so ask only when the user does. */
  waitingUploadFile(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/report-uploads/${id}/file`, { responseType: 'blob' });
  }

  /** Answers with the medical diagnosis the file is on now. */
  acceptUpload(u: WaitingUpload, acceptance: UploadAcceptance): Observable<MedicalDiagnosisItem> {
    return this.http.post<MedicalDiagnosisItem>(
      `${this.base}/report-uploads/${u.id}/accept`,
      acceptance,
      { headers: ifMatch(u.version) },
    );
  }

  private myReportUploadsUrl(studentId: string): string {
    return `${this.base}/my-children/${studentId}/report-uploads`;
  }

  private careTeamUrl(studentId: string): string {
    return `${this.base}/students/${studentId}/care-team`;
  }
}
