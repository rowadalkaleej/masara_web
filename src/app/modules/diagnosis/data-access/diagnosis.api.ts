import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { toParams } from '@shared';
import { Observable } from 'rxjs';
import {
  AnswerInput,
  AttachmentItem,
  BankItem,
  CareTeamCandidate,
  CareTeamInput,
  CareTeamMember,
  CategoryInput,
  CategoryItem,
  ChildDiagnosis,
  DecisionInput,
  DiagnosedStudent,
  DiagnosisDetails,
  DiagnosisInput,
  DiagnosisListItem,
  DiagnosisLookupItem,
  DisabilityProfile,
  DisabilityProfileInput,
  DisciplineInput,
  DisciplineItem,
  DomainDisciplineItem,
  EvaluationComparison,
  EvaluationDetails,
  EvaluationListItem,
  EvaluationTask,
  EvaluationTypeInput,
  EvaluationTypeItem,
  MetricInput,
  MetricItem,
  MetricOptions,
  NamedItem,
  Page,
  ParentVisibility,
  Questionnaire,
  Rating,
  RatingLevel,
  RecordStatus,
  Respondent,
  SharedEvaluation,
  StudentDiagnosis,
  StudentDiagnosisInput,
  StudentRights,
} from './models';

const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

export interface DiagnosisQuery {
  search?: string;
  categoryId?: string | null;
  status?: 'Active' | 'Inactive' | null;
  review?: 'Reviewed' | 'NotReviewed' | null;
  page: number;
  pageSize: number;
}

export interface ReportQuery {
  categoryId?: string | null;
  diagnosisId?: string | null;
  status?: RecordStatus | null;
  primaryOnly?: boolean;
  page: number;
  pageSize: number;
}

export interface NewItemInput {
  skillId: string;
  /** Left out: the default discipline of the skill's domain. */
  disciplineId: string | null;
  respondent: Respondent;
  unit?: string | null;
  threshold?: number | null;
  higherIsBetter?: boolean;
}

/** Typed access to `/api/v1/diagnosis` (diagnosis plan, A2–A8). */
@Injectable({ providedIn: 'root' })
export class DiagnosisApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/diagnosis`;

  // ------------------------------------------------------------ categories (A2)
  categories(includeInactive = true): Observable<CategoryItem[]> {
    return this.http.get<CategoryItem[]>(`${this.base}/categories`, {
      params: toParams({ includeInactive }),
    });
  }

  createCategory(input: CategoryInput): Observable<CategoryItem> {
    return this.http.post<CategoryItem>(`${this.base}/categories`, input);
  }

  updateCategory(c: CategoryItem, input: CategoryInput): Observable<CategoryItem> {
    return this.http.put<CategoryItem>(`${this.base}/categories/${c.id}`, input, {
      headers: ifMatch(c.version),
    });
  }

  setCategoryStatus(id: string, active: boolean): Observable<CategoryItem> {
    return this.http.post<CategoryItem>(`${this.base}/categories/${id}/status`, { active });
  }

  reviewCategory(id: string): Observable<CategoryItem> {
    return this.http.post<CategoryItem>(`${this.base}/categories/${id}/review`, {});
  }

  deleteCategory(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/categories/${id}`);
  }

  orderCategories(parentId: string | null, orderedIds: string[]): Observable<void> {
    return this.http.post<void>(`${this.base}/categories/order`, { parentId, orderedIds });
  }

  // ------------------------------------------------------------ diagnoses (A2)
  diagnoses(query: DiagnosisQuery): Observable<Page<DiagnosisListItem>> {
    return this.http.get<Page<DiagnosisListItem>>(`${this.base}/diagnoses`, {
      params: toParams(query),
    });
  }

  lookup(search = '', includeInactive = false): Observable<DiagnosisLookupItem[]> {
    return this.http.get<DiagnosisLookupItem[]>(`${this.base}/diagnoses/lookup`, {
      params: toParams({ search, includeInactive }),
    });
  }

  diagnosis(id: string): Observable<DiagnosisDetails> {
    return this.http.get<DiagnosisDetails>(`${this.base}/diagnoses/${id}`);
  }

  createDiagnosis(input: DiagnosisInput): Observable<DiagnosisDetails> {
    return this.http.post<DiagnosisDetails>(`${this.base}/diagnoses`, input);
  }

  updateDiagnosis(d: DiagnosisDetails, input: DiagnosisInput): Observable<DiagnosisDetails> {
    return this.http.put<DiagnosisDetails>(`${this.base}/diagnoses/${d.id}`, input, {
      headers: ifMatch(d.version),
    });
  }

  setDiagnosisStatus(id: string, active: boolean): Observable<DiagnosisDetails> {
    return this.http.post<DiagnosisDetails>(`${this.base}/diagnoses/${id}/status`, { active });
  }

  reviewDiagnosis(id: string): Observable<DiagnosisDetails> {
    return this.http.post<DiagnosisDetails>(`${this.base}/diagnoses/${id}/review`, {});
  }

  deleteDiagnosis(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/diagnoses/${id}`);
  }

  noorCategories(): Observable<NamedItem[]> {
    return this.http.get<NamedItem[]>(`${this.base}/noor-categories`);
  }

  instruments(): Observable<NamedItem[]> {
    return this.http.get<NamedItem[]>(`${this.base}/instruments`);
  }

  // ------------------------------------------------------------ lookups (revision 2)
  disciplines(includeInactive = true): Observable<DisciplineItem[]> {
    return this.http.get<DisciplineItem[]>(`${this.base}/disciplines`, {
      params: toParams({ includeInactive }),
    });
  }

  createDiscipline(input: DisciplineInput): Observable<DisciplineItem> {
    return this.http.post<DisciplineItem>(`${this.base}/disciplines`, input);
  }

  updateDiscipline(
    id: string,
    input: DisciplineInput,
    version: number,
  ): Observable<DisciplineItem> {
    return this.http.put<DisciplineItem>(`${this.base}/disciplines/${id}`, input, {
      headers: ifMatch(version),
    });
  }

  setDisciplineStatus(id: string, active: boolean): Observable<DisciplineItem> {
    return this.http.post<DisciplineItem>(`${this.base}/disciplines/${id}/status`, { active });
  }

  deleteDiscipline(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/disciplines/${id}`);
  }

  reorderDisciplines(orderedIds: string[]): Observable<void> {
    return this.http.post<void>(`${this.base}/disciplines/order`, { orderedIds });
  }

  evaluationTypes(includeInactive = true): Observable<EvaluationTypeItem[]> {
    return this.http.get<EvaluationTypeItem[]>(`${this.base}/evaluation-types`, {
      params: toParams({ includeInactive }),
    });
  }

  createEvaluationType(input: EvaluationTypeInput): Observable<EvaluationTypeItem> {
    return this.http.post<EvaluationTypeItem>(`${this.base}/evaluation-types`, input);
  }

  updateEvaluationType(
    id: string,
    input: EvaluationTypeInput,
    version: number,
  ): Observable<EvaluationTypeItem> {
    return this.http.put<EvaluationTypeItem>(`${this.base}/evaluation-types/${id}`, input, {
      headers: ifMatch(version),
    });
  }

  setEvaluationTypeStatus(id: string, active: boolean): Observable<EvaluationTypeItem> {
    return this.http.post<EvaluationTypeItem>(`${this.base}/evaluation-types/${id}/status`, {
      active,
    });
  }

  deleteEvaluationType(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/evaluation-types/${id}`);
  }

  reorderEvaluationTypes(orderedIds: string[]): Observable<void> {
    return this.http.post<void>(`${this.base}/evaluation-types/order`, { orderedIds });
  }

  rating(): Observable<Rating> {
    return this.http.get<Rating>(`${this.base}/rating`);
  }

  setRatingLevels(levels: RatingLevel[]): Observable<Rating> {
    return this.http.put<Rating>(`${this.base}/rating/levels`, { levels });
  }

  setWeakBelow(weakBelow: number): Observable<Rating> {
    return this.http.put<Rating>(`${this.base}/rating/weak-below`, { weakBelow });
  }

  domainDisciplines(): Observable<DomainDisciplineItem[]> {
    return this.http.get<DomainDisciplineItem[]>(`${this.base}/domain-disciplines`);
  }

  setDomainDisciplines(
    items: { domainId: string; disciplineId: string | null }[],
  ): Observable<DomainDisciplineItem[]> {
    return this.http.put<DomainDisciplineItem[]>(`${this.base}/domain-disciplines`, { items });
  }

  // ------------------------------------------------------------ metrics (A3)
  /** The metrics of a diagnosis, or the shared core when `diagnosisId` is null. */
  metrics(diagnosisId: string | null): Observable<MetricItem[]> {
    return this.http.get<MetricItem[]>(
      diagnosisId ? `${this.base}/diagnoses/${diagnosisId}/metrics` : `${this.base}/core-metrics`,
    );
  }

  setMetrics(diagnosisId: string | null, metrics: MetricInput[]): Observable<MetricItem[]> {
    return this.http.put<MetricItem[]>(
      diagnosisId ? `${this.base}/diagnoses/${diagnosisId}/metrics` : `${this.base}/core-metrics`,
      { metrics },
    );
  }

  metricBank(search: string, domainId: string | null, limit = 50): Observable<BankItem[]> {
    return this.http.get<BankItem[]>(`${this.base}/metric-bank`, {
      params: toParams({ search, domainId, limit }),
    });
  }

  metricOptions(): Observable<MetricOptions> {
    return this.http.get<MetricOptions>(`${this.base}/metric-options`);
  }

  // ------------------------------------------------------------ student records (A4, A5)
  private student(id: string): string {
    return `${this.base}/students/${id}`;
  }

  rights(studentId: string): Observable<StudentRights> {
    return this.http.get<StudentRights>(`${this.student(studentId)}/rights`);
  }

  careTeam(studentId: string): Observable<CareTeamMember[]> {
    return this.http.get<CareTeamMember[]>(`${this.student(studentId)}/care-team`);
  }

  addCareTeamMember(studentId: string, input: CareTeamInput): Observable<CareTeamMember> {
    return this.http.post<CareTeamMember>(`${this.student(studentId)}/care-team`, input);
  }

  removeCareTeamMember(studentId: string, memberId: string): Observable<void> {
    return this.http.delete<void>(`${this.student(studentId)}/care-team/${memberId}`);
  }

  fillCareTeam(studentId: string): Observable<CareTeamMember[]> {
    return this.http.post<CareTeamMember[]>(
      `${this.student(studentId)}/care-team/fill-from-teaching`,
      {},
    );
  }

  careTeamCandidates(studentId: string, search: string): Observable<CareTeamCandidate[]> {
    return this.http.get<CareTeamCandidate[]>(`${this.student(studentId)}/care-team/candidates`, {
      params: toParams({ search }),
    });
  }

  studentDiagnoses(studentId: string): Observable<StudentDiagnosis[]> {
    return this.http.get<StudentDiagnosis[]>(`${this.student(studentId)}/diagnoses`);
  }

  record(
    studentId: string,
    input: StudentDiagnosisInput,
    status: 'Suspected' | 'UnderAssessment',
  ): Observable<StudentDiagnosis> {
    return this.http.post<StudentDiagnosis>(`${this.student(studentId)}/diagnoses`, {
      input,
      status,
    });
  }

  updateRecord(r: StudentDiagnosis, input: StudentDiagnosisInput): Observable<StudentDiagnosis> {
    return this.http.put<StudentDiagnosis>(
      `${this.student(r.studentId)}/diagnoses/${r.id}`,
      input,
      {
        headers: ifMatch(r.version),
      },
    );
  }

  changeStatus(r: StudentDiagnosis, to: RecordStatus, reason: string | null) {
    return this.http.post<StudentDiagnosis>(
      `${this.student(r.studentId)}/diagnoses/${r.id}/status`,
      { to, reason },
    );
  }

  setPrimary(r: StudentDiagnosis, primary: boolean): Observable<StudentDiagnosis> {
    return this.http.post<StudentDiagnosis>(
      `${this.student(r.studentId)}/diagnoses/${r.id}/primary`,
      { primary },
    );
  }

  reevaluate(r: StudentDiagnosis, reason: string | null): Observable<StudentDiagnosis> {
    return this.http.post<StudentDiagnosis>(
      `${this.student(r.studentId)}/diagnoses/${r.id}/reevaluate`,
      { reason },
    );
  }

  deleteRecord(r: StudentDiagnosis): Observable<void> {
    return this.http.delete<void>(`${this.student(r.studentId)}/diagnoses/${r.id}`);
  }

  upload(r: StudentDiagnosis, kind: string, file: File): Observable<AttachmentItem> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('kind', kind);
    return this.http.post<AttachmentItem>(
      `${this.student(r.studentId)}/diagnoses/${r.id}/attachments`,
      form,
    );
  }

  download(r: StudentDiagnosis, attachmentId: string): Observable<Blob> {
    return this.http.get(
      `${this.student(r.studentId)}/diagnoses/${r.id}/attachments/${attachmentId}`,
      { responseType: 'blob' },
    );
  }

  deleteAttachment(r: StudentDiagnosis, attachmentId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.student(r.studentId)}/diagnoses/${r.id}/attachments/${attachmentId}`,
    );
  }

  profile(studentId: string): Observable<DisabilityProfile> {
    return this.http.get<DisabilityProfile>(`${this.student(studentId)}/disability-profile`);
  }

  setProfile(studentId: string, input: DisabilityProfileInput): Observable<DisabilityProfile> {
    return this.http.put<DisabilityProfile>(`${this.student(studentId)}/disability-profile`, input);
  }

  // ------------------------------------------------------------ reports (A8)
  reportStudents(branchId: string, query: ReportQuery): Observable<Page<DiagnosedStudent>> {
    return this.http.get<Page<DiagnosedStudent>>(
      `${this.base}/branches/${branchId}/reports/students`,
      { params: toParams(query) },
    );
  }

  reevaluationDue(branchId: string, withinDays: number): Observable<DiagnosedStudent[]> {
    return this.http.get<DiagnosedStudent[]>(
      `${this.base}/branches/${branchId}/reports/reevaluation-due`,
      { params: toParams({ withinDays }) },
    );
  }

  // ------------------------------------------------------------ evaluations (A6)
  evaluations(studentId: string): Observable<EvaluationListItem[]> {
    return this.http.get<EvaluationListItem[]>(`${this.student(studentId)}/evaluations`);
  }

  startEvaluation(studentId: string, typeId: string, reason: string | null) {
    return this.http.post<EvaluationDetails>(`${this.student(studentId)}/evaluations`, {
      typeId,
      reason,
    });
  }

  /** Moves this evaluation's weak-point line (approvers, before approval). */
  setEvaluationWeakBelow(id: string, weakBelow: number): Observable<EvaluationDetails> {
    return this.http.put<EvaluationDetails>(`${this.base}/evaluations/${id}/weak-below`, {
      weakBelow,
    });
  }

  myTasks(): Observable<EvaluationTask[]> {
    return this.http.get<EvaluationTask[]>(`${this.base}/evaluations/my-tasks`);
  }

  evaluation(id: string): Observable<EvaluationDetails> {
    return this.http.get<EvaluationDetails>(`${this.base}/evaluations/${id}`);
  }

  addItem(id: string, input: NewItemInput): Observable<EvaluationDetails> {
    return this.http.post<EvaluationDetails>(`${this.base}/evaluations/${id}/items`, input);
  }

  removeItem(id: string, itemId: string, reason: string | null): Observable<EvaluationDetails> {
    return this.http.delete<EvaluationDetails>(`${this.base}/evaluations/${id}/items/${itemId}`, {
      params: toParams({ reason }),
    });
  }

  assign(id: string, sectionId: string, assigneeId: string | null) {
    return this.http.put<EvaluationDetails>(
      `${this.base}/evaluations/${id}/sections/${sectionId}/assignee`,
      { assigneeId },
    );
  }

  saveSection(
    id: string,
    sectionId: string,
    answers: AnswerInput[],
    strengths: string | null,
    weaknesses: string | null,
  ): Observable<EvaluationDetails> {
    return this.http.put<EvaluationDetails>(
      `${this.base}/evaluations/${id}/sections/${sectionId}`,
      { answers, strengths, weaknesses },
    );
  }

  submitSection(id: string, sectionId: string): Observable<EvaluationDetails> {
    return this.http.post<EvaluationDetails>(
      `${this.base}/evaluations/${id}/sections/${sectionId}/submit`,
      {},
    );
  }

  returnSection(id: string, sectionId: string, reason: string): Observable<EvaluationDetails> {
    return this.http.post<EvaluationDetails>(
      `${this.base}/evaluations/${id}/sections/${sectionId}/return`,
      { reason },
    );
  }

  /** Saves the decisions against the version the approver sees: a change by someone else answers 409. */
  setDecisions(e: EvaluationDetails, decisions: DecisionInput[], summary: string | null) {
    return this.http.put<EvaluationDetails>(
      `${this.base}/evaluations/${e.id}/decisions`,
      { decisions, summary },
      { headers: ifMatch(e.version) },
    );
  }

  approve(e: EvaluationDetails, parentVisibility: ParentVisibility, summary: string | null) {
    return this.http.post<EvaluationDetails>(
      `${this.base}/evaluations/${e.id}/approve`,
      { parentVisibility, summary },
      { headers: ifMatch(e.version) },
    );
  }

  cancel(id: string, reason: string | null): Observable<EvaluationDetails> {
    return this.http.post<EvaluationDetails>(`${this.base}/evaluations/${id}/cancel`, { reason });
  }

  comparison(id: string): Observable<EvaluationComparison> {
    return this.http.get<EvaluationComparison>(`${this.base}/evaluations/${id}/comparison`);
  }

  // ------------------------------------------------------------ parents (A7)
  childDiagnoses(studentId: string): Observable<ChildDiagnosis[]> {
    return this.http.get<ChildDiagnosis[]>(`${this.base}/my-children/${studentId}/diagnoses`);
  }

  questionnaires(studentId: string): Observable<Questionnaire[]> {
    return this.http.get<Questionnaire[]>(`${this.base}/my-children/${studentId}/questionnaires`);
  }

  saveQuestionnaire(studentId: string, evaluationId: string, answers: AnswerInput[]) {
    return this.http.put<Questionnaire>(
      `${this.base}/my-children/${studentId}/questionnaires/${evaluationId}`,
      { answers },
    );
  }

  childEvaluations(studentId: string): Observable<SharedEvaluation[]> {
    return this.http.get<SharedEvaluation[]>(`${this.base}/my-children/${studentId}/evaluations`);
  }
}
